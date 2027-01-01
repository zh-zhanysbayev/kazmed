/**
 * Скидки, бонусы и доставка для calculate_total.
 *
 * Правила берутся ТОЛЬКО отсюда. Аргументы модели на них не влияют: модель передаёт лишь
 * товары, количества (в упаковках), зону и способ доставки и не может «назначить» скидку.
 * Пустая ячейка означает «не задано»: ничего не придумывается, условия уточняет персонал.
 * Значения с пометкой «демо» заменяются настоящими без переписывания логики.
 */

import type { CategoryId } from "../src/data/products";
import { getProduct } from "../src/data/access";
import { ORDER_RULES, UNIT_LABELS, type OrderRule, type OrderUnit } from "../src/data/order-rules";
import { DEFAULT_VARIANT_ID } from "../src/data/variant-lookup";
import { getVariantRules } from "../src/data/variants";

/** ДЕМО, связать с календарём акций (D3): подарок за набор из разных товаров (R4). */
export const DEMO_SET_GIFT = {
  minDistinctProducts: 3,
  text: "небольшой подарок от продавца",
};

export const DELIVERY_ZONES = ["city", "region", "cis_world"] as const;
export type DeliveryZone = (typeof DELIVERY_ZONES)[number];

export const DELIVERY_MODES = ["auto", "rail", "air"] as const;
export type DeliveryMode = (typeof DELIVERY_MODES)[number];

/** Покрытие в сутки, км. К calculate_total не подключено: ждёт точки отправки и таблицы городов. */
export const DELIVERY_KM_PER_DAY: Record<DeliveryMode, number> = { auto: 500, rail: 800, air: 5000 };

/** Срок по расстоянию: округление вверх, не меньше суток. */
export function deliveryDaysByDistance(km: number, mode: DeliveryMode): number {
  if (!Number.isFinite(km) || km < 0) throw new RangeError("расстояние должно быть числом не меньше 0");
  return Math.max(1, Math.ceil(km / DELIVERY_KM_PER_DAY[mode]));
}

/** Тип категории нужен только для лесенки скидок R1 */
export type CategoryType = "А" | "Б" | "В" | "Г";

/** Условия товара или категории. Отсутствующее поле: не задано. Количества в упаковках. */
export interface Conditions {
  /** Минимальный отпуск. Ниже него предупреждение, а не запрет */
  minQty?: number;
  /** Бесплатная доставка начиная с этого количества */
  freeDeliveryFrom?: number;
  /** Что входит в бонус-пакет */
  bonusPackage?: string;
}

export interface ZoneRule {
  title: string;
  /** Минимальная сумма запроса в тенге; начиная с неё доставка бесплатна */
  minSum: number;
  leadTime: string;
}

export interface PricingRules {
  categoryType: Record<CategoryId, CategoryType>;
  /** ДЕМО: лесенка скидок по количеству упаковок одного товара */
  ladder: { type: CategoryType; steps: { from: number; percent: number }[] };
  /** Условия товара дополняют и перекрывают условия его категории */
  byCategory: Partial<Record<CategoryId, Conditions>>;
  byProduct: Record<string, Conditions>;
  setGift: typeof DEMO_SET_GIFT;
  zones: Record<DeliveryZone, ZoneRule>;
}

export const pricingRules: PricingRules = {
  categoryType: {
    consumables: "А",
    solutions: "А",
    laboratory: "Б",
    imaging: "Б",
    diagnostics: "В",
    rehab: "В",
    "first-aid": "Г",
    surgery: "Г",
    "sterilization": "А",
    "cardiology": "В",
    "orthopedics": "В",
    "ent": "В",
    "ophthalmology": "В",
    "dentistry": "Г",
    "pediatrics": "В",
    "ppe": "А",
    "patient-care": "А",
    "anesthesiology": "Г",
    "veterinary": "Г",
  },
  ladder: {
    type: "А",
    steps: [
      { from: 100, percent: 3 },
      { from: 500, percent: 5 },
      { from: 1000, percent: 8 },
    ],
  },
  byCategory: {},
  // Минимальный отпуск товаров из таблицы автора (шприцы, скальпели, аптечки, набор для переливания, перчатки)
  // задан в src/data/order-rules.ts (проход 6.5) и берётся оттуда; здесь остальные товары
  byProduct: {
    "tonometer-auto": { minQty: 1 },
    "ct-scanner-64": {
      minQty: 1,
      freeDeliveryFrom: 1,
      bonusPackage:
        "бесплатные доставка, установка и обучение персонала; полная гарантия 3 года; сервис сверх гарантии 2 года",
    },
    "mri-scanner-15t": {
      minQty: 1,
      freeDeliveryFrom: 1,
      bonusPackage:
        "бесплатные доставка, установка и обучение персонала; полная гарантия 3 года; сервис сверх гарантии 5 лет",
    },
  },
  setGift: DEMO_SET_GIFT,
  zones: {
    city: { title: "по городу", minSum: 10_000, leadTime: "сутки" },
    region: { title: "регион, область, другой город", minSum: 25_000, leadTime: "1–5 суток" },
    cis_world: { title: "СНГ и мир", minSum: 100_000, leadTime: "3–21 суток, включая растаможку" },
  },
};

