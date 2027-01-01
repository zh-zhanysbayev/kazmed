/**
 * Единица продажи, упаковка и правило «минимальный отпуск» (ДЗ 17, проходы 6.5 и 6.5г).
 * Данные автора от 2026-12-23. Проверка количества одна и общая: её используют calculate_total,
 * prepare_request (worker/tools.ts) и карточка черновика в окне консультанта. Подписи витрины и данные
 * поиска для консультанта (find_products) строятся из этой же таблицы: один источник.
 *
 * Три уровня отпуска (решение автора 23.12):
 *  - расходники: целыми коробками (step > 1, `inBox`) или минимумом в упаковках (gloves, scalpel);
 *  - наборы и концентрат: по одному (min 1, step 1), число в коробке только справка;
 *  - оборудование и всё без данных: поштучно, записи в таблице нет, ведёт себя как раньше
 *    (целое от 1 до MAX_ORDER_QTY в упаковках каталога, минимум по прежнему правилу R2 в worker/pricing-rules.ts).
 *
 * Название товара «чистое» (вид и объём), число штук в упаковке и в коробке показывается отдельной строкой,
 * цена показывается за единицу продажи. Поле `price` каталога (корзина, заявка, база) не меняется:
 * «цена за единицу» — поле показа, его считает код (`unitPrice`).
 */
import { formatMoney } from "../lib/format";
import { DEFAULT_VARIANT_ID, getVariant, mergeVariantRules } from "./variant-lookup";
import type { Product } from "./products";
import { getProduct } from "./access";
import { NEW_DISPLAY_ONLY, NEW_ORDER_RULES } from "./order-rules-new";

/** Как предел формы заявки (MAX_QTY в src/lib/request-rules.ts): больше форма не принимает */
export const MAX_ORDER_QTY = 10_000;

type Lang = "ru" | "kk" | "en";
export type Localized = Record<Lang, string>;
const LANGS = ["ru", "kk", "en"] as const;

/** Единица продажи для товаров с правилом отпуска: штука, упаковка, флакон (фл.), бутыль (бут.) */
export type OrderUnit = "pcs" | "pack" | "bottle" | "jug" | "roll" | "set" | "canister" | "pair" | "tube";
/** Единица продажи для показа: к единицам отпуска добавлены пара и банка (товары без правила отпуска) */
export type SaleUnit = OrderUnit | "pair" | "jar" | "kit";
/** Единица в строках «В упаковке» и «В коробке»: ещё и таблетка */
export type ContentUnit = SaleUnit | "tab" | "sheet";

/** Число и единица: «100 шт.», «10 уп.» */
export interface Amount {
  qty: number;
  unit: ContentUnit;
}

/** Данные упаковки для показа (не влияют на расчёт) */
export interface Packaging {
  /** Сколько в одной упаковке */
  inPack?: Amount;
  /** Сколько в коробке (у наборов только справка) */
  inBox?: Amount;
  /** Тара единицы продажи: «100 мл» у флакона, «5 л» у бутыли, «60 таб.» у банки */
  container?: Localized;
}

export interface OrderRule extends Packaging {
  /** Единица продажи (в ней заданы min, step и количество в запросе): штука, упаковка, флакон, бутыль */
  unit: OrderUnit;
  /** Сколько единиц продажи в одной «каталожной» цене: цена шприца в каталоге дана за 100 шт. */
  priceBasis: number;
  /** Минимальный отпуск в единицах продажи */
  minQty: number;
  /** Количество кратно шагу; шаг больше 1 — отпуск целыми коробками */
  step: number;
}

const ml = (n: number): Localized => ({ ru: `${n} мл`, kk: `${n} мл`, en: `${n} ml` });
const pcs = (qty: number): Amount => ({ qty, unit: "pcs" });

