/**
 * Поиск варианта товара без зависимости от order-rules (проход V2а, 0.28): общий низкий слой для variants.ts,
 * order-rules.ts и lines.ts, чтобы между модулями не было циклических импортов.
 * Товар без `variants` = один неявный вариант `default` без подписи; цена и правила у него товарные.
 */
import type { OrderRule } from "./order-rules";
import type { Product, ProductVariant } from "./products";

export const DEFAULT_VARIANT_ID = "default";

export type VariantSource = Pick<Product, "id" | "price" | "variants">;

/** Вариант в виде, удобном витрине: у неявного `default` подписи нет (`label: null`) */
export interface ResolvedVariant {
  variantId: string;
  label: ProductVariant["label"] | null;
  price: number;
  sortOrder: number;
  rules?: ProductVariant["rules"];
  /** true: варианта в данных нет, это единственный неявный `default` товара без `variants` */
  implicit: boolean;
}

/** Варианты товара по `sortOrder`, при равенстве по порядку записи. Без `variants` один неявный `default`. */
export function getVariants(product: VariantSource): ResolvedVariant[] {
  const list = product.variants;
  if (!list || list.length === 0) {
    return [{ variantId: DEFAULT_VARIANT_ID, label: null, price: product.price, sortOrder: 0, implicit: true }];
  }
  return list
    .map((variant, index) => ({ variant, index }))
    .sort((a, b) => a.variant.sortOrder - b.variant.sortOrder || a.index - b.index)
    .map(({ variant }) => ({
      variantId: variant.variantId,
      label: variant.label,
      price: variant.price,
      sortOrder: variant.sortOrder,
      ...(variant.rules ? { rules: variant.rules } : {}),
      implicit: false,
    }));
}

export function getVariant(product: VariantSource, variantId: string): ResolvedVariant | undefined {
  return getVariants(product).find((variant) => variant.variantId === variantId);
}

/**
 * Правило отпуска варианта: поля варианта поверх товарных, не заданное берётся у товара.
 * У `default` всегда товарные. Неизвестный вариант или нет данных: undefined (как у товара вне таблицы).
 * `base` — товарное правило (`ORDER_RULES[product.id]`), его передаёт вызывающий.
 */
export function mergeVariantRules(base: OrderRule | undefined, variant: ResolvedVariant | undefined): OrderRule | undefined {
  if (!variant) return undefined;
  if (variant.variantId === DEFAULT_VARIANT_ID || !variant.rules) return base;
  const merged = { ...base, ...variant.rules } as Partial<OrderRule>;
  if (merged.unit === undefined || merged.priceBasis === undefined || merged.minQty === undefined || merged.step === undefined) {
    return undefined;
  }
  return merged as OrderRule;
}