/** Строка расчёта: то, что уже посчитал код по каталогу. */
export interface PriceLine {
  product_id: string;
  /** Вариант строки (V2а); нет поля = `default`. Скидки считаются по строке (варианту) с теми же товарными правилами */
  variantId?: string;
  name: string;
  categoryId: CategoryId;
  price: number;
  /** В единицах заказа товара (упаковки или штуки, см. src/data/order-rules.ts) */
  quantity: number;
  sum: number;
  /** Единица заказа; только у товаров из таблицы order-rules */
  unit?: OrderUnit;
  /** Количество в упаковках каталога для лесенки скидок R1; без поля берётся quantity */
  ladderQuantity?: number;
}

export interface Adjustment {
  type: "discount";
  ruleId: string;
  title: string;
  /** Тенге, целое, отрицательное */
  amount: number;
  demo?: true;
}

export interface Bonus {
  ruleId: string;
  title: string;
  demo?: true;
}

export interface Delivery {
  zone: DeliveryZone | null;
  /** null, пока зона не названа */
  minimum_ok: boolean | null;
  lead_time: string | null;
  free: boolean | null;
}

export interface PricingResult {
  subtotal: number;
  adjustments: Adjustment[];
  bonuses: Bonus[];
  delivery: Delivery;
  warnings: string[];
  total: number;
  note: string;
}

const STAFF = "условия уточняются персоналом";

const tenge = (value: number) => `${new Intl.NumberFormat("ru-RU").format(value)} ₸`;

/** Ключ строки: у `default` просто id товара (как раньше), у варианта `id::вариант` */
function lineId(line: Pick<PriceLine, "product_id" | "variantId">): string {
  return line.variantId === undefined || line.variantId === DEFAULT_VARIANT_ID ? line.product_id : `${line.product_id}::${line.variantId}`;
}

/** Правило отпуска строки: товарное для `default`, правило варианта для остальных */
function orderRuleOf(line: Pick<PriceLine, "product_id" | "variantId">): OrderRule | undefined {
  if (line.variantId === undefined || line.variantId === DEFAULT_VARIANT_ID) return ORDER_RULES[line.product_id];
  const product = getProduct(line.product_id);
  return product ? getVariantRules(product, line.variantId) : undefined;
}

/** Одна строка на товар и вариант: пороги считаются по всему количеству строки, даже если она названа дважды. */
function byProductTotals(lines: PriceLine[]): PriceLine[] {
  const totals = new Map<string, PriceLine>();
  for (const line of lines) {
    const known = totals.get(lineId(line));
    if (known) {
      known.quantity += line.quantity;
      known.sum += line.sum;
      if (known.ladderQuantity !== undefined) known.ladderQuantity += line.ladderQuantity ?? line.quantity;
    } else totals.set(lineId(line), { ...line });
  }
  return [...totals.values()];
}

/** Задан ли минимальный отпуск товара: в таблице автора (order-rules) или в правилах R2 */
export function hasMinimum(productId: string, categoryId: CategoryId, rules: PricingRules = pricingRules): boolean {
  if (ORDER_RULES[productId]) return true;
  const conditions = { ...rules.byCategory[categoryId], ...rules.byProduct[productId] };
  return conditions.minQty !== undefined;
}

/** То же для строки с вариантом: правило отпуска варианта или товарные условия (V2а). Для `default` совпадает с `hasMinimum` */
export function lineHasMinimum(line: PriceLine, rules: PricingRules = pricingRules): boolean {
  if (orderRuleOf(line)) return true;
  const conditions = { ...rules.byCategory[line.categoryId], ...rules.byProduct[line.product_id] };
  return conditions.minQty !== undefined;
}

/** Есть ли в строках товар с бесплатной доставкой (КТ, МРТ): порог зоны для такого запроса не нужен */
export function freeDeliveryByProduct(lines: PriceLine[], rules: PricingRules = pricingRules): boolean {
  return byProductTotals(lines).some((item) => {
    const conditions = { ...rules.byCategory[item.categoryId], ...rules.byProduct[item.product_id] };
    return conditions.freeDeliveryFrom !== undefined && item.quantity >= conditions.freeDeliveryFrom;
  });
}