const BASE_ORDER_RULES: Record<string, OrderRule> = {
  // Перчатки: цена за упаковку 100 шт., отпуск от 10 уп.
  "gloves-nitrile": { unit: "pack", priceBasis: 1, minQty: 10, step: 1, inPack: pcs(100) },
  // Маски и салфетки: цена за упаковку, отпуск целой коробкой 10 уп. (допущение А1: подтверждено автором)
  "mask-3layer": { unit: "pack", priceBasis: 1, minQty: 10, step: 10, inPack: pcs(50), inBox: { qty: 10, unit: "pack" } },
  "wipes-alcohol": { unit: "pack", priceBasis: 1, minQty: 10, step: 10, inPack: pcs(100), inBox: { qty: 10, unit: "pack" } },
  // Бинты: цена за штуку, отпуск целой коробкой 10 уп. (допущение А2: подтверждено автором)
  "bandage-sterile": { unit: "pcs", priceBasis: 1, minQty: 1000, step: 1000, inPack: pcs(100), inBox: { qty: 10, unit: "pack" } },
  "bandage-elastic": { unit: "pcs", priceBasis: 1, minQty: 200, step: 200, inPack: pcs(20), inBox: { qty: 10, unit: "pack" } },
  // Перекись 3 %: флакон 100 мл, отпуск коробкой 100 фл. (допущение А3)
  "peroxide-3": { unit: "bottle", priceBasis: 1, minQty: 100, step: 100, container: ml(100), inBox: { qty: 100, unit: "bottle" } },
  // Концентрат: бутыль 5 л, по одной
  "peroxide-concentrate": {
    unit: "jug",
    priceBasis: 1,
    minQty: 1,
    step: 1,
    container: { ru: "5 л", kk: "5 л", en: "5 l" },
  },
  // Таблетки для очистки воды (water-tablets-aquamed-pure): упаковка 10 таб., отпуск коробкой 100 уп. (допущения А1 и А3)
  "water-tablets-aquamed-pure": {
    unit: "pack",
    priceBasis: 1,
    minQty: 100,
    step: 100,
    inPack: { qty: 10, unit: "tab" },
    inBox: { qty: 100, unit: "pack" },
  },
  // Наборы: по одному, число в коробке только справка
  "medication-kit": { unit: "pcs", priceBasis: 1, minQty: 1, step: 1, inBox: pcs(12) },
  "transfusion-set": { unit: "pcs", priceBasis: 1, minQty: 1, step: 1, inBox: pcs(8) },
  // Скальпели: цена за упаковку 10 шт., отпуск от 5 уп.
  "scalpel-disposable": { unit: "pack", priceBasis: 1, minQty: 5, step: 1, inPack: pcs(10) },
  "kit-car": { unit: "pcs", priceBasis: 1, minQty: 5, step: 1 },
  "kit-ai2": { unit: "pcs", priceBasis: 1, minQty: 50, step: 1 },
};

/**
 * Товары, у которых известна единица и упаковка, но правила отпуска нет: показ единицы и коробки,
 * расчёт и проверка количества их не касаются (костыли продаются парой, физраствор и витамины демонстрационные).
 */
const BASE_DISPLAY_ONLY: Record<string, Packaging & { unit: SaleUnit }> = {
  crutches: { unit: "pair" },
  "saline-bottle": { unit: "bottle", container: ml(250), inBox: { qty: 10, unit: "bottle" } },
  "vitamins-aquamed-vita": {
    unit: "jar",
    container: { ru: "60 таб.", kk: "60 таблетка", en: "60 tablets" },
    inBox: { qty: 25, unit: "jar" },
  },
};

export const ORDER_RULES: Record<string, OrderRule> = { ...BASE_ORDER_RULES, ...NEW_ORDER_RULES };
export const DISPLAY_ONLY: Record<string, Packaging & { unit: SaleUnit }> = { ...BASE_DISPLAY_ONLY, ...NEW_DISPLAY_ONLY };

/** Строка без варианта и строка `default` — одно и то же: товарные цена и правила, как до V2а */
function isDefaultVariant(variantId: string | undefined): boolean {
  return variantId === undefined || variantId === DEFAULT_VARIANT_ID;
}

/**
 * Цена каталога и правило отпуска строки: товара (для `default` и без `variantId`, значения и объекты те же, что раньше)
 * или его варианта (V2а). Неизвестный товар или вариант: undefined.
 */
function lineData(productId: string, variantId?: string): { product: Product; rule: OrderRule | undefined; price: number } | undefined {
  const product = getProduct(productId);
  if (!product) return undefined;
  if (isDefaultVariant(variantId)) {
    const explicit = product.variants?.length ? getVariant(product, DEFAULT_VARIANT_ID) : undefined;
    return { product, rule: ORDER_RULES[productId], price: explicit?.price ?? product.price };
  }
  const variant = getVariant(product, variantId as string);
  if (!variant) return undefined;
  return { product, rule: mergeVariantRules(ORDER_RULES[productId], variant), price: variant.price };
}

/** Цена каталога строки, ₸ (за единицу каталога): товарная для `default`, цена варианта для остальных. Неизвестная строка: undefined */
export function catalogPrice(productId: string, variantId?: string): number | undefined {
  return lineData(productId, variantId)?.price;
}

