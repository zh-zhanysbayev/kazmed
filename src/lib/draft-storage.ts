/**
 * Черновик заявки в браузере (проход 6.5б, 0.18). Один черновик: новое сохранение заменяет прежний; хранится 30 дней.
 * Формат простой и версионный (`v`), чтобы позже перенести на сервер (проход 6.7).
 * Хранятся ТОЛЬКО товары, количества, зона доставки и служебные поля. Имя, телефон, адрес и примечание не сохраняются.
 * `total_seen` и `currency` нужны только для показа «было … стало …»: цену из них никогда не берут, расчёт делает сервер.
 * Любой сбой хранилища (нет localStorage, приватный режим, битый JSON) не ломает сайт: чтение даёт «нет черновика»,
 * запись возвращает false.
 */
import { formQuantity } from "../data/order-rules";

export const DRAFT_KEY = "kazmed_draft_v1";
export const DRAFT_TTL_DAYS = 30;
export const DRAFT_MAX_ITEMS = 10;
const DAY_MS = 86_400_000;
const ZONES = ["city", "region", "cis_world"] as const;
export type DraftZone = (typeof ZONES)[number];

export interface StoredDraft {
  v: 1;
  /** Когда сохранён, ISO 8601 */
  saved_at: string;
  items: { id: string; quantity: number }[];
  /** Названная зона доставки или null (зона не названа) */
  zone: DraftZone | null;
  /** Итог, который видел посетитель, ₸: только для показа «было … стало …» */
  total_seen: number;
  currency: "KZT";
}

export interface DraftInput {
  items: { id: string; quantity: number }[];
  zone: DraftZone | null;
  total: number;
}

function parseStored(value: unknown): StoredDraft | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const draft = value as Record<string, unknown>;
  if (draft.v !== 1 || typeof draft.saved_at !== "string" || Number.isNaN(Date.parse(draft.saved_at))) return null;
  if (!Array.isArray(draft.items) || draft.items.length < 1 || draft.items.length > DRAFT_MAX_ITEMS) return null;
  const items: StoredDraft["items"] = [];
  for (const item of draft.items) {
    if (typeof item !== "object" || item === null) return null;
    const { id, quantity } = item as Record<string, unknown>;
    if (typeof id !== "string" || id === "" || id.length > 64 || typeof quantity !== "number" || !Number.isFinite(quantity)) return null;
    items.push({ id, quantity });
  }
  const zone = draft.zone === null || draft.zone === undefined ? null : ZONES.find((z) => z === draft.zone);
  if (zone === undefined) return null;
  if (typeof draft.total_seen !== "number" || !Number.isFinite(draft.total_seen)) return null;
  return { v: 1, saved_at: draft.saved_at, items, zone, total_seen: draft.total_seen, currency: "KZT" };
}

/** Сохраняет черновик (заменяя прежний). false: хранилище недоступно или не приняло запись */
export function saveDraft(input: DraftInput, now: number = Date.now()): boolean {
  try {
    // Только разрешённые поля: всё лишнее во входе отбрасывается
    const stored: StoredDraft = {
      v: 1,
      saved_at: new Date(now).toISOString(),
      items: input.items.slice(0, DRAFT_MAX_ITEMS).map(({ id, quantity }) => ({ id, quantity })),
      zone: input.zone,
      total_seen: input.total,
      currency: "KZT",
    };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(stored));
    return true;
  } catch {
    return false;
  }
}

/** Читает черновик. Просроченный (старше 30 дней) и испорченный удаляются, результат null */
export function loadDraft(now: number = Date.now()): StoredDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw === null) return null;
    let parsed: StoredDraft | null = null;
    try {
      parsed = parseStored(JSON.parse(raw));
    } catch {
      parsed = null;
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
  } catch {
    // хранилище недоступно: удалять нечего
  }
}

type Line = { id: string; quantity: number };

/** Сворачивает позиции в «id → количество»: одинаковые id складываются */
function foldLines(lines: Line[]): Map<string, number> {
  const folded = new Map<string, number>();
  for (const { id, quantity } of lines) folded.set(id, (folded.get(id) ?? 0) + quantity);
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
    const inFormUnits = stored && { items: stored.items.map(({ id, quantity }) => ({ id, quantity: formQuantity(id, quantity) })) };
    if (!shouldClearDraftAfterSubmit(sentItems, inFormUnits, fromDraftCard)) return false;
    localStorage.removeItem(DRAFT_KEY);
    return localStorage.getItem(DRAFT_KEY) === null;
  } catch {
    return false;
  }
}
