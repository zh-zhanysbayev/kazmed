/**
 * Функции консультанта. Единственный доступ модели к данным: аргументы проверяются здесь,
 * деньги и числа считает код.
 */

import { staffContacts, type StaffContactsEnv } from "../src/data/contacts";
import {
  checkOrderQuantity,
  ladderQuantity,
  lineName,
  lineSum,
  MAX_ORDER_QTY,
  minimumQuantity,
  orderRuleData,
  ORDER_RULES,
  UNIT_LABELS,
  unitPrice,
  type DraftCardData,
  type RecalcLine,
  type RecalcStatus,
  type OrderUnit,
  type QuantityError,
} from "../src/data/order-rules";
import type { CategoryId } from "../src/data/products";
import { categories, getFirm, getProduct, listProducts, type PublicProduct } from "../src/data/access";
import { getFromPrice, getVariantRules, getVariants, hasExplicitVariants, variantLabels } from "../src/data/variants";
import { DEFAULT_VARIANT_ID } from "../src/data/variant-lookup";
import { resolveLineVariant } from "../src/data/lines";
import { formatForeign, formatPrice } from "../src/lib/format";
import type { Lang } from "../src/i18n/lang";
import { CURRENCIES, getRate, isStaleRate, toDisplay, type Currency } from "./currency";
import {
  applyPricingRules,
  DELIVERY_MODES,
  DELIVERY_ZONES,
  freeDeliveryByProduct,
  lineHasMinimum,
  pricingRules,
  type PricingRules,
  type DeliveryMode,
  type DeliveryZone,
  type PriceLine,
} from "./pricing-rules";
import { transliterations } from "./search-translit";
import { getWorkingHours, isTimeZone } from "./working-hours";

const MAX_RESULTS = 8;
/** Слова (после normalize), для которых запасной транслитерированный поиск не запускается (0.48.1) */
const NO_TRANSLIT_WORDS = ["рескюекс", "рескюэкс"];
/** ДЕМО-скидки консультанта (лесенка по количеству, подарок за набор) выключены до активации скидок: итог = сумма строк.
 *  Включить вместе с активацией скидок (0.48.1) */
export const CONSULTANT_DEMO_DISCOUNTS = false;
/** Правила для расчёта консультанта: без лесенки и подарка, пока флаг выключен (сам pricing-rules.ts не менялся) */
function consultantRules(): PricingRules {
  if (CONSULTANT_DEMO_DISCOUNTS) return pricingRules;
  return {
    ...pricingRules,
    categoryType: {} as PricingRules["categoryType"],
    setGift: { ...pricingRules.setGift, minDistinctProducts: Number.POSITIVE_INFINITY },
  };
}
const MAX_QUERY_LENGTH = 80;
const MAX_ITEMS = 20;
const MAX_QUANTITY = MAX_ORDER_QTY;
const PREPARE_MAX_ITEMS = 10;
const MAX_NOTE_LENGTH = 200;
const MAX_SUGGESTIONS = 3;
/** ДЕМО: подсказка не дороже недостающей до порога суммы плюс эта прибавка, ₸ */
export const DEMO_SUGGESTION_MARGIN = 15_000;
/** Дорогое оборудование в подсказки не берётся (КТ и МРТ) */
const SUGGESTION_EXCLUDED = new Set(["ct-scanner-64", "mri-scanner-15t"]);

const categoryIds = categories.map((category) => category.id);

// Описание prepare_request составлено из ответов автора, утверждено автором (проход D17, 24.12).
// Описания calculate_total и get_working_hours — тексты автора.
export const DESCRIPTION_IS_TEMPORARY = false;
const PREPARE_REQUEST_DESCRIPTION =
  "Готовит черновик заявки из слов клиента. Ничего не отправляет и не оформляет: заявку отправляет только человек кнопкой. Когда черновик готов, покажи его человеку на проверку и правку: как корзину с позициями и количеством, а ниже бонусы, которые действуют по правилам сайта (суммы считает код, не ты); скидок сейчас нет, не обещай их.\n\n" +
  "Вызывай, когда клиент подтвердил, что хочет оформить заявку: в начале разговора или в конце, после выбора товаров. Товар и количество должны быть ясны. Слова «оформи», «закажи», «возьму», «добавь», «собери» значат то же. Если клиент пишет «купи», объясни, что ты консультант и покупать не можешь, и предложи подготовить черновик.\n\n" +
  "Не вызывай, если клиент спрашивает только цену, график работы или как оформить заявку: ответь по данным сайта (график из данных сайта). Если товар неясен, сначала уточни. Если количество меньше коробки или не кратно ей, не подставляй своё число: назови ближайшие допустимые (например, одну или две коробки) и спроси, какое выбрать. О характеристиках товара говори только то, что есть в описании каталога (технические характеристики и страну производителя, если она указана); тем, кто просит подробный обзор, мягко предложи поискать в открытых источниках (видео, сайты производителей, тематические каналы, блоги). Если клиент путается, противоречит себе или разговор не движется, предложи связаться с персоналом (без обещания живого соединения). Никогда не говори, что заявка отправлена: это делает человек кнопкой.";
// Текст автора проекта (function2_description.md), дословно, вместе с опечатками.
// Строки-метки «Что делает функция:», «Когда её вызывать:», «Когда её НЕ вызывать:» — не слова автора:
// это названия заголовков из файла, без них части описания сливаются.
const CALCULATE_TOTAL_DESCRIPTION = [
  "Что делает функция:",
  "Берёт список «товар и сколько упаковок» (по желанию зону доставки) и возвращает итоговую сумму, сумму считает код - все.",
  "с бонусами, доставкой и предупреждениями (скидок сейчас нет)",
  "",
  "Когда её вызывать:",
  '"если покупатель спрашивает" про несколько товаров или большое количество, в том числе когда после суммы спрашивает про условия. Если не спрашивает - не вызывать.',
  "",
  "Когда её НЕ вызывать:",
  "если спрашивает про цену только одного товара, «что у вас есть не вхожего в медицинскую тематику».",
  "график работы, погода, просьба оформить заказ, вопрос не про деньги - тоже помогает",
].join("\n");