/** Название строки для сообщений: у варианта, отличного от `default`, подпись в скобках после названия */
export function lineName(productId: string, lang: Lang, variantId?: string): string {
  const product = getProduct(productId);
  const base = product?.name[lang] ?? productId;
  if (isDefaultVariant(variantId) || !product) return base;
  const label = getVariant(product, variantId as string)?.label?.[lang];
  return label ? `${base} (${label})` : base;
}

/** Единица и упаковка товара для показа: из правил отпуска или из списка только для показа */
function packagingOf(productId: string, variantId?: string): (Packaging & { unit: SaleUnit }) | undefined {
  if (isDefaultVariant(variantId)) return ORDER_RULES[productId] ?? DISPLAY_ONLY[productId];
  return lineData(productId, variantId)?.rule;
}

/** Число после числа: «5000 шт.», «10 уп.» */
export const UNIT_LABELS: Record<SaleUnit, Localized> = {
  pcs: { ru: "шт.", kk: "дана", en: "pcs" },
  pack: { ru: "уп.", kk: "қаптама", en: "packs" },
  bottle: { ru: "фл.", kk: "құты", en: "bottles" },
  jug: { ru: "бут.", kk: "бөтелке", en: "jugs" },
  pair: { ru: "пар", kk: "жұп", en: "pairs" },
  jar: { ru: "банок", kk: "банка", en: "jars" },
  roll: { ru: "рул.", kk: "орам", en: "rolls" },
  set: { ru: "набор", kk: "жиынтық", en: "sets" },
  canister: { ru: "канистр", kk: "канистра", en: "canisters" },
  tube: { ru: "туб", kk: "түтік", en: "tubes" },
  kit: { ru: "компл.", kk: "жинақ", en: "kits" },
};

const CONTENT_LABELS: Record<ContentUnit, Localized> = {
  ...UNIT_LABELS,
  tab: { ru: "таб.", kk: "таблетка", en: "tablets" },
  sheet: { ru: "лист.", kk: "парақ", en: "sheets" },
};

/** Единица в цене «за …»: единственное число, у русского в винительном падеже */
const PER_UNIT: Record<SaleUnit, Localized> = {
  pcs: { ru: "шт.", kk: "дана", en: "pc" },
  pack: { ru: "уп.", kk: "қаптама", en: "pack" },
  bottle: { ru: "фл.", kk: "құты", en: "bottle" },
  jug: { ru: "бут.", kk: "бөтелке", en: "jug" },
  pair: { ru: "пару", kk: "жұп", en: "pair" },
  jar: { ru: "банку", kk: "банка", en: "jar" },
  roll: { ru: "рул.", kk: "орам", en: "roll" },
  set: { ru: "набор", kk: "жиынтық", en: "set" },
  canister: { ru: "канистру", kk: "канистра", en: "canister" },
  tube: { ru: "тубу", kk: "түтік", en: "tube" },
  kit: { ru: "компл.", kk: "жинақ", en: "kit" },
};

/** Казахское «от N единиц» (исходный падеж): окончание зависит от слова */
const FROM_KK: Record<OrderUnit, string> = { pcs: "данадан", pack: "қаптамадан", bottle: "құтыдан", jug: "бөтелкеден", roll: "орамнан", set: "жиынтықтан", canister: "канистрадан", tube: "түтіктен", pair: "жұптан" };

/** Тексты ошибок количества для показа посетителю. Подстановки: {name} {qty} {min} {step} {max} {unit} {box} {near} {stepnote} */
export const ORDER_MESSAGES = {
  below_min: {
    ru: "«{name}»: минимальный заказ {min} {unit}, в запросе {qty}.",
    kk: "«{name}»: ең аз тапсырыс {min} {unit}, сұраныста {qty}.",
    en: "“{name}”: the minimum order is {min} {unit}, the request has {qty}.",
  },
  below_min_box: {
    ru: "«{name}»: отпуск только целыми коробками, в коробке {step} {unit}; минимум {min} {unit} (1 {box}), в запросе {qty} {unit}.",
    kk: "«{name}»: тек толық қорапшамен босатылады, қорапшада {step} {unit}; ең аз саны {min} {unit} (1 {box}), сұраныста {qty} {unit}.",
    en: "“{name}”: sold only by the whole box, {step} {unit} per box; the minimum is {min} {unit} (1 {box}), the request has {qty} {unit}.",
  },
  not_multiple: {
    ru: "«{name}»: количество должно быть кратно {step} {unit}, в запросе {qty}.",
    kk: "«{name}»: саны {step} {unit} еселік болуы керек, сұраныста {qty}.",
    en: "“{name}”: the quantity must be a multiple of {step} {unit}, the request has {qty}.",
  },
  not_multiple_box: {
    ru: "«{name}»: отпуск только целыми коробками, в коробке {step} {unit}; в запросе {qty} {unit}, это не целое число коробок. Ближайшие допустимые: {near}.",
    kk: "«{name}»: тек толық қорапшамен босатылады, қорапшада {step} {unit}; сұраныстағы {qty} {unit} қорапшаның бүтін санына тең емес. Жақын мүмкін мәндер: {near}.",
    en: "“{name}”: sold only by the whole box, {step} {unit} per box; {qty} {unit} is not a whole number of boxes. Nearest allowed: {near}.",
  },
  invalid_quantity: {
    ru: "«{name}»: количество должно быть целым числом от 1 до {max}.",
    kk: "«{name}»: саны 1-ден {max}-ға дейінгі бүтін сан болуы керек.",
    en: "“{name}”: the quantity must be a whole number from 1 to {max}.",
  },
  invalid_quantity_rule: {
    ru: "«{name}»: количество в {unit} должно быть целым числом от {min} до {max}{stepnote}.",
    kk: "«{name}»: саны ({unit}) {min}–{max} аралығындағы бүтін сан болуы керек{stepnote}.",
    en: "“{name}”: the quantity in {unit} must be a whole number from {min} to {max}{stepnote}.",
  },
} satisfies Record<string, Localized>;

