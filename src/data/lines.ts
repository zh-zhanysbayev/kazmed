/**
 * Строки корзины, черновика и заявки с вариантом (проход V2а, 0.28). Один модуль для сайта и worker.
 * Строка = пара «товар + вариант»; ключ `productId::variantId` (`lineKey`). Старые записи без варианта = `default`.
 * Деньги, суммы и скидки здесь не считаются: их считают общие функции order-rules.ts и worker/pricing-rules.ts.
 * Все функции чистые: ни хранилища, ни сети, ни часов.
 */
import { DEFAULT_VARIANT_ID, getVariant } from "./variant-lookup";
import { getProduct } from "./products";
import { getVariantRules, hasExplicitVariants, lineKey, LINE_KEY_SEPARATOR, parseLineKey } from "./variants";

export interface CartLine {
  productId: string;
  variantId: string;
  quantity: number;
}

export type DropReason =
  | "not_array"
  | "not_object"
  | "bad_json"
  | "unknown_version"
  | "bad_product_id"
  | "bad_variant_id"
  | "bad_quantity"
  | "unknown_product";

/** Запись, которая не вошла в результат: причина и исходное значение (ничего не теряется молча) */
export interface DroppedLine {
  /** Номер записи во входе с нуля; -1: проблема всего входа */
  index: number;
  reason: DropReason;
  raw: unknown;
}

export interface NormalizeResult {
  lines: CartLine[];
  dropped: DroppedLine[];
}

/**
 * `cart`: как прежняя корзина: количество целое больше 0, неизвестный товар не берётся.
 * `draft`: как прежний черновик: любое конечное число (допустимость решает сервер при пересчёте), неизвестный товар остаётся
 * (сервер ответит `product_not_found`, посетитель увидит причину).
 */
export type NormalizeMode = "cart" | "draft";

const MAX_ID_LENGTH = 64;
const VARIANT_ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Приводит записи к виду `{ productId, variantId, quantity }`; отсутствующий `variantId` = `default`.
 * Принимает `productId` или `id` (прежний черновик), `variantId` и составной ключ `productId::variantId` в `id`.
 */
export function normalizeLines(raw: unknown, mode: NormalizeMode = "cart"): NormalizeResult {
  const lines: CartLine[] = [];
  const dropped: DroppedLine[] = [];
  if (!Array.isArray(raw)) return { lines, dropped: [{ index: -1, reason: "not_array", raw }] };
  raw.forEach((item, index) => {
    const drop = (reason: DropReason) => void dropped.push({ index, reason, raw: item });
    if (!isRecord(item)) return drop("not_object");
    let productId = item.productId ?? item.id;
    let variantId: unknown = item.variantId;
    if (typeof productId === "string" && productId.includes(LINE_KEY_SEPARATOR)) {
      const parsed = parseLineKey(productId);
      if (!parsed || (variantId !== undefined && variantId !== null && variantId !== parsed.variantId)) return drop("bad_product_id");
      productId = parsed.productId;
      variantId = parsed.variantId;
    }
    if (typeof productId !== "string" || productId === "" || productId.length > MAX_ID_LENGTH) return drop("bad_product_id");
    if (variantId === undefined || variantId === null) variantId = DEFAULT_VARIANT_ID;
    if (typeof variantId !== "string" || variantId.length > MAX_ID_LENGTH || !VARIANT_ID_PATTERN.test(variantId)) return drop("bad_variant_id");
    const quantity = item.quantity;
    if (typeof quantity !== "number" || !Number.isFinite(quantity)) return drop("bad_quantity");
    if (mode === "cart") {
      if (!Number.isInteger(quantity) || quantity <= 0) return drop("bad_quantity");
      if (getProduct(productId) === undefined) return drop("unknown_product");
    }
    lines.push({ productId, variantId, quantity });
  });
  return { lines, dropped };
}

/**
 * Шаг количества в корзине для варианта, отличного от `default`: шаг правил ВАРИАНТА (не товара), если единица корзины
 * совпадает с единицей продажи (`priceBasis` 1); иначе 1. У `default` и у неизвестной строки 1 (как раньше: добавление по одному).
 */
