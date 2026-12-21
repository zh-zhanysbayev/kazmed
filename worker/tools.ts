/**
 * Функции консультанта. Единственный доступ модели к данным: аргументы проверяются здесь,
 * деньги и числа считает код.
 */

import { categories, getProduct, products, type CategoryId } from "../src/data/products";
import { formatPrice } from "../src/lib/format";
import type { Lang } from "../src/i18n/lang";
import {
  applyPricingRules,
  DELIVERY_MODES,
  DELIVERY_ZONES,
  type DeliveryMode,
  type DeliveryZone,
  type PriceLine,
} from "./pricing-rules";

const MAX_RESULTS = 8;
const MAX_QUERY_LENGTH = 80;
const MAX_ITEMS = 20;
const MAX_QUANTITY = 10_000;

const categoryIds = categories.map((category) => category.id);

export const DESCRIPTION_IS_TEMPORARY = false;
// Текст автора проекта (function2_description.md), дословно, вместе с опечатками.
// Строки-метки «Что делает функция:», «Когда её вызывать:», «Когда её НЕ вызывать:» — не слова автора:
// это названия заголовков из файла, без них части описания сливаются.
const CALCULATE_TOTAL_DESCRIPTION = [
  "Что делает функция:",
  "Берёт список «товар и сколько упаковок» (по желанию зону доставки) и возвращает итоговую сумму, сумму считает код - все.",
  "со скидками, бонусами, доставкой и предупреждениями - если в начале отмечает такие пункты, как скидка, бонус, акция - мол интересует скидка, а то и ее комбинация",
  "",
  "Когда её вызывать:",
  '"если покупатель спрашивает" про несколько товаров или большое количество, в том числе когда после суммы спрашивает про условия. Если не спрашивает - не вызывать.',
  "",
  "Когда её НЕ вызывать:",
  "если спрашивает про цену только одного товара, «что у вас есть не вхожего в медицинскую тематику».",
  "график работы, погода, просьба оформить заказ, вопрос не про деньги - тоже помогает",
].join("\n");