export type QuantityErrorCode = "below_min" | "not_multiple" | "invalid_quantity";

export interface QuantityError {
  code: QuantityErrorCode;
  min?: number;
  step?: number;
  max?: number;
  unit?: OrderUnit;
  /** Размер коробки в единицах продажи: только у товаров, которые отпускаются целыми коробками */
  box?: number;
  /** Текст для посетителя на ru, kk, en */
  message: Localized;
}

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_match, key: string) => String(values[key] ?? ""));
}

function qtyText(quantity: unknown): string {
  return typeof quantity === "number" && Number.isFinite(quantity) ? String(quantity) : "?";
}

const BOX_WORD: Localized = { ru: "кор.", kk: "қорапша", en: "box" };
const NEAR_JOIN: Localized = { ru: " или ", kk: " немесе ", en: " or " };
const STEP_NOTE: Record<Lang, (step: number) => string> = {
  ru: (step) => `, кратно ${step}`,
  kk: (step) => `, ${step} еселік`,
  en: (step) => `, in multiples of ${step}`,
};

function boxesText(count: number, lang: Lang): string {
  return lang === "en" ? `${count} ${count === 1 ? "box" : "boxes"}` : `${count} ${BOX_WORD[lang]}`;
}

/**
 * Проверка количества одного товара в одном месте. Порядок: invalid_quantity, below_min, not_multiple.
 * Пустой результат: количество допустимо. Не бросает исключений на любых входных значениях.
 * Сообщения называют минимум, шаг, размер коробки (в единицах продажи и в коробках) и единицу.
 */
export function checkOrderQuantity(productId: string, quantity: unknown, variantId?: string): QuantityError | null {
  const product = getProduct(productId);
  const rule = isDefaultVariant(variantId) ? ORDER_RULES[productId] : lineData(productId, variantId)?.rule;
  const boxed = rule !== undefined && rule.step > 1;
  const build = (
    code: QuantityErrorCode,
    key: keyof typeof ORDER_MESSAGES,
    extra: Omit<QuantityError, "code" | "message" | "box">,
    near: number[] = [],
  ): QuantityError => {
    const message = {} as Localized;
    for (const lang of LANGS) {
      const unit = extra.unit ? UNIT_LABELS[extra.unit][lang] : "";
      message[lang] = fill(ORDER_MESSAGES[key][lang], {
        qty: qtyText(quantity),
        max: MAX_ORDER_QTY,
        min: rule?.minQty ?? 1,
        step: rule?.step ?? 1,
        ...extra,
        name: isDefaultVariant(variantId) ? (product?.name[lang] ?? productId) : lineName(productId, lang, variantId),
        unit,
        box: BOX_WORD[lang],
        near: near.map((n) => `${n} ${unit} (${boxesText(n / (rule?.step ?? 1), lang)})`).join(NEAR_JOIN[lang]),
        stepnote: rule && rule.step > 1 ? STEP_NOTE[lang](rule.step) : "",
      });
    }
    return { code, ...extra, ...(boxed ? { box: rule.step } : {}), message };
  };

  if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_ORDER_QTY) {
    return build(
      "invalid_quantity",
      rule ? "invalid_quantity_rule" : "invalid_quantity",
      { max: MAX_ORDER_QTY, ...(rule ? { unit: rule.unit, min: rule.minQty, ...(rule.step > 1 ? { step: rule.step } : {}) } : {}) },
    );
  }
  if (!rule) return null;
  if (quantity < rule.minQty) {
    return build("below_min", boxed ? "below_min_box" : "below_min", { min: rule.minQty, unit: rule.unit, ...(boxed ? { step: rule.step } : {}) });
  }
  if (quantity % rule.step !== 0) {
    // Ближайшие допустимые: ниже и выше, не больше предела формы
    const lower = Math.floor(quantity / rule.step) * rule.step;
    const near = [lower, lower + rule.step].filter((n) => n >= rule.minQty && n <= MAX_ORDER_QTY);
    return build("not_multiple", boxed ? "not_multiple_box" : "not_multiple", { step: rule.step, unit: rule.unit }, near);
  }
  return null;
}

