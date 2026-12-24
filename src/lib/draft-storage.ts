/**
 * Черновик заявки в браузере (проход 6.5б, 0.18). Один черновик: новое сохранение заменяет прежний; хранится 30 дней.
 * Формат простой и версионный (`v`), чтобы позже перенести на сервер (проход 6.7).
 * Хранятся ТОЛЬКО товары, количества, зона доставки и служебные поля. Имя, телефон, адрес и примечание не сохраняются.
 * `total_seen` и `currency` нужны только для показа «было … стало …»: цену из них никогда не берут, расчёт делает сервер.
 * Любой сбой хранилища (нет localStorage, приватный режим, битый JSON) не ломает сайт: чтение даёт «нет черновика»,
 * запись возвращает false.
 */
import { formQuantity } from "../data/order-rules";
import { DEFAULT_VARIANT_ID } from "../data/variant-lookup";
import { migrateDraftV1toV2, type MigrationResult } from "../data/lines";

/**
 * Версия 2 (проход V2а, 0.28): строка черновика = товар + вариант (`id`, `variantId`, `quantity`). Сохранённый ранее черновик
 * `kazmed_draft_v1` при первом чтении переносится в `kazmed_draft_v2` (строки без варианта = `default`), исходная запись v1
 * НЕ удаляется, рядом кладётся копия `kazmed_draft_v1_backup`, а ключ-отметка `kazmed_draft_v1_migrated` не даёт переносу
 * повториться (после удаления или отправки черновика старый не воскресает). Повторный перенос ничего не дублирует.
 */
export const DRAFT_KEY = "kazmed_draft_v2";
export const DRAFT_KEY_V1 = "kazmed_draft_v1";
export const DRAFT_BACKUP_KEY = "kazmed_draft_v1_backup";
export const DRAFT_MIGRATED_KEY = "kazmed_draft_v1_migrated";
export const DRAFT_TTL_DAYS = 30;
export const DRAFT_MAX_ITEMS = 10;
const DAY_MS = 86_400_000;
const ZONES = ["city", "region", "cis_world"] as const;
export type DraftZone = (typeof ZONES)[number];
const VARIANT_ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

export interface StoredItem {
  id: string;
  variantId: string;
  quantity: number;
}

export interface StoredDraft {
  v: 2;
  /** Когда сохранён, ISO 8601 */
  saved_at: string;
  items: StoredItem[];
  /** Названная зона доставки или null (зона не названа) */
  zone: DraftZone | null;
  /** Итог, который видел посетитель, ₸: только для показа «было … стало …» */
  total_seen: number;
  currency: "KZT";
}

export interface DraftInput {
  /** `variantId` не задан = `default` */
  items: { id: string; variantId?: string; quantity: number }[];
  zone: DraftZone | null;
  total: number;
}

function parseStored(value: unknown): StoredDraft | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const draft = value as Record<string, unknown>;
  if (draft.v !== 2 || typeof draft.saved_at !== "string" || Number.isNaN(Date.parse(draft.saved_at))) return null;
  if (!Array.isArray(draft.items) || draft.items.length < 1 || draft.items.length > DRAFT_MAX_ITEMS) return null;
  const items: StoredDraft["items"] = [];
  for (const item of draft.items) {
    if (typeof item !== "object" || item === null) return null;
    const { id, variantId = DEFAULT_VARIANT_ID, quantity } = item as Record<string, unknown>;
    if (typeof id !== "string" || id === "" || id.length > 64 || typeof quantity !== "number" || !Number.isFinite(quantity)) return null;
    if (typeof variantId !== "string" || variantId.length > 64 || !VARIANT_ID_PATTERN.test(variantId)) return null;
    items.push({ id, variantId, quantity });
  }
  const zone = draft.zone === null || draft.zone === undefined ? null : ZONES.find((z) => z === draft.zone);
  if (zone === undefined) return null;
  if (typeof draft.total_seen !== "number" || !Number.isFinite(draft.total_seen)) return null;
  return { v: 2, saved_at: draft.saved_at, items, zone, total_seen: draft.total_seen, currency: "KZT" };
}

/**
 * Чистый перенос v1 → v2: из текста записи `kazmed_draft_v1` собирает черновик v2 и отчёт переноса. `draft` null, если запись
 * не принимается (битый JSON, неизвестная версия, нет допустимых строк, больше DRAFT_MAX_ITEMS, нет времени или итога);
 * причина в `result`. Строки без варианта становятся `default`, дубли одного товара сливаются.
 */
export function migrateStoredV1(raw: string): { draft: StoredDraft | null; result: MigrationResult } {
  const result = migrateDraftV1toV2(raw);
  let meta: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) meta = parsed as Record<string, unknown>;
  } catch {
    return { draft: null, result };
  }
  const zone = meta.zone === null || meta.zone === undefined ? null : ZONES.find((z) => z === meta.zone);
  const lines = result.lines;
  if (
    meta.v !== 1 ||
    typeof meta.saved_at !== "string" ||
    Number.isNaN(Date.parse(meta.saved_at)) ||
    zone === undefined ||
    typeof meta.total_seen !== "number" ||
    !Number.isFinite(meta.total_seen) ||
    lines.length < 1 ||
    lines.length > DRAFT_MAX_ITEMS
  ) {
    result.notes.push("черновик не принят: нет времени, зоны или итога, нет строк или их больше допустимого");
    return { draft: null, result };
  }
  const draft: StoredDraft = {
    v: 2,
    saved_at: meta.saved_at,
    items: lines.map((line) => ({ id: line.productId, variantId: line.variantId, quantity: line.quantity })),
    zone,
    total_seen: meta.total_seen,
    currency: "KZT",
  };
  return { draft, result };
}