/** Чистая функция: по строкам расчёта и правилам возвращает итог, бонусы, доставку и предупреждения. */
export function applyPricingRules(
  lines: PriceLine[],
  { zone, mode }: { zone?: DeliveryZone; mode?: DeliveryMode } = {},
  rules: PricingRules = pricingRules,
): PricingResult {
  const items = byProductTotals(lines);
  const adjustments: Adjustment[] = [];
  const bonuses: Bonus[] = [];
  const warnings: string[] = [];
  const withoutMinimum: string[] = [];
  let freeByProduct = false;

  for (const item of items) {
    const conditions = { ...rules.byCategory[item.categoryId], ...rules.byProduct[item.product_id] };

    // Минимум из таблицы автора важнее прежнего R2; ниже минимума такой запрос до этого места не доходит (ошибка below_min)
    const orderRule = orderRuleOf(item);
    const minQty = orderRule?.minQty ?? conditions.minQty;
    const unitLabel = UNIT_LABELS[orderRule?.unit ?? "pack"].ru;
    if (minQty === undefined) withoutMinimum.push(`«${item.name}»`);
    else if (item.quantity < minQty) {
      warnings.push(`«${item.name}»: минимальный отпуск ${minQty} ${unitLabel}, в запросе ${item.quantity}; ${STAFF}.`);
    }

    if (rules.categoryType[item.categoryId] === rules.ladder.type) {
      const ladderQuantity = item.ladderQuantity ?? item.quantity;
      const [step] = rules.ladder.steps
        .filter((candidate) => ladderQuantity >= candidate.from)
        .sort((a, b) => b.from - a.from);
      if (step) {
        adjustments.push({
          type: "discount",
          ruleId: `ladder-${step.from}:${lineId(item)}`,
          title: `Скидка за объём ${step.percent} % (демо): «${item.name}», от ${step.from} уп.`,
          amount: -Math.round((item.sum * step.percent) / 100),
          demo: true,
        });
      }
    }

    if (conditions.bonusPackage !== undefined) {
      bonuses.push({
        ruleId: `package:${lineId(item)}`,
        title: `Бонус-пакет «${item.name}»: ${conditions.bonusPackage}`,
      });
    }

    if (conditions.freeDeliveryFrom !== undefined && item.quantity >= conditions.freeDeliveryFrom) {
      freeByProduct = true;
    }
  }

  if (withoutMinimum.length > 0) {
    warnings.push(`Минимальный отпуск не задан (${withoutMinimum.join(", ")}): ${STAFF}.`);
  }

  if (new Set(items.map((item) => item.product_id)).size >= rules.setGift.minDistinctProducts) {
    bonuses.push({
      ruleId: "set-gift",
      title: `Подарок за набор из ${rules.setGift.minDistinctProducts} и более разных товаров (демо): ${rules.setGift.text}`,
      demo: true,
    });
  }

  const subtotal = items.reduce((acc, item) => acc + item.sum, 0);
  const total = adjustments.reduce((acc, adjustment) => acc + adjustment.amount, subtotal);

  const delivery: Delivery = { zone: zone ?? null, minimum_ok: null, lead_time: null, free: freeByProduct || null };
  if (zone !== undefined) {
    const rule = rules.zones[zone];
    // Минимум зоны сравнивается с суммой после скидок
    delivery.minimum_ok = total >= rule.minSum;
    delivery.lead_time = rule.leadTime;
    delivery.free = freeByProduct || delivery.minimum_ok;
    if (!delivery.minimum_ok) {
      warnings.push(
        `Сумма запроса меньше минимума зоны «${rule.title}» (от ${tenge(rule.minSum)}): условия доставки уточняются персоналом.`,
      );
    }
  }

  const note = ["Это ориентир витрины: поставка под заказ, условия и итог согласуются с продавцом."];
  if ([...adjustments, ...bonuses].some((entry) => entry.demo)) {
    note.push("Правила с пометкой «демо» демонстрационные, это не действующие условия.");
  }
  if (zone === undefined) note.push("Зона доставки не указана: срок и условия доставки уточняются персоналом.");
  if (mode !== undefined) note.push("Влияние способа доставки на срок и условия уточняется персоналом.");
  note.push("Акции, подарки и услуги, которых нет в этом результате, не обещаются.");

  return { subtotal, adjustments, bonuses, delivery, warnings, total, note: note.join(" ") };
}