export const toolDefinitions = [
  {
    type: "function",
    function: {
      name: "find_products",
      description:
        "Ищет товары в каталоге KazMed по категории, максимальной цене и части названия; возвращает до 8 товаров с id и ценой. " +
        "Вызывай, когда спрашивают, какие товары есть, сколько они стоят, или нужен id товара для расчёта. " +
        "Не вызывай для вопросов не о товарах.",
      parameters: {
        type: "object",
        properties: {
          category: {
            type: "string",
            enum: categoryIds,
            description: categories.map((category) => `${category.id}: ${category.name.ru}`).join("; "),
          },
          max_price: { type: "integer", minimum: 0, description: "Максимальная цена в тенге" },
          query: {
            type: "string",
            maxLength: MAX_QUERY_LENGTH,
            description: "Слово или часть названия в единственном числе, например «шприц»",
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "calculate_total",
      description: CALCULATE_TOTAL_DESCRIPTION,
      parameters: {
        type: "object",
        properties: {
          items: {
            type: "array",
            minItems: 1,
            maxItems: MAX_ITEMS,
            items: {
              type: "object",
              properties: {
                product_id: { type: "string", description: "id товара из find_products" },
                quantity: { type: "integer", minimum: 1, maximum: MAX_QUANTITY, description: "Количество упаковок" },
              },
              required: ["product_id", "quantity"],
              additionalProperties: false,
            },
          },
          delivery_zone: {
            type: "string",
            enum: DELIVERY_ZONES,
            description:
              "Зона доставки, только если покупатель назвал, куда везти: city (по городу), region (область, другой город), cis_world (СНГ и другие страны)",
          },
          delivery_mode: {
            type: "string",
            enum: DELIVERY_MODES,
            description: "Способ доставки, только если покупатель его назвал: auto, rail (железная дорога), air",
          },
        },
        required: ["items"],
        additionalProperties: false,
      },
    },
  },
];

/** Структурный итог вызова: из него интерфейс строит подпись на своём языке */
export type CallMeta =
  | { count: number; total: number }
  | { total: number; lines: number; demoRules?: true }
  | { error: true };

export interface ToolOutcome {
  ok: boolean;
  meta: CallMeta;
  /** Строка для журнала вызовов */
  summary: string;
  /** То, что получает модель */
  result: unknown;
}

function fail(error: string, details?: unknown): ToolOutcome {
  const result = details === undefined ? { error } : { error, details };
  return { ok: false, summary: error, meta: { error: true }, result };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extraKeys(value: Record<string, unknown>, allowed: string[]): string[] {
  return Object.keys(value).filter((key) => !allowed.includes(key));
}

function normalize(text: string): string {
  return text.toLowerCase().replaceAll("ё", "е").trim();
}

/** Грубая основа слова, чтобы «шприцы» находило «Шприц»: отрезает окончание у длинных слов. */
function stem(word: string): string {
  if (word.length >= 7) return word.slice(0, -2);
  if (word.length >= 5) return word.slice(0, -1);
  return word;
}

function findProducts(args: unknown, lang: Lang): ToolOutcome {
  if (!isRecord(args)) return fail("аргументы должны быть объектом");
  const extra = extraKeys(args, ["category", "max_price", "query"]);
  if (extra.length > 0) return fail(`лишние аргументы: ${extra.join(", ")}`);

  const { category, max_price: maxPrice, query } = args;
  if (category !== undefined && !categoryIds.includes(category as CategoryId)) {
    return fail(`неизвестная категория; допустимы: ${categoryIds.join(", ")}`);
  }
  if (maxPrice !== undefined && !(Number.isSafeInteger(maxPrice) && (maxPrice as number) >= 0)) {
    return fail("max_price должен быть целым числом не меньше 0");
  }
  if (query !== undefined && (typeof query !== "string" || query.length > MAX_QUERY_LENGTH)) {
    return fail(`query должен быть строкой не длиннее ${MAX_QUERY_LENGTH} символов`);
  }

  const filtered = products.filter(
    (product) =>
      (category === undefined || product.categoryId === category) &&
      (maxPrice === undefined || product.price <= (maxPrice as number)),
  );

  let found = filtered;
  const needle = normalize((query as string | undefined) ?? "");
  if (needle) {
    const names = (product: (typeof products)[number]) => Object.values(product.name).map(normalize);
    found = filtered.filter((product) => names(product).some((name) => name.includes(needle)));
    if (found.length === 0) {
      // Запасной поиск: все основы слов запроса есть в названии на одном из языков
      const stems = needle.split(/\s+/).map(stem);
      found = filtered.filter((product) =>
        names(product).some((name) => stems.every((part) => name.includes(part))),
      );
    }
  }

  return {
    ok: true,
    summary: `найдено ${found.length}`,
    meta: { count: Math.min(found.length, MAX_RESULTS), total: found.length },
    result: {
      total_found: found.length,
      products: found.slice(0, MAX_RESULTS).map((product) => ({
        id: product.id,
        name: product.name[lang],
        category: product.categoryId,
        price: product.price,
      })),
    },
  };
}

function calculateTotal(args: unknown, lang: Lang): ToolOutcome {
  if (!isRecord(args)) return fail("аргументы должны быть объектом");
  const extra = extraKeys(args, ["items", "delivery_zone", "delivery_mode"]);
  if (extra.length > 0) return fail(`лишние аргументы: ${extra.join(", ")}`);
  const { items, delivery_zone: zone, delivery_mode: mode } = args;
  if (zone !== undefined && !DELIVERY_ZONES.includes(zone as DeliveryZone)) {
    return fail(`неизвестная зона доставки; допустимы: ${DELIVERY_ZONES.join(", ")}`);
  }
  if (mode !== undefined && !DELIVERY_MODES.includes(mode as DeliveryMode)) {
    return fail(`неизвестный способ доставки; допустимы: ${DELIVERY_MODES.join(", ")}`);
  }
  if (!Array.isArray(items) || items.length < 1 || items.length > MAX_ITEMS) {
    return fail(`items должен быть списком от 1 до ${MAX_ITEMS} строк`);
  }

  const invalid: { line: number; product_id: unknown; reason: string }[] = [];
  const lines: (PriceLine & { name: string; demo?: true })[] = [];

  items.forEach((item, index) => {
    const reject = (reason: string) =>
      invalid.push({ line: index + 1, product_id: isRecord(item) ? item.product_id : undefined, reason });

    if (!isRecord(item)) return reject("строка должна быть объектом");
    if (extraKeys(item, ["product_id", "quantity"]).length > 0) return reject("лишние поля в строке");
    const { product_id: productId, quantity } = item;
    const product = typeof productId === "string" ? getProduct(productId) : undefined;
    if (!product) return reject("неизвестный product_id");
    if (!Number.isInteger(quantity) || (quantity as number) < 1 || (quantity as number) > MAX_QUANTITY) {
      return reject(`quantity должно быть целым от 1 до ${MAX_QUANTITY}`);
    }

    lines.push({
      product_id: product.id,
      name: product.name[lang],
      categoryId: product.categoryId,
      price: product.price,
      quantity: quantity as number,
      sum: product.price * (quantity as number),
      ...(product.demoOnly ? { demo: true as const } : {}),
    });
  });

  if (invalid.length > 0) {
    return fail(`неверные строки: ${invalid.map((entry) => `${entry.line} (${entry.reason})`).join(", ")}`, invalid);
  }

  const priced = applyPricingRules(lines, {
    zone: zone as DeliveryZone | undefined,
    mode: mode as DeliveryMode | undefined,
  });
  const demoRules = [...priced.adjustments, ...priced.bonuses].some((entry) => entry.demo);

  return {
    ok: true,
    summary: `итого ${formatPrice(priced.total)}`,
    meta: { total: priced.total, lines: lines.length, ...(demoRules ? { demoRules: true as const } : {}) },
    result: {
      lines: lines.map(({ categoryId: _categoryId, ...line }) => line),
      ...priced,
      currency: "KZT",
    },
  };
}

/** Выполняет вызов модели. Любая ошибка возвращается модели, а не роняет запрос. */
export function runTool(name: string, args: unknown, lang: Lang): ToolOutcome {
  if (name === "find_products") return findProducts(args, lang);
  if (name === "calculate_total") return calculateTotal(args, lang);
  return fail("такой функции нет");
}