// Текст автора проекта (function3_description.md), дословно; строки-метки — названия заголовков, не слова автора.
// Последние две строки раздела «Когда её вызывать» (от «просит контакты персонала» до «предлагает сотрудничество»):
// две строки добавлены по результатам теста 2026-12-21, формулировки tester, приняты автором.
const WORKING_HOURS_DESCRIPTION = [
  "Что делает функция:",
  "По идее персонал, это курирующий слой, первый слой это бот и его возмодности, второй уже люди - от продуманного и готового к реализации предложения/претензии, торговых условий, споры/разговор на интеграцию в качестве поставщика и тд, возможности залействуются персоналрм, если первый/бот слой не или частично справился",
  "",
  "Когда её вызывать:",
  "покупатель хочет поговорить именно с человеком/менеджером",
  "претензия или спор",
  "хочет стать поставщиком; просит особые торговые условия",
  "спрашивает «вы сегодня работаете», «до скольки», «работаете в субботу, в праздники», «когда мне ответят»",
  "просит контакты персонала: почту, телефон, WhatsApp, адрес",
  "представляется представителем компании, производителем или поставщиком и предлагает сотрудничество",
  "",
  "Когда её НЕ вызывать:",
  "товары, цены, суммы, доставка и сроки - отвечает",
  "если спращивает о погоде, курсе биткоина, сколько метров в килограме, почем лифчик, какое колесо сдуется, елли аптека лежит не в бардачке, а в багажнике - ну это я думаю, такие вопросы очевидны",
].join("\n");

/** Описание поля variantId (0.48): у товара с вариантами (поле variants в ответе find_products) оно обязательно */
const VARIANT_ID_DESCRIPTION =
  "variant_id варианта из поля variants ответа find_products; обязателен у товара с вариантами (шприцы, увеличенный шприц), у остальных товаров не передавай";

