/**
 * Черновик заявки в браузере (проход 6.5б, 0.18). Один черновик: новое сохранение заменяет прежний; хранится 30 дней.
 * Формат простой и версионный (`v`), чтобы позже перенести на сервер (проход 6.7).
 * Хранятся ТОЛЬКО товары, количества, зона доставки и служебные поля. Имя, телефон, адрес и примечание не сохраняются.
 * `total_seen` и `currency` нужны только для показа «было … стало …»: цену из них никогда не берут, расчёт делает сервер.
 * Любой сбой хранилища (нет localStorage, приватный режим, битый JSON) не ломает сайт: чтение даёт «нет черновика»,
 * запись возвращает false.
 */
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
