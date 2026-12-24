/**
 * Проверка данных вариантов (проход V1, 0.26). Только типы и чистый код без импортов времени выполнения:
 * файл читает и Node (scripts/check-i18n.mjs), и проверки в consultant_tests.
 * Возвращает список нарушений; пустой список = данные верны.
 */
import type { Product } from "./products";

const LANGS = ["ru", "kk", "en"] as const;
const RULE_FIELDS = ["unit", "priceBasis", "minQty", "step", "inPack", "inBox", "container"];
const FULL_RULE_FIELDS = ["unit", "priceBasis", "minQty", "step"];
const VARIANT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function validateVariants(
  products: readonly Pick<Product, "id" | "price" | "variants">[],
  /** Есть ли у товара правило отпуска в таблице ORDER_RULES */
  hasProductRule: (productId: string) => boolean = () => true,
): string[] {
  const errors: string[] = [];
  for (const product of products) {
    const variants = product.variants;
    if (variants === undefined) continue;
    const where = `товар ${product.id}`;
    if (!Array.isArray(variants) || variants.length === 0) {
      errors.push(`${where}: variants должен быть непустым массивом (без вариантов поле не задаётся)`);
      continue;
    }
    const seen = new Set<string>();
    for (const [index, variant] of variants.entries()) {
      const at = `${where}, вариант #${index + 1}`;
      const id = variant?.variantId;
      if (typeof id !== "string" || id === "") errors.push(`${at}: нет variantId`);
      else {
        if (id.includes("::")) errors.push(`${at}: variantId «${id}» содержит «::»`);
        else if (!VARIANT_ID.test(id)) errors.push(`${at}: variantId «${id}» должен быть латиницей в нижнем регистре, цифры и дефис`);
        if (seen.has(id)) errors.push(`${where}: дубль variantId «${id}»`);
        seen.add(id);
      }
      const name = `${where}, вариант ${typeof id === "string" ? id : `#${index + 1}`}`;
      for (const lang of LANGS) {
        const text = (variant?.label as Record<string, unknown> | undefined)?.[lang];
        if (typeof text !== "string" || text.trim() === "") errors.push(`${name}: нет подписи ${lang}`);
      }
      if (typeof variant?.price !== "number" || !Number.isInteger(variant.price) || variant.price <= 0) {
        errors.push(`${name}: цена должна быть целым числом больше 0`);
      }
      if (typeof variant?.sortOrder !== "number" || !Number.isFinite(variant.sortOrder)) {
        errors.push(`${name}: sortOrder должен быть числом`);
      }
      const rules = variant?.rules as Record<string, unknown> | undefined;
      if (rules !== undefined) {
        if (typeof rules !== "object" || rules === null || Array.isArray(rules)) errors.push(`${name}: rules должен быть объектом`);
        else {
          for (const key of Object.keys(rules)) {
            if (!RULE_FIELDS.includes(key)) errors.push(`${name}: в rules неизвестное поле «${key}»`);
          }
          if (id === "default") errors.push(`${name}: у варианта default правила всегда товарные, rules не задаётся`);
          if (!hasProductRule(product.id)) {
            const missing = FULL_RULE_FIELDS.filter((key) => rules[key] === undefined);
            if (missing.length > 0) errors.push(`${name}: у товара нет правила отпуска, rules должно быть полным (нет: ${missing.join(", ")})`);
          }
        }
      }
    }
  }
  return errors;
}
