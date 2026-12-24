/**
 * Варианты товара (проход V1, 0.26): размеры, объёмы, модификации. Один источник для сайта и worker.
 *
 * Что есть: тип данных (`ProductVariant`, `Product.variants` в products.ts), порядок по `sortOrder`, наследование
 * правил отпуска, цена «от», ключ строки `productId::variantId`, подписи правил варианта.
 * Чего нет: корзина, черновик, заявка и бот вариантов не знают (V2 и V3). Пока `VARIANTS_CART_READY = false`,
 * кнопки добавления у вариантов, отличных от `default`, не показываются.
 * Товар без `variants` = один неявный вариант `default` без подписи: для клиента ничего не меняется.
 */
import {
  ORDER_RULES,
  orderRuleLabelFor,
  packLabelFor,
  unitPriceLineFor,
  type OrderRule,
} from "./order-rules";
import { DEFAULT_VARIANT_ID, getVariant, getVariants, mergeVariantRules, type VariantSource } from "./variant-lookup";

export { validateVariants } from "./variants-validate";

/** Корзина умеет вариантов? false до прохода V2: кнопки «добавить» у вариантов, отличных от default, скрыты */
export const VARIANTS_CART_READY = false;

export const LINE_KEY_SEPARATOR = "::";

type Lang = "ru" | "kk" | "en";

export { DEFAULT_VARIANT_ID, getVariant, getVariants, type ResolvedVariant } from "./variant-lookup";

/**
 * Правило отпуска варианта: поля варианта поверх товарных, не заданное берётся у товара.
 * У `default` всегда товарные. Неизвестный вариант или нет данных: undefined (как у товара вне таблицы).
 */
export function getVariantRules(product: VariantSource, variantId: string): OrderRule | undefined {
  return mergeVariantRules(ORDER_RULES[product.id], getVariant(product, variantId));
}

/** Самая низкая цена среди всех вариантов (наличие не моделируется), ₸ в единицах `Product.price` */
export function getFromPrice(product: VariantSource): number {
  return Math.min(...getVariants(product).map((variant) => variant.price));
}

/** Цены вариантов различаются: в каталоге «от X ₸»; иначе точная цена как раньше */
export function hasPriceSpread(product: VariantSource): boolean {
  const prices = getVariants(product).map((variant) => variant.price);
  return Math.min(...prices) !== Math.max(...prices);
}

/** Товар имеет варианты в данных (одного и более, кроме явного единственного `default`) */
export function hasExplicitVariants(product: VariantSource): boolean {
  const list = getVariants(product);
  return !(list.length === 1 && list[0].variantId === DEFAULT_VARIANT_ID);
}

/** Можно ли показать кнопку «в запрос» у товара: товар без вариантов всегда, с вариантами только когда корзина готова (V2) */
export function canAddToCart(product: VariantSource, cartReady: boolean = VARIANTS_CART_READY): boolean {
  return cartReady || !hasExplicitVariants(product);
}

/** Ключ строки корзины, черновика, заявки: `productId::variantId` (V2); для default `productId::default` */
export function lineKey(productId: string, variantId: string = DEFAULT_VARIANT_ID): string {
  if (productId === "" || variantId === "" || productId.includes(LINE_KEY_SEPARATOR) || variantId.includes(LINE_KEY_SEPARATOR)) {
    throw new Error(`lineKey: пустой идентификатор или «${LINE_KEY_SEPARATOR}» внутри (${productId}, ${variantId})`);
  }
  return `${productId}${LINE_KEY_SEPARATOR}${variantId}`;
}

/** Разбор ключа строки. Не ключ (нет разделителя, пустая часть, лишний разделитель): null. Старый ключ `productId` без «::» здесь не разбирается (перенос записей — V2). */
export function parseLineKey(key: unknown): { productId: string; variantId: string } | null {
  if (typeof key !== "string") return null;
  const parts = key.split(LINE_KEY_SEPARATOR);
  if (parts.length !== 2 || parts[0] === "" || parts[1] === "") return null;
  return { productId: parts[0], variantId: parts[1] };
}

/** Данные одной строки таблицы вариантов на странице товара (тексты уже на языке витрины) */
export interface VariantRow {
  variantId: string;
  label: string;
  /** «45 ₸ за шт.» или просто цена, если единицы продажи у товара нет */
  priceLine: string;
  /** Упаковка («В упаковке: …»), если есть данные */
  pack?: string;
  /** Правило отпуска («Отпуск от 10 уп. = 38 000 ₸»), если есть данные */
  rule?: string;
}

/** Строки таблицы вариантов в порядке `sortOrder`; `format` — формат суммы валюты сайта */
export function variantRows(product: VariantSource, lang: Lang, format: (tenge: number) => string): VariantRow[] {
  return getVariants(product).map((variant) => {
    const rule = getVariantRules(product, variant.variantId);
    const unit = rule ? variant.price / rule.priceBasis : undefined;
    const priceLine = unitPriceLineFor(rule, unit, lang, format) ?? format(variant.price);
    const pack = packLabelFor(rule, lang);
    const ruleText = rule ? orderRuleLabelFor(rule, variant.price, lang) : undefined;
    return {
      variantId: variant.variantId,
      label: variant.label?.[lang] ?? "",
      priceLine,
      ...(pack ? { pack } : {}),
      ...(ruleText ? { rule: ruleText } : {}),
    };
  });
}

/** Подписи вариантов на языке ответа (для find_products), без цен; пустой список у товара без вариантов */
export function variantLabels(product: VariantSource, lang: Lang): string[] {
  if (!hasExplicitVariants(product)) return [];
  return getVariants(product).map((variant) => variant.label?.[lang] ?? variant.variantId);
}
