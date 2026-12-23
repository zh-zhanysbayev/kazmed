/**
 * Единица заказа и правило «минимальный отпуск» (ДЗ 17, проход 6.5).
 * Данные автора от 2026-12-23. Проверка количества одна и общая: её используют calculate_total,
 * prepare_request (worker/tools.ts) и карточка черновика в окне консультанта.
 * Товар без записи здесь ведёт себя как раньше: целое от 1 до MAX_ORDER_QTY в упаковках каталога,
 * минимум по прежнему правилу R2 (worker/pricing-rules.ts).
 */
import { formatMoney } from "../lib/format";
import { getProduct } from "./products";

/** Как предел формы заявки (MAX_QTY в src/lib/request-rules.ts): больше форма не принимает */
export const MAX_ORDER_QTY = 10_000;

export type OrderUnit = "pcs" | "pack";

export interface OrderRule {
  /** Единица заказа: штуки или упаковки каталога */
  unit: OrderUnit;
  /** Сколько единиц заказа в одной «каталожной» цене: цена шприца в каталоге дана за 100 шт. */
  priceBasis: number;
  /** Минимальный отпуск в единицах заказа */
  minQty: number;
  /** Количество кратно шагу */
  step: number;
}

export const ORDER_RULES: Record<string, OrderRule> = {
  // Коробка 5000 шт; цена каталога за 100 шт. (45 ₸ за штуку)
  "syringe-5ml": { unit: "pcs", priceBasis: 100, minQty: 5000, step: 5000 },
  // ДОПУЩЕНИЕ: коробка тоже 5000 шт, подтвердить у автора
  "syringe-insulin-1ml": { unit: "pcs", priceBasis: 100, minQty: 5000, step: 5000 },
  // ДОПУЩЕНИЕ: упаковка 10 шт, цена 4200 ₸ за упаковку (как в каталоге)
  "scalpel-disposable": { unit: "pack", priceBasis: 1, minQty: 5, step: 1 },
  "kit-car": { unit: "pcs", priceBasis: 1, minQty: 5, step: 1 },
  "kit-ai2": { unit: "pcs", priceBasis: 1, minQty: 50, step: 1 },
  "transfusion-set": { unit: "pcs", priceBasis: 1, minQty: 10, step: 1 },
  // Упаковка 100 шт, минимум 10 уп. (как было)
  "gloves-nitrile": { unit: "pack", priceBasis: 1, minQty: 10, step: 1 },
};

type Lang = "ru" | "kk" | "en";
export type Localized = Record<Lang, string>;

export const UNIT_LABELS: Record<OrderUnit, Localized> = {
  pcs: { ru: "шт.", kk: "дана", en: "pcs" },
  pack: { ru: "уп.", kk: "қаптама", en: "packs" },
};

/** Тексты ошибок количества для показа посетителю. Подстановки: {name} {qty} {min} {step} {max} {unit} */
export const ORDER_MESSAGES: Record<"below_min" | "not_multiple" | "invalid_quantity", Localized> = {
  below_min: {
    ru: "«{name}»: минимальный заказ {min} {unit}, в запросе {qty}.",
    kk: "«{name}»: ең аз тапсырыс {min} {unit}, сұраныста {qty}.",
    en: "“{name}”: the minimum order is {min} {unit}, the request has {qty}.",
  },
  not_multiple: {
    ru: "«{name}»: количество должно быть кратно {step} {unit}, в запросе {qty}.",
    kk: "«{name}»: саны {step} {unit} еселік болуы керек, сұраныста {qty}.",
    en: "“{name}”: the quantity must be a multiple of {step} {unit}, the request has {qty}.",
  },
  invalid_quantity: {
    ru: "«{name}»: количество должно быть целым числом от 1 до {max}.",
    kk: "«{name}»: саны 1-ден {max}-ға дейінгі бүтін сан болуы керек.",
    en: "“{name}”: the quantity must be a whole number from 1 to {max}.",
  },
};

export type QuantityErrorCode = keyof typeof ORDER_MESSAGES;

export interface QuantityError {
  code: QuantityErrorCode;
  min?: number;
  step?: number;
  max?: number;
  unit?: OrderUnit;
  /** Текст для посетителя на ru, kk, en */
  message: Localized;
}

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_match, key: string) => String(values[key] ?? ""));
}

function qtyText(quantity: unknown): string {
  return typeof quantity === "number" && Number.isFinite(quantity) ? String(quantity) : "?";
}

/**
 * Проверка количества одного товара в одном месте. Порядок: invalid_quantity, below_min, not_multiple.
 * Пустой результат: количество допустимо. Не бросает исключений на любых входных значениях.
 */