/** Цена за единицу продажи в тенге: у шприцов каталожная цена за 100 шт., здесь за штуку */
export function unitPrice(productId: string, variantId?: string): number | undefined {
  const data = lineData(productId, variantId);
  if (!data) return undefined;
  const basis = data.rule?.priceBasis ?? 1;
  return data.price / basis;
}

/** Сумма строки в тенге, целое */
export function lineSum(productId: string, quantity: number, variantId?: string): number {
  const data = lineData(productId, variantId);
  if (!data) return 0;
  const basis = data.rule?.priceBasis ?? 1;
  return Math.round((data.price * quantity) / basis);
}

/**
 * Количество для формы заявки: форма и база хранят количество в упаковках каталога
 * (цена записи — цена каталога), поэтому штуки шприцов переводятся в упаковки по 100 шт.
 */
export function formQuantity(productId: string, quantity: number, variantId?: string): number {
  const basis = (isDefaultVariant(variantId) ? ORDER_RULES[productId] : lineData(productId, variantId)?.rule)?.priceBasis ?? 1;
  return Math.max(1, Math.round(quantity / basis));
}

/**
 * Количество в упаковках для лесенки скидок R1 (демо): у товаров, проданных штуками из упаковки,
 * штуки делятся на число штук в упаковке (бинты 1000 шт. = 10 уп.), иначе на основу цены каталога.
 */
export function ladderQuantity(productId: string, quantity: number, variantId?: string): number {
  const rule = isDefaultVariant(variantId) ? ORDER_RULES[productId] : lineData(productId, variantId)?.rule;
  if (!rule) return quantity;
  const perPack = rule.unit === "pcs" && rule.inPack?.unit === "pcs" ? rule.inPack.qty : rule.priceBasis;
  return quantity / perPack;
}

/** Минимальное допустимое количество товара: по таблице, иначе 1 */
export function minimumQuantity(productId: string, variantId?: string): number {
  return (isDefaultVariant(variantId) ? ORDER_RULES[productId] : lineData(productId, variantId)?.rule)?.minQty ?? 1;
}

/**
 * Приводит набранное в корзине количество к допустимому (0.44): целое, не меньше минимума, кратное шагу, не больше MAX_ORDER_QTY.
 * Ближайшее допустимое (середина округляется вверх). Количество в корзине считается в единицах цены каталога (`priceBasis`):
 * у шприцов это упаковки по 100 шт., минимум 5000 шт. = 50 уп. Нечисло, пусто и ≤ 0: минимум.
 */
export function normalizeCartQuantity(productId: string, quantity: unknown, variantId?: string): number {
  const rule = isDefaultVariant(variantId) ? ORDER_RULES[productId] : lineData(productId, variantId)?.rule;
  const basis = rule?.priceBasis ?? 1;
  const step = rule ? Math.max(1, Math.ceil(rule.step / basis)) : 1;
  const min = rule ? Math.max(1, Math.ceil(rule.minQty / basis)) : 1;
  const n = typeof quantity === "number" && Number.isFinite(quantity) ? Math.round(quantity) : 0;
  const stepped = Math.max(min, Math.round(n / step) * step);
  const cap = Math.max(min, Math.floor(MAX_ORDER_QTY / step) * step);
  return Math.min(stepped, cap);
}

/** Сколько единиц продажи в коробке (для отпуска коробкой), если число выводится из таблицы */
export function unitsInBox(rule: OrderRule): number | undefined {
  const box = rule.inBox;
  if (!box) return undefined;
  if (box.unit === rule.unit) return box.qty;
  if (box.unit === "pack" && rule.inPack?.unit === rule.unit) return box.qty * rule.inPack.qty;
  return undefined;
}