/** Сохраняет черновик (заменяя прежний). false: хранилище недоступно или не приняло запись */
export function saveDraft(input: DraftInput, now: number = Date.now()): boolean {
  try {
    // Только разрешённые поля: всё лишнее во входе отбрасывается
    const stored: StoredDraft = {
      v: 2,
      saved_at: new Date(now).toISOString(),
      items: input.items
        .slice(0, DRAFT_MAX_ITEMS)
        .map(({ id, variantId, quantity }) => ({ id, variantId: variantId ?? DEFAULT_VARIANT_ID, quantity })),
      zone: input.zone,
      total_seen: input.total,
      currency: "KZT",
    };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(stored));
    markV1Consumed(now);
    return true;
  } catch {
    return false;
  }
}

/** Отметка «v1 учтён»: старая запись больше не переносится (после нового сохранения, удаления или отправки) */
function markV1Consumed(now: number, info: Record<string, unknown> = {}): void {
  try {
    if (localStorage.getItem(DRAFT_MIGRATED_KEY) === null) {
      localStorage.setItem(DRAFT_MIGRATED_KEY, JSON.stringify({ at: new Date(now).toISOString(), ...info }));
    }
  } catch {
    // хранилище недоступно: отметка не поставлена
  }
}

/** Первое чтение после обновления сайта: перенос v1 → v2 с копией. Исходный ключ v1 не трогается. */
function migrateFromV1(now: number): StoredDraft | null {
  if (localStorage.getItem(DRAFT_MIGRATED_KEY) !== null) return null;
  const raw = localStorage.getItem(DRAFT_KEY_V1);
  if (raw === null) return null;
  const { draft, result } = migrateStoredV1(raw);
  if (localStorage.getItem(DRAFT_BACKUP_KEY) === null) localStorage.setItem(DRAFT_BACKUP_KEY, raw);
  if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  markV1Consumed(now, { lines: result.lines.length, dropped: result.dropped.length, accepted: draft !== null });
  return draft;
}

/** Читает черновик. Просроченный (старше 30 дней) и испорченный удаляются, результат null */
export function loadDraft(now: number = Date.now()): StoredDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    let parsed: StoredDraft | null = null;
    if (raw === null) {
      parsed = migrateFromV1(now);
      if (parsed === null) return null;
    } else {
      try {
        parsed = parseStored(JSON.parse(raw));
      } catch {
        parsed = null;
      }
    }
    if (!parsed || now - Date.parse(parsed.saved_at) > DRAFT_TTL_DAYS * DAY_MS) {
      removeDraft();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function removeDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
    markV1Consumed(Date.now());
  } catch {
    // хранилище недоступно: удалять нечего
  }
}

type Line = { id: string; variantId?: string; quantity: number };

const foldKey = (line: Line) => `${line.id}::${line.variantId ?? DEFAULT_VARIANT_ID}`;

/** Сворачивает позиции в «id → количество»: одинаковые id складываются */
function foldLines(lines: Line[]): Map<string, number> {
  const folded = new Map<string, number>();
  for (const line of lines) folded.set(foldKey(line), (folded.get(foldKey(line)) ?? 0) + line.quantity);
  return folded;
}

/**
 * Нужно ли удалить сохранённый черновик после УСПЕШНОЙ отправки заявки (проход 6.5д, 0.21). Чистая функция, хранилища не касается.
 * Из карточки черновика: удалять всегда. Из другого места: только если отправленные позиции (одинаковые id сложены) ровно
 * совпадают с позициями черновика (то же количество в тех же единицах, см. clearDraftAfterSubmit). Нет черновика: false.
 */
export function shouldClearDraftAfterSubmit(sentItems: Line[], draft: { items: Line[] } | null, fromDraftCard: boolean): boolean {
  try {
    if (!draft) return false;
    if (fromDraftCard) return true;
    const sent = foldLines(sentItems);
    const stored = foldLines(draft.items);
    if (sent.size === 0 || sent.size !== stored.size) return false;
    for (const [id, quantity] of sent) if (stored.get(id) !== quantity) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Вызывается формой заявки после успешного ответа сервера. Читает сохранённый черновик, спрашивает функцию выше и удаляет.
 * true: черновик удалён; false: оставлен или хранилище недоступно. Не бросает.
 * Форма и база хранят количество в упаковках каталога, а черновик (как и карточка) в единицах отпуска (шприцы штуками):
 * для сравнения количества черновика переводятся тем же `formQuantity`, что и при открытии формы из карточки.
 */
export function clearDraftAfterSubmit(sentItems: Line[], fromDraftCard: boolean, now: number = Date.now()): boolean {
  try {
    const stored = loadDraft(now);
    const inFormUnits = stored && {
      items: stored.items.map(({ id, variantId, quantity }) => ({ id, variantId, quantity: formQuantity(id, quantity, variantId) })),
    };
    if (!shouldClearDraftAfterSubmit(sentItems, inFormUnits, fromDraftCard)) return false;
    localStorage.removeItem(DRAFT_KEY);
    markV1Consumed(now);
    return localStorage.getItem(DRAFT_KEY) === null;
  } catch {
    return false;
  }
}