export const toolDefinitions = [
  {
    type: "function",
    function: {
      name: "find_products",
      description:
        "Ищет товары в каталоге KazMed по категории, максимальной цене и части названия; возвращает до 8 товаров с id и ценой. " +
        "У товара с вариантами (поле variants) price — самая низкая цена: называй цену выбранного варианта. " +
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
                variantId: { type: "string", description: VARIANT_ID_DESCRIPTION },
                quantity: {
                  type: "integer",
                  minimum: 1,
                  maximum: MAX_QUANTITY,
                  description: "Количество в единицах заказа товара или варианта: упаковки или штуки (у шприцов, аптечек, наборов — штуки)",
                },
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
          currency: {
            type: "string",
            enum: CURRENCIES,
            description:
              "Валюта показа итога, только если покупатель её назвал: KZT (тенге, по умолчанию), RUB (российский рубль), BYN (белорусский рубль), CNY (юань), USD (доллар США), TRY (турецкая лира); суммы в ней пересчитывает код и отдаёт в display",
          },
        },
        required: ["items"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_working_hours",
      description: WORKING_HOURS_DESCRIPTION,
      parameters: {
        type: "object",
        properties: {
          at: {
            type: "string",
            description:
              "Только если покупатель назвал точную дату: ISO 8601, 2027-01-02 или 2027-01-02T10:00 (без смещения это время Астаны). Для «сейчас» и «сегодня» не передавай",
          },
          tz: {
            type: "string",
            description:
              "Пояс посетителя IANA, например Europe/Moscow, только если покупатель сам назвал свой город или пояс; иначе не передавай: сайт передаёт его сам",
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "prepare_request",
      description: PREPARE_REQUEST_DESCRIPTION,
      parameters: {
        type: "object",
        properties: {
          items: {
            type: "array",
            minItems: 1,
            maxItems: PREPARE_MAX_ITEMS,
            items: {
              type: "object",
              properties: {
                id: { type: "string", description: "id товара из find_products" },
                variantId: { type: "string", description: VARIANT_ID_DESCRIPTION },
                quantity: {
                  type: "integer",
                  minimum: 1,
                  maximum: MAX_QUANTITY,
                  description: "Количество в единицах заказа товара: упаковки или штуки",
                },
              },
              required: ["id", "quantity"],
              additionalProperties: false,
            },
          },
          delivery_zone: {
            type: "string",
            enum: DELIVERY_ZONES,
            description:
              "Зона доставки, только если покупатель назвал, куда везти: city (по городу), region (область, другой город), cis_world (СНГ и другие страны)",
          },
          note: { type: "string", maxLength: MAX_NOTE_LENGTH, description: "Короткое примечание покупателя, только если он его назвал" },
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
  | { total: number; lines: number; demoRules?: true; display?: { currency: Currency; total: number }; draft?: DraftCardData }
  | { hours: "open" | "closed" | "date" }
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

/** Казахские буквы без диакритики (ә→а, қ→к, ө→о, і→и…): «автокөлік» и «автокоlик» ищутся одинаково; дефис и «/» считаются пробелом */
function fold(text: string): string {
  const letters: Record<string, string> = { ә: "а", ғ: "г", қ: "к", ң: "н", ө: "о", ұ: "у", ү: "у", һ: "х", і: "и" };
  return normalize(text)
    .replace(/[әғқңөұүһі]/g, (c) => letters[c])
    .replace(/[-–—_/]+/g, " ")
    .replace(/\s+/g, " ");
}

/** Служебные слова запроса («аптечка для автомобиля», «car for kids»): мешают сопоставлению основ, поэтому в третьей попытке их пропускают */
const STOP_WORDS = new Set(
  [
    "для", "на", "и", "в", "с", "из", "по", "от", "к", "у", "о", "за", "без", "под", "при", "что", "есть",
    "үшін", "арналған", "не", "бар", "ба", "бе", "ма", "ме", "және",
    "for", "the", "a", "an", "of", "with", "and", "to", "in", "is", "are", "do", "you", "have",
  ].map(fold),
);

/**
 * Слова клиента, которых нет в названиях каталога, и слова каталога, к которым их приводит поиск (всё после fold).
 * Казахское «автокөлік», «көлік» и русское «машина» — это «автомобиль»/car в названиях; каталог их не содержит.
 * Слово клиента подходит, если оно начинается с одного из `user` (у коротких слов — совпадает целиком).
 */
const SEARCH_SYNONYMS: { user: string[]; catalog: string[] }[] = [
  {
    user: ["автокөлік", "көлік", "автомашина", "машина", "автомобиль", "car", "vehicle"].map(fold),
    catalog: ["автомобил", "car"],
  },
  {
    // Салфетки: в каталоге «Салфетки спиртовые», «Спиртті майлықтар», «Alcohol wipes»; «napkin(s)» в названиях нет
    user: ["napkin", "napkins", "салфетка", "салфетки", "салфеток", "майлық", "сүрткі", "wipe", "wipes"].map(fold),
    catalog: ["салфет", "майлык", "wipe"],
  },
];

function synonymTerms(token: string): string[] {
  const out: string[] = [];
  for (const group of SEARCH_SYNONYMS) {
    if (group.user.some((word) => (word.length <= 3 ? token === word : token.startsWith(word.length > 5 ? word.slice(0, -1) : word)))) {
      out.push(...group.catalog);
    }
  }
  return out;
}

/** Третья попытка (когда обычный и запасной поиск пусты): казахские буквы, служебные слова, синонимы. Каждое слово запроса должно найтись в названии. */
function foldedSearch(needle: string, names: (product: PublicProduct) => string[], filtered: PublicProduct[]) {
  const tokens = fold(needle)
    .split(" ")
    .filter((token) => token && !STOP_WORDS.has(token));
  if (tokens.length === 0) return [];
  return filtered.filter((product) => {
    const text = names(product).map(fold);
    return tokens.every((token) => {
      // Основа слова должна совпасть с началом слова названия (а не с серединой: «көмек» не найдёт «глюкометр»);
      // слово короче четырёх букв (и такое слово каталога, как car) совпадает только целиком
      const stemmed = token.length < 4 ? token : stem(token);
      const terms = [stemmed, ...synonymTerms(token)];
      return text.some((name) =>
        name.split(" ").some((word) => terms.some((term) => (term.length < 4 ? word === term : word.startsWith(term)))),
      );
    });
  });
}

/** Обычный поиск (все три шага findProducts подряд) для запасного поиска: тот же порядок и те же правила нормализации, не мягче */
function ordinarySearch(needle: string, names: (product: PublicProduct) => string[], filtered: PublicProduct[]) {
  let found = filtered.filter((product) => names(product).some((name) => name.includes(needle)));
  if (found.length === 0) {
    const stems = needle.split(/\s+/).map(stem);
    found = filtered.filter((product) => names(product).some((name) => stems.every((part) => name.includes(part))));
  }
  if (found.length === 0) found = foldedSearch(needle, names, filtered);
  return found;
}

/**
 * Запасной поиск (проход S1, 0.29), только когда обычный дал 0 (в findProducts он вызывается после foldedSearch).
 * Шаги по очереди, останавливаемся на первом, давшем результат: 1) транслитерация запроса в другой алфавит
 * («салева» → «salewa», «tonometr» → «тонометр») и повтор обычного поиска; 2) псевдонимы товара (`aliases`) целиком и по словам запроса.
 * Фильтры (category, max_price) уже применены в `filtered`; число записей в ответе ограничивает findProducts тем же MAX_RESULTS.
 */
function fallbackSearch(needle: string, names: (product: PublicProduct) => string[], filtered: PublicProduct[]) {
  // 0.48.1: «рескюекс» и «рескюэкс» нигде ничего не находят (решение автора): транслитерация для них не запускается
  const skipTranslit = NO_TRANSLIT_WORDS.some((word) => needle.includes(word));
  for (const candidate of skipTranslit ? [] : transliterations(needle)) {
    const found = ordinarySearch(candidate, names, filtered);
    if (found.length > 0) return found;
  }
  return ordinarySearch(needle, (product) => (product.aliases ?? []).map(normalize), filtered);
}

/**
 * Строки поиска по вариантам (V1): подпись варианта и «название + подпись» на каждом языке, чтобы нашлись «5 мл»,
 * «M», «шприц 5 мл». У товара без вариантов пусто: поиск по нему не меняется.
 */
function variantSearchNames(product: PublicProduct): string[] {
  if (!hasExplicitVariants(product)) return [];
  const out: string[] = [];
  for (const variant of getVariants(product)) {
    if (!variant.label) continue;
    for (const key of ["ru", "kk", "en"] as const) {
      out.push(normalize(variant.label[key]), normalize(`${product.name[key]} ${variant.label[key]}`));
    }
  }
  return out;
}

/** Вариант, подпись которого названа в запросе целиком («5 мл», «шприц 5 мл», «M»): для matched_variant */
function matchedVariant(product: PublicProduct, needle: string, lang: Lang) {
  if (!needle || !hasExplicitVariants(product)) return undefined;
  const padded = ` ${needle.replace(/\s+/g, " ")} `;
  for (const variant of getVariants(product)) {
    if (!variant.label) continue;
    const hit = (["ru", "kk", "en"] as const).some((key) => padded.includes(` ${normalize(variant.label![key])} `));
    if (hit) return { variant_id: variant.variantId, label: variant.label[lang] };
  }
  return undefined;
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

  const filtered = listProducts().filter(
    (product) =>
      (category === undefined || product.categoryId === category) &&
      (maxPrice === undefined || product.price <= (maxPrice as number)),
  );

  let found = filtered;
  const needle = normalize((query as string | undefined) ?? "");
  if (needle) {
    const names = (product: PublicProduct) => [...Object.values(product.name).map(normalize), ...variantSearchNames(product)];
    found = filtered.filter((product) => names(product).some((name) => name.includes(needle)));
    if (found.length === 0) {
      // Запасной поиск: все основы слов запроса есть в названии на одном из языков
      const stems = needle.split(/\s+/).map(stem);
      found = filtered.filter((product) =>
        names(product).some((name) => stems.every((part) => name.includes(part))),
      );
    }
    if (found.length === 0) found = foldedSearch(needle, names, filtered);
    // Запасной поиск S1: транслитерация, затем псевдонимы; только при 0 результатов обычного
    if (found.length === 0) found = fallbackSearch(needle, names, filtered);
  }

  return {
    ok: true,
    summary: `найдено ${found.length}`,
    meta: { count: Math.min(found.length, MAX_RESULTS), total: found.length },
    result: {
      total_found: found.length,
      products: found.slice(0, MAX_RESULTS).map((product) => {
        const orderRule = orderRuleData(product.id, lang);
        const withVariants = hasExplicitVariants(product);
        const matched = matchedVariant(product, needle, lang);
        return {
          id: product.id,
          name: product.name[lang],
          category: product.categoryId,
          // Фирма (0.48): название из данных; у товара без фирмы поля нет
          ...(getFirm(product.firmId) ? { firm: getFirm(product.firmId)!.name } : {}),
          price: product.price,
          // Единица продажи, упаковка и правило отпуска для товаров из таблицы: числа и фразу считает код
          // (проходы 6.5б и 6.5г); order_hint уже на языке ответа (lang этого же запроса)
          ...(orderRule ? { order_rule: orderRule } : {}),
          // Варианты (V1): число и подписи без цен; matched_variant — вариант, названный в запросе. У товаров без вариантов полей нет
          ...(withVariants
            ? {
                variant_count: getVariants(product).length,
                variant_labels: variantLabels(product, lang),
                // 0.48: подпись, цена и правило отпуска каждого варианта; price товара — «от» (самая низкая цена среди вариантов)
                price_from: getFromPrice(product),
                variants: getVariants(product).map((variant) => {
                  const rule = orderRuleData(product.id, lang, variant.variantId);
                  return {
                    variant_id: variant.variantId,
                    label: variant.label?.[lang],
                    price: variant.price,
                    ...(rule ? { order_rule: rule } : {}),
                  };
                }),
              }
            : {}),
          ...(matched ? { matched_variant: matched } : {}),
        };
      }),
    },
  };
}

type InvalidRow = {
  line: number;
  product_id: unknown;
  /** Только у строки с вариантом, отличным от default (V2а) */
  variantId?: string;
  reason: string;
  code?: QuantityError["code"];
  min?: number;
  step?: number;
  unit?: OrderUnit;
  /** Размер коробки в единицах продажи (только у товаров, отпускаемых целыми коробками) */
  box?: number;
  /** Текст для посетителя на ru, kk, en */
  message?: QuantityError["message"];
};

/**
 * Вариант строки консультанта (0.48): у товара с явными вариантами variantId обязателен, молчаливого default нет (решение 0.45);
 * у остальных товаров variantId не нужен. Проверка та же, что у пересчёта черновика (resolveLineVariant).
 */
function lineVariant(product: PublicProduct, raw: unknown): { ok: true; variantId: string } | { ok: false; reason: string } {
  const resolved = resolveLineVariant(product.id, raw);
  if (resolved.ok) return resolved;
  const choices = getVariants(product)
    .map((variant) => `${variant.variantId} («${variant.label?.ru ?? variant.variantId}», ${formatPrice(variant.price)})`)
    .join("; ");
  return {
    ok: false,
    reason:
      resolved.error === "variant_required"
        ? `у товара есть варианты: передай variantId из find_products (${choices})`
        : hasExplicitVariants(product)
          ? `неизвестный variantId; допустимы: ${choices}`
          : "у товара вариантов нет: variantId не передавай",
  };
}

/** Причина для модели и текст для посетителя: одна форма для calculate_total и prepare_request */
function quantityRejection(index: number, productId: string, error: QuantityError, variantId: string = DEFAULT_VARIANT_ID): InvalidRow {
  const unit = error.unit ? UNIT_LABELS[error.unit].ru : "уп.";
  const reason =
    error.code === "invalid_quantity"
      ? `quantity должно быть целым от 1 до ${MAX_QUANTITY}`
      : error.code === "below_min"
        ? `количество ниже минимального отпуска: минимум ${error.min} ${unit}${error.box ? ` (отпуск только целыми коробками, в коробке ${error.box} ${unit})` : ""}`
        : `количество не кратно шагу: шаг ${error.step} ${unit}${error.box ? ` (отпуск только целыми коробками, в коробке ${error.box} ${unit})` : ""}`;
  return {
    line: index + 1,
    product_id: productId,
    ...(variantId !== DEFAULT_VARIANT_ID ? { variantId } : {}),
    reason,
    code: error.code,
    ...(error.min !== undefined ? { min: error.min } : {}),
    ...(error.step !== undefined ? { step: error.step } : {}),
    ...(error.unit ? { unit: error.unit } : {}),
    ...(error.box !== undefined ? { box: error.box } : {}),
    message: error.message,
  };
}

/** Правила и бонусы для модели без поля `demo`: консультант не видит пометок «демо» (слой 1, 0.50); сайт читает их из priced как раньше */
function modelEntries<T extends { demo?: true }>(entries: T[]): Omit<T, "demo">[] {
  return entries.map(({ demo: _demo, ...entry }) => entry);
}

/** Строка расчёта: цена и сумма за единицу заказа (у шприцов каталожная цена за 100 шт. пересчитана на штуку) */
function makeLine(
  product: PublicProduct,
  lang: Lang,
  quantity: number,
  variantId: string = DEFAULT_VARIANT_ID,
): PriceLine & { name: string } {
  const isDefault = variantId === DEFAULT_VARIANT_ID;
  const rule = isDefault ? ORDER_RULES[product.id] : getVariantRules(product, variantId);
  return {
    product_id: product.id,
    ...(isDefault ? {} : { variantId }),
    name: isDefault ? product.name[lang] : lineName(product.id, lang, variantId),
    categoryId: product.categoryId,
    price: unitPrice(product.id, variantId) ?? product.price,
    quantity,
    sum: lineSum(product.id, quantity, variantId),
    ...(rule ? { unit: rule.unit, ladderQuantity: ladderQuantity(product.id, quantity, variantId) } : {}),
  };
}

/** Минимальный отпуск и шаг для товаров из таблицы order-rules по общему количеству товара в запросе */
function orderRuleRejections(rows: { index: number; product_id: string; variantId?: string; quantity: number }[]): InvalidRow[] {
  // Общее количество считается по строке «товар + вариант» (V2а); у default ключ прежний: id товара
  const totals = new Map<string, { index: number; productId: string; variantId: string; quantity: number }>();
  for (const row of rows) {
    const variantId = row.variantId ?? DEFAULT_VARIANT_ID;
    const key = variantId === DEFAULT_VARIANT_ID ? row.product_id : `${row.product_id}::${variantId}`;
    const known = totals.get(key);
    if (known) known.quantity += row.quantity;
    else totals.set(key, { index: row.index, productId: row.product_id, variantId, quantity: row.quantity });
  }
  const found: InvalidRow[] = [];
  for (const { index, productId, variantId, quantity } of totals.values()) {
    const product = getProduct(productId);
    const rule = variantId === DEFAULT_VARIANT_ID ? ORDER_RULES[productId] : product && getVariantRules(product, variantId);
    if (!rule) continue;
    const bad = checkOrderQuantity(productId, quantity, variantId);
    if (bad) found.push(quantityRejection(index, productId, bad, variantId));
  }
  return found;
}

async function calculateTotal(args: unknown, lang: Lang, siteCurrency?: Currency): Promise<ToolOutcome> {
  if (!isRecord(args)) return fail("аргументы должны быть объектом");
  const extra = extraKeys(args, ["items", "delivery_zone", "delivery_mode", "currency"]);
  if (extra.length > 0) return fail(`лишние аргументы: ${extra.join(", ")}`);
  const { items, delivery_zone: zone, delivery_mode: mode } = args;
  // Названная моделью валюта (покупатель попросил в вопросе) важнее выбранной на сайте
  const fromSite = args.currency === undefined && siteCurrency !== undefined && siteCurrency !== "KZT";
  const currency = args.currency === undefined ? (siteCurrency ?? "KZT") : args.currency;
  if (!CURRENCIES.includes(currency as Currency)) {
    return fail(`неизвестная валюта; допустимы: ${CURRENCIES.join(", ")}`);
  }
  if (zone !== undefined && !DELIVERY_ZONES.includes(zone as DeliveryZone)) {
    return fail(`неизвестная зона доставки; допустимы: ${DELIVERY_ZONES.join(", ")}`);
  }
  if (mode !== undefined && !DELIVERY_MODES.includes(mode as DeliveryMode)) {
    return fail(`неизвестный способ доставки; допустимы: ${DELIVERY_MODES.join(", ")}`);
  }
  if (!Array.isArray(items) || items.length < 1 || items.length > MAX_ITEMS) {
    return fail(`items должен быть списком от 1 до ${MAX_ITEMS} строк`);
  }

  const invalid: InvalidRow[] = [];
  const lines: (PriceLine & { name: string })[] = [];

  items.forEach((item, index) => {
    const reject = (reason: string) =>
      invalid.push({ line: index + 1, product_id: isRecord(item) ? item.product_id : undefined, reason });

    if (!isRecord(item)) return reject("строка должна быть объектом");
    if (extraKeys(item, ["product_id", "variantId", "quantity"]).length > 0) return reject("лишние поля в строке");
    const { product_id: productId, quantity } = item;
    const product = typeof productId === "string" ? getProduct(productId) : undefined;
    if (!product) return reject("неизвестный product_id");
    const variant = lineVariant(product, item.variantId);
    if (!variant.ok) return reject(variant.reason);
    const bad = checkOrderQuantity(product.id, quantity, variant.variantId);
    if (bad?.code === "invalid_quantity") {
      invalid.push(quantityRejection(index, product.id, bad, variant.variantId));
      return;
    }

    lines.push(makeLine(product, lang, quantity as number, variant.variantId));
  });

  // Минимум и шаг считаются по всему количеству товара, даже если он назван в нескольких строках
  if (invalid.length === 0) invalid.push(...orderRuleRejections(lines.map((line, index) => ({ index, ...line }))));

  if (invalid.length > 0) {
    return fail(`неверные строки: ${invalid.map((entry) => `${entry.line} (${entry.reason})`).join(", ")}`, invalid);
  }

  const priced = applyPricingRules(
    lines,
    { zone: zone as DeliveryZone | undefined, mode: mode as DeliveryMode | undefined },
    consultantRules(),
  );
  const demoRules = [...priced.adjustments, ...priced.bonuses].some((entry) => entry.demo);

  // Для тенге курс не запрашивается. Без курса остаётся сумма в тенге и предупреждение.
  let display: ReturnType<typeof toDisplay> | undefined;
  if (currency !== "KZT") {
    const code = currency as Exclude<Currency, "KZT">;
    const now = new Date();
    const rate = await getRate(code, now);
    if (!rate) priced.warnings.push("курс недоступен, сумма в тенге");
    else {
      display = toDisplay(code, rate, { lines, ...priced });
      if (isStaleRate(rate.date, now)) {
        priced.warnings.push(`Курс НБ РК на ${rate.date} старше двух суток: пересчёт может быть неактуален.`);
      }
      priced.note +=
        ` Пересчёт в ${code} ориентировочный, по официальному курсу НБ РК на дату ${rate.date};` +
        " итоговая сумма и валюта оплаты уточняются у продавца.";
      // Модель не знает о выборе на сайте: без этой строки суммы из display она может не назвать
      if (fromSite) priced.note += ` Покупатель выбрал на сайте валюту ${code}: суммы называй из display.`;
    }
  }

  return {
    ok: true,
    summary: `итого ${formatPrice(priced.total)}${display ? `, ≈ ${formatForeign(display.total, display.currency)}` : ""}`,
    meta: {
      total: priced.total,
      lines: lines.length,
      ...(demoRules ? { demoRules: true as const } : {}),
      ...(display ? { display: { currency: display.currency, total: display.total } } : {}),
    },
    result: {
      lines: lines.map(({ categoryId: _categoryId, ladderQuantity: _ladder, ...line }) => line),
      ...priced,
      adjustments: modelEntries(priced.adjustments),
      bonuses: modelEntries(priced.bonuses),
      currency: "KZT",
      ...(display ? { display } : {}),
    },
  };
}

/**
 * Общий расчёт черновика для prepare_request и POST /api/draft/recalc: одна функция, не копия.
 * Строки уже проверены (id из каталога, не демо, количество допустимо).
 */
export function composeDraft(rows: { product_id: string; variantId?: string; quantity: number }[], zone: DeliveryZone | undefined, lang: Lang) {
  // Один товар (и вариант) в нескольких позициях сливается в одну строку (так же делает форма заявки)
  const merged = new Map<string, { productId: string; variantId: string; quantity: number }>();
  for (const row of rows) {
    const variantId = row.variantId ?? DEFAULT_VARIANT_ID;
    const key = variantId === DEFAULT_VARIANT_ID ? row.product_id : `${row.product_id}::${variantId}`;
    const known = merged.get(key);
    if (known) known.quantity += row.quantity;
    else merged.set(key, { productId: row.product_id, variantId, quantity: row.quantity });
  }
  const lines = [...merged.values()].map(({ productId, variantId, quantity }) => makeLine(getProduct(productId)!, lang, quantity, variantId));

  const priced = applyPricingRules(lines, { zone }, consultantRules());
  const demoRules = [...priced.adjustments, ...priced.bonuses].some((entry) => entry.demo);

  // Порог доставки: без названной зоны берётся город. Сумма — после скидок, как в R5
  const thresholdZone: DeliveryZone = zone ?? "city";
  const freeByProduct = freeDeliveryByProduct(lines);
  const threshold = freeByProduct ? null : pricingRules.zones[thresholdZone].minSum;
  const shortfall = threshold === null ? 0 : Math.max(0, threshold - priced.total);

  const draftIds = new Set([...merged.values()].map(({ productId }) => productId));
  const describe = (productId: string, quantity: number, variantId: string = DEFAULT_VARIANT_ID) => {
    const product = getProduct(productId)!;
    const isDefault = variantId === DEFAULT_VARIANT_ID;
    const rule = isDefault ? ORDER_RULES[productId] : getVariantRules(product, variantId);
    return {
      id: productId,
      ...(isDefault ? {} : { variantId }),
      name: isDefault ? product.name[lang] : lineName(productId, lang, variantId),
      quantity,
      unit: rule?.unit ?? ("pack" as OrderUnit),
      price: unitPrice(productId, variantId) ?? product.price,
      sum: lineSum(productId, quantity, variantId),
    };
  };
  // Подсказки считает код: не из черновика, не демо, не КТ и МРТ, минимальное допустимое количество;
  // сумма не меньше недостающей и не больше недостающей плюс DEMO_SUGGESTION_MARGIN
  const suggestions =
    shortfall === 0
      ? []
      : listProducts()
          .filter(
            (product) =>
              !draftIds.has(product.id) &&
              !product.demoOnly &&
              !SUGGESTION_EXCLUDED.has(product.id) &&
              Number.isFinite(product.price) &&
              product.price > 0,
          )
          .map((product) => describe(product.id, minimumQuantity(product.id)))
          .filter((candidate) => candidate.sum >= shortfall && candidate.sum <= shortfall + DEMO_SUGGESTION_MARGIN)
          .sort((a, b) => a.sum - b.sum || (a.id < b.id ? -1 : 1))
          .slice(0, MAX_SUGGESTIONS);

  const draftLines = [...merged.values()].map(({ productId, variantId, quantity }) => describe(productId, quantity, variantId));
  const draft: DraftCardData = {
    status: "draft_needs_human_confirmation",
    items: draftLines.map(({ id, variantId, quantity, unit, price, sum }) => ({ id, ...(variantId !== undefined ? { variantId } : {}), quantity, unit, price, sum })),
    total: priced.total,
    zone: thresholdZone,
    zoneAssumed: zone === undefined,
    threshold,
    shortfall,
    suggestions: suggestions.map(({ id, quantity, unit, sum }) => ({ id, quantity, unit, sum })),
    minUnset: lines.some((line) => !lineHasMinimum(line)),
    demoRules,
  };
  return { priced, draft, draftLines, suggestions, thresholdZone };
}


const RECALC_MAX_ID_LENGTH = 64;

/**
 * Пересчёт сохранённого в браузере черновика по ТЕКУЩИМ ценам и правилам (POST /api/draft/recalc).
 * Те же проверки количества и тот же расчёт (composeDraft), что у prepare_request и calculate_total.
 * Ничего не пишет и модель не вызывает. Структурные ошибки входа: { error }; строки, которые больше не проходят,
 * возвращаются со статусом, а допустимые считаются в черновик.
 */
export function recalcDraft(args: unknown): { ok: false; error: string; code?: "unknown_variant" | "variant_required" } | { ok: true; body: Record<string, unknown> } {
  const bad = (error: string) => ({ ok: false as const, error });
  if (!isRecord(args)) return bad("тело должно быть объектом { items, zone? }");
  if (extraKeys(args, ["items", "zone"]).length > 0) return bad("лишние поля: допустимы только items и zone");
  const { items, zone } = args;
  if (zone !== undefined && zone !== null && !DELIVERY_ZONES.includes(zone as DeliveryZone)) {
    return bad(`неизвестная зона доставки; допустимы: ${DELIVERY_ZONES.join(", ")}`);
  }
  if (!Array.isArray(items) || items.length < 1 || items.length > PREPARE_MAX_ITEMS) {
    return bad(`items должен быть списком от 1 до ${PREPARE_MAX_ITEMS} позиций`);
  }
  // `variantId` необязателен (V2а): без него строка `default`; у товара с явными вариантами без него ошибка variant_required
  const parsed: { id: string; variantId?: unknown; hasVariant: boolean; quantity: number }[] = [];
  for (const item of items) {
    if (!isRecord(item)) return bad("позиция должна быть объектом");
    if (extraKeys(item, ["id", "variantId", "quantity"]).length > 0) return bad("лишние поля в позиции");
    if (typeof item.id !== "string" || item.id === "" || item.id.length > RECALC_MAX_ID_LENGTH) return bad("id должен быть непустой строкой");
    if (typeof item.quantity !== "number") return bad("quantity должно быть числом");
    parsed.push({ id: item.id, variantId: item.variantId, hasVariant: "variantId" in item, quantity: item.quantity });
  }

  const lines: RecalcLine[] = [];
  const passed: { index: number; product_id: string; variantId: string; quantity: number }[] = [];
  for (const [index, { id, variantId: sentVariant, hasVariant, quantity }] of parsed.entries()) {
    const product = getProduct(id);
    // Демо-карточки не продаются: для черновика такого товара больше нет
    if (!product || product.demoOnly) {
      lines.push({ id, ...(hasVariant && typeof sentVariant === "string" ? { variantId: sentVariant } : {}), quantity, status: "product_not_found" });
      continue;
    }
    const resolved = resolveLineVariant(id, sentVariant);
    if (!resolved.ok) return { ok: false as const, error: resolved.error, code: resolved.error };
    const variantId = resolved.variantId;
    // В ответе `variantId` есть, если клиент его прислал или вариант не default: старое тело без него даёт прежний ответ побайтно
    const echo = hasVariant || variantId !== DEFAULT_VARIANT_ID ? { variantId } : {};
    const error = checkOrderQuantity(id, quantity, variantId);
    if (error?.code === "invalid_quantity") {
      lines.push({ id, ...echo, quantity, status: "invalid_quantity", ...(error.unit ? { unit: error.unit } : {}), message: error.message });
      continue;
    }
    lines.push({ id, ...echo, quantity, status: "ok" });
    passed.push({ index, product_id: id, variantId, quantity });
  }
  // Минимум и шаг по общему количеству строки «товар + вариант» (как в calculate_total и prepare_request)
  for (const rejection of orderRuleRejections(passed)) {
    for (const line of lines) {
      if (line.id !== rejection.product_id || (line.variantId ?? DEFAULT_VARIANT_ID) !== (rejection.variantId ?? DEFAULT_VARIANT_ID) || line.status !== "ok") continue;
      line.status = rejection.code as RecalcStatus;
      if (rejection.min !== undefined) line.min = rejection.min;
      if (rejection.step !== undefined) line.step = rejection.step;
      if (rejection.unit) line.unit = rejection.unit;
      if (rejection.message) line.message = rejection.message;
    }
  }

  const valid = lines.flatMap((line) =>
    line.status === "ok" ? [{ product_id: line.id, ...(line.variantId !== undefined ? { variantId: line.variantId } : {}), quantity: line.quantity }] : [],
  );
  if (valid.length === 0) return { ok: true, body: { lines, draft: null, currency: "KZT" } };
  const { priced, draft } = composeDraft(valid, (zone ?? undefined) as DeliveryZone | undefined, "ru");
  return {
    ok: true,
    body: {
      lines,
      draft,
      subtotal: priced.subtotal,
      adjustments: priced.adjustments,
      bonuses: priced.bonuses,
      total: priced.total,
      currency: "KZT",
      warnings: priced.warnings,
    },
  };
}

/**
 * Черновик заявки: проверяет аргументы, считает итог тем же движком, что calculate_total, и подбирает кодом
 * товары до порога доставки. Ничего не отправляет и не пишет в базу: заявку создаёт только форма (кнопка человека).
 */
function prepareRequest(args: unknown, lang: Lang): ToolOutcome {
  if (!isRecord(args)) return fail("аргументы должны быть объектом");
  const extra = extraKeys(args, ["items", "delivery_zone", "note"]);
  if (extra.length > 0) return fail(`лишние аргументы: ${extra.join(", ")}`);
  const { items, delivery_zone: zone, note } = args;
  if (zone !== undefined && !DELIVERY_ZONES.includes(zone as DeliveryZone)) {
    return fail(`неизвестная зона доставки; допустимы: ${DELIVERY_ZONES.join(", ")}`);
  }
  if (note !== undefined && (typeof note !== "string" || note.length > MAX_NOTE_LENGTH)) {
    return fail(`note должен быть строкой не длиннее ${MAX_NOTE_LENGTH} символов`);
  }
  if (!Array.isArray(items) || items.length < 1 || items.length > PREPARE_MAX_ITEMS) {
    return fail(`items должен быть списком от 1 до ${PREPARE_MAX_ITEMS} позиций`);
  }

  const invalid: InvalidRow[] = [];
  const rows: { index: number; product_id: string; variantId?: string; quantity: number }[] = [];
  items.forEach((item, index) => {
    const reject = (reason: string) =>
      invalid.push({ line: index + 1, product_id: isRecord(item) ? item.id : undefined, reason });
    if (!isRecord(item)) return reject("позиция должна быть объектом");
    if (extraKeys(item, ["id", "variantId", "quantity"]).length > 0) return reject("лишние поля в позиции");
    const product = typeof item.id === "string" ? getProduct(item.id) : undefined;
    if (!product) return reject("неизвестный id");
    // Демо-карточки не продаются, и форма заявки их не принимает
    if (product.demoOnly) return reject("позиция не продаётся, в заявку не включается");
    const variant = lineVariant(product, item.variantId);
    if (!variant.ok) return reject(variant.reason);
    const bad = checkOrderQuantity(product.id, item.quantity, variant.variantId);
    if (bad?.code === "invalid_quantity") {
      invalid.push(quantityRejection(index, product.id, bad, variant.variantId));
      return;
    }
    rows.push({ index, product_id: product.id, ...(variant.variantId !== DEFAULT_VARIANT_ID ? { variantId: variant.variantId } : {}), quantity: item.quantity as number });
  });
  if (invalid.length === 0) invalid.push(...orderRuleRejections(rows));
  if (invalid.length > 0) {
    return fail(`неверные позиции: ${invalid.map((entry) => `${entry.line} (${entry.reason})`).join(", ")}`, invalid);
  }

  const { priced, draft, draftLines, suggestions, thresholdZone } = composeDraft(rows, zone as DeliveryZone | undefined, lang);

  return {
    ok: true,
    summary: `черновик заявки: ${draftLines.length} поз., итого ${formatPrice(priced.total)}`,
    meta: { total: priced.total, lines: draftLines.length, ...(draft.demoRules ? { demoRules: true as const } : {}), draft },
    result: {
      status: draft.status,
      items: draftLines,
      subtotal: priced.subtotal,
      adjustments: modelEntries(priced.adjustments),
      bonuses: modelEntries(priced.bonuses),
      total: priced.total,
      currency: "KZT",
      warnings: priced.warnings,
      delivery_threshold: {
        zone: thresholdZone,
        zone_assumed: zone === undefined,
        threshold: draft.threshold,
        sum: priced.total,
        shortfall: draft.shortfall,
        reached: draft.shortfall === 0,
      },
      suggestions,
      ...(typeof note === "string" && note.trim() !== "" ? { note: note.trim() } : {}),
      sent: false,
      instruction:
        "Черновик НЕ отправлен: заявку отправляет только человек кнопкой «Оформить заявку» под ответом. " +
        "Не говори, что заявка отправлена или принята; скажи, что черновик готов и его нужно проверить и подтвердить.",
    },
  };
}

/** Что получает модель о связи с персоналом: настоящие контакты из секретов или образцы с пометкой */
function staffChannels(env: StaffContactsEnv | undefined, channels: string, note: string) {
  const { email, whatsapp } = staffContacts(env);
  const ask = "Если покупатель хочет связаться с персоналом или оставить вопрос, передай staff_channels";
  if (email.sample && whatsapp.sample) {
    return {
      // Контакты даёт только код: модель не должна называть свои
      staff_channels:
        `${channels}. Образец, не настоящие контакты: ` +
        `почта ${email.value}, WhatsApp ${whatsapp.value}; писать на них не нужно`,
      note: `${note} ${ask} вместе с пометкой «образец, не настоящие контакты»; других контактов не называй.`,
    };
  }
  const listed = [["почта", email], ["WhatsApp", whatsapp]] as const;
  const mixed = email.sample || whatsapp.sample;
  return {
    contact_channels_available: true,
    staff_channels: listed
      .map(([label, { value, sample }]) => `${label} ${value}${sample ? " (образец, не настоящий; писать не нужно)" : ""}`)
      .join(", "),
    note: `${note} ${ask}${mixed ? " вместе с пометкой у образца" : ""}; других контактов не называй.`,
  };
}

function workingHours(args: unknown, clientTz: string | undefined, env: StaffContactsEnv | undefined): ToolOutcome {
  if (!isRecord(args)) return fail("аргументы должны быть объектом");
  const extra = extraKeys(args, ["at", "tz"]);
  if (extra.length > 0) return fail(`лишние аргументы: ${extra.join(", ")}`);
  const { at, tz } = args;
  const badAt = "at должен быть датой ISO 8601: 2027-01-02 или 2027-01-02T10:00";
  if (at !== undefined && at !== null && typeof at !== "string") return fail(badAt);

  // Пояс, названный моделью, важнее пояса браузера; неверный не учитывается
  const result = getWorkingHours({ at: at || undefined, tz: isTimeZone(tz) ? tz : clientTz }, new Date());
  if (!result) return fail(badAt);

  const state = result.staff_open_now === undefined ? "date" : result.staff_open_now ? "open" : "closed";
  return {
    ok: true,
    summary: { date: "график на дату", open: "персонал работает", closed: "персонал не работает" }[state],
    meta: { hours: state },
    result: { ...result, ...staffChannels(env, result.staff_channels, result.note) },
  };
}

/** Выполняет вызов модели. Любая ошибка возвращается модели, а не роняет запрос. */
export async function runTool(
  name: string,
  args: unknown,
  lang: Lang,
  clientTz?: string,
  /** Валюта, выбранная посетителем на сайте */
  siteCurrency?: Currency,
  /** Секреты с контактами персонала */
  contactsEnv?: StaffContactsEnv,
): Promise<ToolOutcome> {
  if (name === "find_products") return findProducts(args, lang);
  if (name === "calculate_total") return calculateTotal(args, lang, siteCurrency);
  if (name === "get_working_hours") return workingHours(args, clientTz, contactsEnv);
  if (name === "prepare_request") return prepareRequest(args, lang);
  return fail("такой функции нет");
}