/**
 * Размер коробки в единицах продажи строки (0.48.1): число в коробке из правила (`unitsInBox`); если отдельного размера нет,
 * шаг коробочного отпуска (step > 1), иначе минимум (minQty > 1; так у перчаток: «от 10 уп.»). Иначе коробки нет (undefined).
 */
export function boxSize(rule: OrderRule | undefined): number | undefined {
  if (!rule) return undefined;
  const inBox = unitsInBox(rule);
  if (inBox !== undefined && inBox > 1) return inBox;
  if (rule.step > 1) return rule.step;
  if (rule.minQty > 1) return rule.minQty;
  return undefined;
}

/**
 * Вклад строки в значок корзины в шапке (0.47.1, у всех коробочных с 0.48.1, по слову автора 22:00): у строки, у которой по правилу
 * отпуска (карточки или варианта) есть коробка, считаются коробки (количество ÷ размер коробки, вверх); у остальных строк
 * (в том числе увеличенных шприцов) штуки как есть. Количество в самой строке корзины не меняется.
 */
export function badgeUnits(productId: string, quantity: number, variantId?: string): number {
  let rule: OrderRule | undefined;
  if (isDefaultVariant(variantId)) rule = ORDER_RULES[productId];
  else {
    const product = getProduct(productId);
    const variant = product ? getVariant(product, variantId as string) : undefined;
    rule = mergeVariantRules(ORDER_RULES[productId], variant);
  }
  const perBox = boxSize(rule);
  return perBox !== undefined ? Math.ceil(quantity / perBox) : quantity;
}

/** Цена за единицу продажи для показа, ₸: у товаров с данными, иначе undefined (подписей нет, как раньше) */
export function displayUnitPrice(productId: string, variantId?: string): number | undefined {
  if (!isDefaultVariant(variantId)) return lineData(productId, variantId)?.rule ? unitPrice(productId, variantId) : undefined;
  if (ORDER_RULES[productId]) return unitPrice(productId);
  if (DISPLAY_ONLY[productId]) return getProduct(productId)?.price;
  return undefined;
}

/** Цена за единицу продажи в тексте: «68 ₸ за шт.», «450 ₸ за фл. (100 мл)». Формат суммы задаёт вызывающий (валюта сайта) */
export const PRICE_PER: Localized = {
  ru: "{price} за {unit}{size}",
  kk: "Бір {unit}{size} — {price}",
  en: "{price} per {unit}{size}",
};

export function unitPriceLine(productId: string, lang: Lang, format: (tenge: number) => string, variantId?: string): string | undefined {
  return unitPriceLineFor(packagingOf(productId, variantId), displayUnitPrice(productId, variantId), lang, format);
}

/** То же по готовым данным упаковки и цене за единицу продажи (общий код для товара и его варианта, V1) */
export function unitPriceLineFor(
  packaging: (Packaging & { unit: SaleUnit }) | undefined,
  value: number | undefined,
  lang: Lang,
  format: (tenge: number) => string,
): string | undefined {
  if (!packaging || value === undefined) return undefined;
  return fill(PRICE_PER[lang], {
    price: format(value),
    unit: PER_UNIT[packaging.unit][lang],
    size: packaging.container ? ` (${packaging.container[lang]})` : "",
  });
}

/** Строки «В упаковке» и «В коробке»; подстановка {amount} */
export const PACK_LABELS: Record<"inPack" | "inBox", Localized> = {
  inPack: { ru: "В упаковке: {amount}", kk: "Қаптамада: {amount}", en: "Per pack: {amount}" },
  inBox: { ru: "В коробке: {amount}", kk: "Қорапшада: {amount}", en: "Per box: {amount}" },
};

function amountText(amount: Amount, lang: Lang, inPack?: Amount): string {
  const base = `${amount.qty} ${CONTENT_LABELS[amount.unit][lang]}`;
  // Коробка из упаковок: в скобках общее число штук (10 уп. = 1000 шт.)
  if (amount.unit === "pack" && inPack?.unit === "pcs") return `${base} (${amount.qty * inPack.qty} ${CONTENT_LABELS.pcs[lang]})`;
  return base;
}

/** «В упаковке: 100 шт. · В коробке: 5000 шт.» — только то, что есть; undefined, если данных нет */
export function packLabel(productId: string, lang: Lang, variantId?: string): string | undefined {
  return packLabelFor(packagingOf(productId, variantId), lang);
}

