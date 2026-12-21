/**
 * Скидки, бонусы и доставка для calculate_total.
 *
 * Правил пока нет: пользователь продумает их и впишет в `pricingRules` ниже.
 * Правила берутся ТОЛЬКО отсюда. Аргументы модели на них не влияют:
 * модель не может «назначить» скидку.
 *
 * Форма будущих правил (пример, не действующие условия):
 * - порог бесплатной доставки индивидуален для товара: от N штук или от суммы:
 *     delivery: { fee: 2000, byProduct: { "syringe-5ml": { minQuantity: 10 } }, default: { minSum: 50000 } }
 * - скидки и акции поставщиков на категорию:
 *     discounts: [{ id: "cons-5", title: "Акция поставщика", target: { categoryId: "consumables" },
 *                   condition: { minSum: 20000 }, percent: 5 }]
 * - бонусы (подарок, баллы): не меняют сумму, попадают в список с amount = 0:
 *     bonuses: [{ id: "gift", title: "Подарок к заказу", target: {}, condition: { minSum: 100000 } }]
 */

import type { CategoryId } from "../src/data/products";

/** Строка расчёта: то, что уже посчитал код по каталогу. */
export interface PriceLine {
  product_id: string;
  categoryId: CategoryId;
  price: number;
  quantity: number;
  sum: number;
}

/** Порог срабатывания: достаточно выполнить любое из заданных условий. Пустое условие: всегда. */
export interface RuleCondition {
  minQuantity?: number;
  minSum?: number;
}

/** К каким строкам относится правило. Пустая цель: ко всем строкам. */
export interface RuleTarget {
  productId?: string;
  categoryId?: CategoryId;
}

export interface DiscountRule {
  id: string;
  title: string;
  target: RuleTarget;
  condition?: RuleCondition;
  /** Процент от суммы подходящих строк, 1–100 */
  percent: number;
}

export interface BonusRule {
  id: string;
  title: string;
  target: RuleTarget;
  condition?: RuleCondition;
}

export interface DeliveryRule {
  /** Стоимость доставки в тенге, если ни один порог не достигнут */
  fee: number;
  /** Порог бесплатной доставки для конкретного товара */
  byProduct?: Record<string, RuleCondition>;
  /** Порог для всего расчёта */
  default?: RuleCondition;
}

export interface PricingRules {
  discounts: DiscountRule[];
  bonuses: BonusRule[];
  delivery: DeliveryRule | null;
}

export interface Adjustment {
  type: "discount" | "bonus" | "delivery";
  ruleId: string;
  title: string;
  /** Тенге, целое: скидка отрицательная, доставка положительная, бонус 0 */
  amount: number;
}

export const pricingRules: PricingRules = {
  discounts: [],
  bonuses: [],
  delivery: null,
};

function meets(lines: PriceLine[], condition: RuleCondition | undefined): boolean {
  if (!condition) return true;
  const { minQuantity, minSum } = condition;
  if (minQuantity === undefined && minSum === undefined) return true;
  const quantity = lines.reduce((acc, line) => acc + line.quantity, 0);
  const sum = lines.reduce((acc, line) => acc + line.sum, 0);
  return (
    (minQuantity !== undefined && quantity >= minQuantity) ||
    (minSum !== undefined && sum >= minSum)
  );
}

function matching(lines: PriceLine[], target: RuleTarget): PriceLine[] {
  return lines.filter(
    (line) =>
      (target.productId === undefined || line.product_id === target.productId) &&
      (target.categoryId === undefined || line.categoryId === target.categoryId),
  );
}

/** Чистая функция: по строкам расчёта и правилам возвращает поправки к сумме. */
export function applyPricingRules(lines: PriceLine[], rules: PricingRules): Adjustment[] {
  const adjustments: Adjustment[] = [];

  for (const rule of rules.discounts) {
    const matched = matching(lines, rule.target);
    if (matched.length === 0 || !meets(matched, rule.condition)) continue;
    const base = matched.reduce((acc, line) => acc + line.sum, 0);
    const amount = -Math.round((base * rule.percent) / 100);
    adjustments.push({ type: "discount", ruleId: rule.id, title: rule.title, amount });
  }

  for (const rule of rules.bonuses) {
    const matched = matching(lines, rule.target);
    if (matched.length === 0 || !meets(matched, rule.condition)) continue;
    adjustments.push({ type: "bonus", ruleId: rule.id, title: rule.title, amount: 0 });
  }

  const delivery = rules.delivery;
  if (delivery && lines.length > 0) {
    // Достигнутый порог любого товара или всего расчёта делает доставку бесплатной
    const free =
      (delivery.default !== undefined && meets(lines, delivery.default)) ||
      Object.entries(delivery.byProduct ?? {}).some(([productId, condition]) => {
        const matched = matching(lines, { productId });
        return matched.length > 0 && meets(matched, condition);
      });
    if (!free) {
      adjustments.push({ type: "delivery", ruleId: "delivery", title: "Доставка", amount: delivery.fee });
    }
  }

  return adjustments;
}
