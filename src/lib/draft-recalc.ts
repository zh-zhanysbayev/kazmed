/** Запрос пересчёта сохранённого черновика: POST /api/draft/recalc (проход 6.5б). Модель не вызывается, в базу ничего не пишется. */
import type { DraftCardData, RecalcLine } from "@/data/order-rules";
import { wireVariantId } from "@/data/lines";
import type { DraftZone } from "./draft-storage";

export interface RecalcResult {
  lines: RecalcLine[];
  /** Допустимые строки с итогом, порогом и подсказками; null, если допустимых строк нет */
  draft: DraftCardData | null;
}

/** null: сервер не ответил или ответ не тот */
export async function recalcSavedDraft(
  items: { id: string; variantId?: string; quantity: number }[],
  zone: DraftZone | null,
  signal?: AbortSignal,
): Promise<RecalcResult | null> {
  try {
    // `variantId` в теле только если он нужен серверу: для товара без вариантов тело прежнее побайтно
    const lines = items.map(({ id, variantId, quantity }) => ({ id, ...(variantId !== undefined ? wireVariantId(id, variantId) : {}), quantity }));
    const response = await fetch("/api/draft/recalc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: lines, ...(zone ? { zone } : {}) }),
      signal,
    });
    if (!response.ok) return null;
    const data = (await response.json().catch(() => null)) as { ok?: boolean; lines?: unknown; draft?: unknown } | null;
    if (data?.ok !== true || !Array.isArray(data.lines)) return null;
    return { lines: data.lines as RecalcLine[], draft: (data.draft ?? null) as DraftCardData | null };
  } catch {
    return null;
  }
}