export function cartStep(productId: string, variantId: string): number {
  if (variantId === DEFAULT_VARIANT_ID) return 1;
  const product = getProduct(productId);
  const rule = product ? getVariantRules(product, variantId) : undefined;
  return rule && rule.priceBasis === 1 && rule.step > 1 ? rule.step : 1;
}

/**
 * Сливает строки с одним `lineKey`: количества суммируются, порядок по первому появлению.
 * У варианта, отличного от `default`, сумма округляется вверх до шага правил варианта (`cartStep`); у `default` не округляется.
 * Повторное применение к своему результату ничего не меняет (идемпотентно).
 */
export function mergeLines(lines: CartLine[]): CartLine[] {
  const merged = new Map<string, CartLine>();
  for (const line of lines) {
    const key = lineKey(line.productId, line.variantId);
    const known = merged.get(key);
    if (known) known.quantity += line.quantity;
    else merged.set(key, { ...line });
  }
  return [...merged.values()].map((line) => {
    const step = cartStep(line.productId, line.variantId);
    return step > 1 && Number.isFinite(line.quantity) ? { ...line, quantity: Math.ceil(line.quantity / step) * step } : line;
  });
}

/** Добавление строки в корзину: одинаковый ключ суммируется; у варианта по шагу его правил, у default по одному */
export function addLine(prev: CartLine[], productId: string, variantId: string = DEFAULT_VARIANT_ID): CartLine[] {
  return mergeLines([...prev, { productId, variantId, quantity: cartAddQuantity(productId, variantId) }]);
}

/**
 * Сколько класть в корзину при добавлении (0.44): у варианта, отличного от `default`, шаг его правил (`cartStep`);
 * у `default` минимальный отпуск товара в единицах корзины (упаковках каталога: у шприцов 5000 шт. = 50 уп. по 100 шт.).
 * Так «коробочный» товар (коробка 24 туб) сразу ложится в корзину минимальной коробкой, а не одной штукой.
 */
export function cartAddQuantity(productId: string, variantId: string = DEFAULT_VARIANT_ID): number {
  if (variantId !== DEFAULT_VARIANT_ID) return cartStep(productId, variantId);
  const product = getProduct(productId);
  const rule = product ? getVariantRules(product, variantId) : undefined;
  return rule ? Math.max(1, Math.ceil(rule.minQty / rule.priceBasis)) : 1;
}

/** Новое количество строки (≤ 0: строка удаляется). Количество варианта округляется вверх до шага его правил */
export function setLineQuantity(prev: CartLine[], productId: string, quantity: number, variantId: string = DEFAULT_VARIANT_ID): CartLine[] {
  const same = (line: CartLine) => line.productId === productId && line.variantId === variantId;
  return quantity <= 0 ? prev.filter((line) => !same(line)) : mergeLines(prev.map((line) => (same(line) ? { ...line, quantity } : line)));
}

export function removeLine(prev: CartLine[], productId: string, variantId: string = DEFAULT_VARIANT_ID): CartLine[] {
  return prev.filter((line) => !(line.productId === productId && line.variantId === variantId));
}

export interface MigrationResult {
  lines: CartLine[];
  dropped: DroppedLine[];
  notes: string[];
}

/** Общий разбор сохранённых данных (черновик v1 или v2, корзина v1 или v2) в строки с вариантом */
function migrate(raw: unknown, mode: NormalizeMode): MigrationResult {
  const notes: string[] = [];
  let value = raw;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value) as unknown;
    } catch {
      return { lines: [], dropped: [{ index: -1, reason: "bad_json", raw }], notes: ["исходные данные не разобрались как JSON"] };
    }
  }
  let items: unknown;
  if (Array.isArray(value)) {
    items = value;
    notes.push("список строк без версии (корзина)");
  } else if (isRecord(value) && (value.v === 1 || value.v === 2)) {
    items = value.items;
    notes.push(value.v === 1 ? "версия 1: строки без варианта считаются default" : "версия 2: уже со строками вариантов");
  } else {
    return { lines: [], dropped: [{ index: -1, reason: "unknown_version", raw: isRecord(value) ? value.v : value }], notes: ["версия данных неизвестна"] };
  }
  const { lines, dropped } = normalizeLines(items, mode);
  const merged = mergeLines(lines);
  if (merged.length < lines.length) notes.push(`слито строк с одним ключом: ${lines.length - merged.length}`);
  if (mode === "draft" && lines.some((line) => !Number.isInteger(line.quantity) || line.quantity <= 0)) {
    notes.push("есть нулевое или дробное количество: строка сохранена, допустимость решает пересчёт на сервере");
  }
  return { lines: merged, dropped, notes };
}

