/**
 * Функции консультанта. Единственный доступ модели к данным: аргументы проверяются здесь,
 * деньги и числа считает код.
 */

import { staffContacts, type StaffContactsEnv } from "../src/data/contacts";
import { categories, getProduct, products, type CategoryId } from "../src/data/products";
import { formatForeign, formatPrice } from "../src/lib/format";
import type { Lang } from "../src/i18n/lang";
import { CURRENCIES, getRate, isStaleRate, toDisplay, type Currency } from "./currency";
import {
  applyPricingRules,
  DELIVERY_MODES,
  DELIVERY_ZONES,
  type DeliveryMode,
  type DeliveryZone,
  type PriceLine,
} from "./pricing-rules";
import { getWorkingHours, isTimeZone } from "./working-hours";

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
  "товары, цены, суммы, скидки, доставка и сроки - отвечает",
  "если спращивает о погоде, курсе биткоина, сколько метров в килограме, почем лифчик, какое колесо сдуется, елли аптека лежит не в бардачке, а в багажнике - ну это я думаю, такие вопросы очевидны",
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
];

/** Структурный итог вызова: из него интерфейс строит подпись на своём языке */
export type CallMeta =
  | { count: number; total: number }
  | { total: number; lines: number; demoRules?: true; display?: { currency: Currency; total: number } }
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
function foldedSearch(needle: string, names: (product: (typeof products)[number]) => string[], filtered: typeof products) {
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
    if (found.length === 0) found = foldedSearch(needle, names, filtered);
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
      lines: lines.map(({ categoryId: _categoryId, ...line }) => line),
      ...priced,
      currency: "KZT",
      ...(display ? { display } : {}),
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
  return fail("такой функции нет");
}