export function checkOrderQuantity(productId: string, quantity: unknown): QuantityError | null {
  const product = getProduct(productId);
  const rule = ORDER_RULES[productId];
  const build = (code: QuantityErrorCode, extra: Omit<QuantityError, "code" | "message">): QuantityError => {
    const values = { qty: qtyText(quantity), max: MAX_ORDER_QTY, ...extra };
    const message = {} as Localized;
    for (const lang of ["ru", "kk", "en"] as const) {
      message[lang] = fill(ORDER_MESSAGES[code][lang], {
        ...values,
        name: product?.name[lang] ?? productId,
        unit: extra.unit ? UNIT_LABELS[extra.unit][lang] : "",
      });
    }
    return { code, ...extra, message };
  };

  if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_ORDER_QTY) {
    return build("invalid_quantity", { max: MAX_ORDER_QTY, ...(rule ? { unit: rule.unit } : {}) });
  }
  if (!rule) return null;
  if (quantity < rule.minQty) return build("below_min", { min: rule.minQty, unit: rule.unit });
  if (quantity % rule.step !== 0) return build("not_multiple", { step: rule.step, unit: rule.unit });
  return null;
}

/** Цена за единицу заказа в тенге: у шприцов каталожная цена за 100 шт., здесь за штуку */
export function unitPrice(productId: string): number | undefined {
  const product = getProduct(productId);
  if (!product) return undefined;
  const basis = ORDER_RULES[productId]?.priceBasis ?? 1;
  return product.price / basis;
}

/** Сумма строки в тенге, целое */
export function lineSum(productId: string, quantity: number): number {
  const product = getProduct(productId);
  if (!product) return 0;
  const basis = ORDER_RULES[productId]?.priceBasis ?? 1;
  return Math.round((product.price * quantity) / basis);
}

/**
 * Количество для формы заявки: форма и база хранят количество в упаковках каталога
 * (цена записи — цена каталога), поэтому штуки шприцов переводятся в упаковки по 100 шт.
 */
export function formQuantity(productId: string, quantity: number): number {
  const basis = ORDER_RULES[productId]?.priceBasis ?? 1;
  return Math.max(1, Math.round(quantity / basis));
}

/** Минимальное допустимое количество товара: по таблице, иначе 1 */
export function minimumQuantity(productId: string): number {
  return ORDER_RULES[productId]?.minQty ?? 1;
}

/** Правило отпуска в данных ответа поиска (find_products) для консультанта: числа считает код */
export interface OrderRuleData {
  unit: OrderUnit;
  min: number;
  step: number;
  /** Размер коробки, шт.: только там, где отпуск кратен коробке (шприцы) */
  pack_size?: number;
  /** Цена за единицу заказа в тенге (у шприцов за штуку) */
  unit_price: number;
  /** Сумма минимального заказа в тенге */
  min_order_total: number;
}

/** Правило товара из таблицы; для остальных товаров undefined */
export function orderRuleData(productId: string): OrderRuleData | undefined {
  const rule = ORDER_RULES[productId];
  const price = unitPrice(productId);
  if (!rule || price === undefined) return undefined;
  return {
    unit: rule.unit,
    min: rule.minQty,
    step: rule.step,
    ...(rule.step > 1 ? { pack_size: rule.step } : {}),
    unit_price: price,
    min_order_total: lineSum(productId, rule.minQty),
  };
}

/** Шаблоны подписи правила отпуска; подстановки {price} {min} {pack} {total}. Проверяются в check:i18n */
export const ORDER_LABELS: Record<"box" | "pcs" | "pack", Localized> = {
  box: {
    ru: "{price} за штуку, отпуск коробкой ({pack} шт.) = {total}",
    kk: "Бір дана — {price}, қорапшамен ({pack} дана) босатылады = {total}",
    en: "{price} per piece, sold by the box ({pack} pcs) = {total}",
  },
  pcs: {
    ru: "{price} за штуку, отпуск от {min} шт. = {total}",
    kk: "Бір дана — {price}, {min} данадан босатылады = {total}",
    en: "{price} per piece, sold from {min} pcs = {total}",
  },
  pack: {
    ru: "{price} за упаковку, отпуск от {min} уп. = {total}",
    kk: "Бір қаптама — {price}, {min} қаптамадан босатылады = {total}",
    en: "{price} per pack, sold from {min} packs = {total}",
  },
};

/**
 * Короткая подпись правила отпуска под ценой: строится из таблицы ORDER_RULES, руками в карточках не набирается.
 * Для товара вне таблицы подписи нет (undefined).
 */
export function orderRuleLabel(productId: string, lang: Lang): string | undefined {
  const rule = ORDER_RULES[productId];
  const data = orderRuleData(productId);
  if (!rule || !data) return undefined;
  const key = rule.step > 1 ? "box" : rule.unit === "pcs" ? "pcs" : "pack";
  return fill(ORDER_LABELS[key][lang], {
    price: formatMoney(data.unit_price, "KZT", lang),
    min: data.min,
    pack: data.pack_size ?? data.step,
    total: formatMoney(data.min_order_total, "KZT", lang),
  });
}

/**
 * Данные карточки черновика заявки в окне консультанта. Их готовит код (prepare_request), модель не пишет;
 * названия товаров интерфейс берёт из каталога на языке сайта.
 */
export interface DraftCardData {
  status: "draft_needs_human_confirmation";
  items: { id: string; quantity: number; unit: OrderUnit; price: number; sum: number }[];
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
  quantity: number;
  status: RecalcStatus;
  min?: number;
  step?: number;
  unit?: OrderUnit;
  /** Текст причины для посетителя на ru, kk, en (у строк со статусом не «ok») */
  message?: Localized;
}