/** То же по готовым данным упаковки (общий код для товара и его варианта, V1) */
export function packLabelFor(packaging: Packaging | undefined, lang: Lang): string | undefined {
  if (!packaging) return undefined;
  const parts: string[] = [];
  if (packaging.inPack) parts.push(fill(PACK_LABELS.inPack[lang], { amount: amountText(packaging.inPack, lang) }));
  if (packaging.inBox) parts.push(fill(PACK_LABELS.inBox[lang], { amount: amountText(packaging.inBox, lang, packaging.inPack) }));
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

/** Правило отпуска в данных ответа поиска (find_products) для консультанта: числа и тексты считает код */
export interface OrderRuleData {
  /** Единица продажи (код); у товаров только для показа поля нет */
  unit?: OrderUnit;
  /** Единица продажи на языке ответа: «шт.», «уп.», «фл.», «бут.» */
  sale_unit: string;
  min?: number;
  step?: number;
  /** Размер коробки в единицах продажи: только там, где отпуск кратен коробке */
  pack_size?: number;
  /** Цена за единицу продажи в тенге (у шприцов за штуку) */
  unit_price: number;
  /** Сумма минимального отпуска в тенге */
  min_order_total?: number;
  /** Цена одной коробки или минимального отпуска в тенге (то же число, что min_order_total) */
  box_total?: number;
  in_pack?: { qty: number; unit: string };
  in_box?: { qty: number; unit: string; sale_units?: number; reference_only?: true };
  /** Тара единицы продажи: «100 мл», «5 л» */
  container?: string;
  /** Готовая фраза для пересказа на языке ответа: цена за единицу и отпуск */
  order_hint?: string;
}

/**
 * Данные товара для консультанта: правило отпуска из таблицы или единица и упаковка «только для показа».
 * Для остальных товаров undefined.
 */
export function orderRuleData(productId: string, lang: Lang, variantId?: string): OrderRuleData | undefined {
  const rule = isDefaultVariant(variantId) ? ORDER_RULES[productId] : lineData(productId, variantId)?.rule;
  const display = isDefaultVariant(variantId) ? DISPLAY_ONLY[productId] : undefined;
  const price = displayUnitPrice(productId, variantId);
  const packaging = packagingOf(productId, variantId);
  if (!packaging || price === undefined) return undefined;
  const amount = (value: Amount) => ({ qty: value.qty, unit: CONTENT_LABELS[value.unit][lang] });
  const common = {
    sale_unit: UNIT_LABELS[packaging.unit][lang],
    ...(packaging.inPack ? { in_pack: amount(packaging.inPack) } : {}),
    ...(packaging.container ? { container: packaging.container[lang] } : {}),
  };
  if (!rule) {
    // Только для показа: правила отпуска нет, суммы и подсказки не добавляются
    return {
      sale_unit: common.sale_unit,
      unit_price: price,
      ...(display?.inBox ? { in_box: amount(display.inBox) } : {}),
      ...(common.container ? { container: common.container } : {}),
    };
  }
  const total = lineSum(productId, rule.minQty, variantId);
  const inBoxUnits = unitsInBox(rule);
  const unitLine = unitPriceLine(productId, lang, (n) => formatMoney(n, "KZT", lang), variantId) ?? "";
  const ruleLine = orderRuleLabel(productId, lang, variantId) ?? "";
  return {
    unit: rule.unit,
    sale_unit: common.sale_unit,
    min: rule.minQty,
    step: rule.step,
    ...(rule.step > 1 ? { pack_size: rule.step } : {}),
    unit_price: price,
    min_order_total: total,
    box_total: total,
    ...(common.in_pack ? { in_pack: common.in_pack } : {}),
    ...(rule.inBox
      ? {
          in_box: {
            ...amount(rule.inBox),
            ...(rule.inBox.unit !== rule.unit && inBoxUnits !== undefined ? { sale_units: inBoxUnits } : {}),
            ...(rule.step === 1 ? { reference_only: true as const } : {}),
          },
        }
      : {}),
    ...(common.container ? { container: common.container } : {}),
    order_hint: `${unitLine}${unitLine.endsWith(".") ? "" : "."} ${ruleLine}.`,
  };
}

/** Шаблоны подписи правила отпуска; подстановки {box} {unit} {from} {min} {total}. Проверяются в check:i18n */
export const ORDER_LABELS: Record<"box" | "from" | "single", Localized> = {
  box: {
    ru: "Отпуск коробкой ({box} {unit}) = {total}",
    kk: "Қорапшамен ({box} {unit}) босатылады = {total}",
    en: "Sold by the box ({box} {unit}) = {total}",
  },
  from: {
    ru: "Отпуск от {from} = {total}",
    kk: "{from} босатылады = {total}",
    en: "Sold from {from} = {total}",
  },
  single: {
    ru: "Отпуск по одному: {min} {unit} = {total}",
    kk: "Бір-бірден босатылады: {min} {unit} = {total}",
    en: "Sold one at a time: {min} {unit} = {total}",
  },
};

/**
 * Подпись правила отпуска под ценой: строится из таблицы ORDER_RULES, руками в карточках не набирается.
 * Содержит сумму минимального отпуска. Для товара вне таблицы подписи нет (undefined).
 */
export function orderRuleLabel(productId: string, lang: Lang, variantId?: string): string | undefined {
  const data = lineData(productId, variantId);
  const rule = isDefaultVariant(variantId) ? ORDER_RULES[productId] : data?.rule;
  if (!rule || data === undefined) return undefined;
  return orderRuleLabelFor(rule, data.price, lang);
}

/** То же по готовому правилу и каталожной цене (общий код для товара и его варианта, V1); сумма = lineSum */
export function orderRuleLabelFor(rule: OrderRule, catalogPrice: number, lang: Lang): string {
  const unit = UNIT_LABELS[rule.unit][lang];
  const total = formatMoney(Math.round((catalogPrice * rule.minQty) / rule.priceBasis), "KZT", lang);
  if (rule.step > 1) return fill(ORDER_LABELS.box[lang], { box: rule.step, unit, total });
  if (rule.minQty === 1) return fill(ORDER_LABELS.single[lang], { min: rule.minQty, unit, total });
  const from = lang === "kk" ? `${rule.minQty} ${FROM_KK[rule.unit]}` : `${rule.minQty} ${unit}`;
  return fill(ORDER_LABELS.from[lang], { from, total });
}

/**
 * Единица в вопросе «Посчитать» (карточка консультанта): у товаров таблицы своя единица продажи (уп., фл., бут.),
 * у остальных прежняя «шт» (как до 6.5г).
 */
export function questionUnit(productId: string, lang: Lang, variantId?: string): string {
  const rule = isDefaultVariant(variantId) ? ORDER_RULES[productId] : lineData(productId, variantId)?.rule;
  if (rule) return UNIT_LABELS[rule.unit][lang];
  return { ru: "шт", kk: "дана", en: "pcs" }[lang];
}

/** Подпись в корзине: цена и количество в корзине — за каталожную упаковку (у шприцов 100 шт.); у остальных undefined */
export const CART_NOTES: Localized = {
  ru: "Цена и количество в корзине — за упаковку {n} шт.",
  kk: "Себеттегі баға мен саны — {n} данадан тұратын қаптамаға",
  en: "Cart price and quantity are per pack of {n} pcs",
};

export function cartUnitNote(productId: string, lang: Lang, variantId?: string): string | undefined {
  const rule = isDefaultVariant(variantId) ? ORDER_RULES[productId] : lineData(productId, variantId)?.rule;
  if (!rule || rule.priceBasis <= 1) return undefined;
  return fill(CART_NOTES[lang], { n: rule.priceBasis });
}

/**
 * Данные карточки черновика заявки в окне консультанта. Их готовит код (prepare_request), модель не пишет;
 * названия товаров интерфейс берёт из каталога на языке сайта.
 */
export interface DraftCardData {
  status: "draft_needs_human_confirmation";
  /** `variantId` есть только у строки с вариантом, отличным от `default` (V2а) */
  items: { id: string; variantId?: string; quantity: number; unit: OrderUnit; price: number; sum: number }[];
  /** Итог после скидок, ₸ */
  total: number;
  /** Зона порога: названная покупателем или город по умолчанию */
  zone: "city" | "region" | "cis_world";
  zoneAssumed: boolean;
  /** Порог бесплатной доставки зоны, ₸; null, если доставка бесплатна по товару (КТ, МРТ) */
  threshold: number | null;
  /** Сколько не хватает до порога, ₸ (0: порог достигнут) */
  shortfall: number;
  suggestions: { id: string; quantity: number; unit: OrderUnit; sum: number }[];
  /** У какой-то позиции минимальный отпуск не задан */
  minUnset: boolean;
  demoRules: boolean;
}

/** Статус строки черновика после пересчёта: «ok» или причина, по которой строка больше не проходит */
export type RecalcStatus = "ok" | "below_min" | "not_multiple" | "invalid_quantity" | "product_not_found";

export interface RecalcLine {
  id: string;
  /** Есть, если клиент прислал `variantId` или вариант не `default` (V2а); старое тело без него даёт прежний ответ */
  variantId?: string;
  quantity: number;
  status: RecalcStatus;
  min?: number;
  step?: number;
  unit?: OrderUnit;
  /** Текст причины для посетителя на ru, kk, en (у строк со статусом не «ok») */
  message?: Localized;
}