/**
 * Перенос сохранённого черновика v1 (`kazmed_draft_v1`) в строки v2. Чистая и идемпотентная: результат для v2-записи,
 * собранной из результата, тот же. Принимает строку JSON или уже разобранное значение. Битое и неизвестное не теряется
 * молча, а попадает в `dropped` с причиной.
 */
export function migrateDraftV1toV2(raw: unknown): MigrationResult {
  return migrate(raw, "draft");
}

/** То же для корзины (`kazmed-cart`): правила прежней корзины (целое количество, известный товар) */
export function migrateCartV1toV2(raw: unknown): MigrationResult {
  return migrate(raw, "cart");
}

export type LineVariantError = "unknown_variant" | "variant_required";

/**
 * Проверка варианта строки на сервере. `variantId` не прислан: товар без явных вариантов получает `default`, товар с явными
 * вариантами `variant_required` (молчаливого `default` нет). Прислан: вариант должен быть в каталоге, иначе `unknown_variant`.
 * Неизвестный товар здесь не проверяется (его ловит вызывающий).
 */
export function resolveLineVariant(productId: string, variantId: unknown): { ok: true; variantId: string } | { ok: false; error: LineVariantError } {
  const product = getProduct(productId);
  if (variantId === undefined || variantId === null) {
    if (product && hasExplicitVariants(product)) return { ok: false, error: "variant_required" };
    return { ok: true, variantId: DEFAULT_VARIANT_ID };
  }
  if (typeof variantId !== "string" || variantId === "") return { ok: false, error: "unknown_variant" };
  if (variantId === DEFAULT_VARIANT_ID && (!product || !product.variants?.length)) return { ok: true, variantId };
  if (!product || !getVariant(product, variantId)) return { ok: false, error: "unknown_variant" };
  return { ok: true, variantId };
}

export type ConfirmReason = "variant_removed" | "variant_required";

export interface UnconfirmedLine {
  line: CartLine;
  reason: ConfirmReason;
}

/**
 * Делит сохранённые строки на годные и «требует подтверждения»: товар в каталоге есть, а его варианта уже нет
 * (или у товара появились явные варианты, а строка была `default`). Строки не удаляются молча: вызывающий показывает их,
 * не считает в итог и блокирует оформление, пока посетитель их не удалит. Неизвестный товар остаётся годным:
 * его, как раньше, сообщает пересчёт (`product_not_found`).
 */
export function partitionUnconfirmed(lines: CartLine[]): { ok: CartLine[]; unconfirmed: UnconfirmedLine[] } {
  const ok: CartLine[] = [];
  const unconfirmed: UnconfirmedLine[] = [];
  for (const line of lines) {
    const product = getProduct(line.productId);
    if (!product || getVariant(product, line.variantId)) {
      ok.push(line);
      continue;
    }
    unconfirmed.push({ line, reason: line.variantId === DEFAULT_VARIANT_ID ? "variant_required" : "variant_removed" });
  }
  return { ok, unconfirmed };
}

/**
 * Строки без варианта у карточки с вариантами (0.45) при загрузке отбрасываются: корзина автором очищена, миграции нет,
 * молчаливого `default` у такой карточки не бывает. Строку с исчезнувшим вариантом (`variant_removed`) не трогаем: её показывает корзина.
 */
export function dropVariantRequired(lines: CartLine[]): CartLine[] {
  const gone = new Set(partitionUnconfirmed(lines).unconfirmed.filter((u) => u.reason === "variant_required").map((u) => u.line));
  return gone.size === 0 ? lines : lines.filter((line) => !gone.has(line));
}

/**
 * Строка для сети (тело пересчёта черновика и отправки заявки): `variantId` опускается только у `default` товара без явных
 * вариантов, поэтому для реальных товаров тело запроса прежнее побайтно.
 */
export function wireVariantId(productId: string, variantId: string): { variantId?: string } {
  const product = getProduct(productId);
  if (variantId === DEFAULT_VARIANT_ID && (!product || !hasExplicitVariants(product))) return {};
  return { variantId };
}
