/**
 * Память консультанта на сервере (проход «память», 0.24): проверка поля history в теле /api/consult,
 * обрезка истории под модель и строка context_note. Сервер ничего не хранит: история приходит с каждым запросом.
 * История от клиента недоверенная: роли system и tool не принимаются, лишние поля отклоняются; подделанные реплики
 * ассистента не дают действий, потому что заявку отправляет только человек кнопкой, а id и суммы проверяет код.
 */

import {
  clipContent,
  MAX_CONTEXT_NOTE,
  MAX_HISTORY_MESSAGES,
  MAX_NOTE_PRODUCTS,
  type HistoryMessage,
} from "../src/lib/consult-history";

/** Лимит тела /api/consult с историей: 12 × 1500 знаков по 6 байт на знак (худший случай JSON) + вопрос 500 × 6 + поля с запасом */
export const MAX_BODY_BYTES_WITH_HISTORY = 131_072;
/**
 * Сколько знаков истории уходит модели. Каждое из трёх обращений к модели пересылает её целиком,
 * поэтому при превышении старые реплики отбрасываются первыми (вопрос при этом не отклоняется).
 */
export const MODEL_HISTORY_BUDGET = 12_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Реплики не могут начинаться с ответа ассистента: модели нужен первый вопрос */
function dropLeadingAssistant(history: HistoryMessage[]): HistoryMessage[] {
  let start = 0;
  while (start < history.length && history[start].role === "assistant") start++;
  return start === 0 ? history : history.slice(start);
}

/**
 * Строгая проверка поля history. Ошибка формы — 400 (текст ниже); пустые после обрезки пробелов реплики
 * отбрасываются, длинные обрезаются до 1500 знаков, ведущие реплики ассистента отбрасываются.
 */
export function parseHistory(value: unknown): { history: HistoryMessage[] } | { error: string } {
  if (!Array.isArray(value)) return { error: "history должен быть массивом" };
  if (value.length > MAX_HISTORY_MESSAGES) return { error: `history: не больше ${MAX_HISTORY_MESSAGES} сообщений` };
  const history: HistoryMessage[] = [];
  for (const [index, item] of value.entries()) {
    if (!isRecord(item)) return { error: `history[${index}] должен быть объектом { role, content }` };
    if (Object.keys(item).some((key) => key !== "role" && key !== "content")) {
      return { error: `history[${index}]: лишние поля, допустимы только role и content` };
    }
    const { role, content } = item;
    if (role !== "user" && role !== "assistant") return { error: `history[${index}].role должен быть user или assistant` };
    if (typeof content !== "string") return { error: `history[${index}].content должен быть строкой` };
    const text = clipContent(content.trim());
    if (text !== "") history.push({ role, content: text });
  }
  return { history: dropLeadingAssistant(history) };
}

/** Старые реплики первыми: пока история длиннее бюджета модели, отбрасывается самая старая. Вопрос не отклоняется. */
export function fitHistoryToModel(history: HistoryMessage[], budget = MODEL_HISTORY_BUDGET): HistoryMessage[] {
  let start = 0;
  let total = history.reduce((sum, message) => sum + message.content.length, 0);
  while (total > budget && start < history.length) total -= history[start++].content.length;
  return dropLeadingAssistant(history.slice(start));
}

/** Результат функции этого хода: ровно то, что вернул код инструмента (не слова модели) */
export interface TurnResult {
  name: string;
  ok: boolean;
  result: unknown;
}

function cleanName(name: string): string {
  return name.replace(/[\r\n[\]]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

/**
 * Строка context_note для следующего вопроса: id и названия найденных товаров (не больше 8), строки расчёта и
 * черновика (id и количество). Строит КОД из результатов функций этого хода: цен, сумм и слов модели в ней нет.
 * Возвращает undefined, если данных нет. Длина не больше 600 знаков: сначала сокращаются самые длинные списки.
 */
export function buildContextNote(results: readonly TurnResult[]): string | undefined {
  const found: { id: string; name: string }[] = [];
  const calc: { id: string; variantId?: string; quantity: number }[] = [];
  const draft: { id: string; variantId?: string; quantity: number }[] = [];
  const addRows = (into: { id: string; variantId?: string; quantity: number }[], rows: unknown, idKey: string) => {
    if (!Array.isArray(rows)) return;
    for (const row of rows) {
      if (!isRecord(row)) continue;
      const id = row[idKey];
      const quantity = row.quantity;
      // Строка = товар + вариант (0.48): два варианта одной карточки не сливаются в одну запись
      const variantId = typeof row.variantId === "string" ? row.variantId : undefined;
      if (
        typeof id === "string" &&
        typeof quantity === "number" &&
        Number.isFinite(quantity) &&
        !into.some((have) => have.id === id && have.variantId === variantId)
      ) {
        into.push({ id, ...(variantId !== undefined ? { variantId } : {}), quantity });
      }
    }
  };
  for (const { name, ok, result } of results) {
    if (!ok || !isRecord(result)) continue;
    if (name === "find_products" && Array.isArray(result.products)) {
      for (const product of result.products) {
        if (!isRecord(product) || typeof product.id !== "string" || typeof product.name !== "string") continue;
        if (found.length < MAX_NOTE_PRODUCTS && !found.some((have) => have.id === product.id)) {
          found.push({ id: product.id, name: cleanName(product.name) });
        }
      }
    } else if (name === "calculate_total") addRows(calc, result.lines, "product_id");
    else if (name === "prepare_request" && result.status === "draft_needs_human_confirmation") addRows(draft, result.items, "id");
  }

  const render = (nFound: number, nCalc: number, nDraft: number) => {
    const parts: string[] = [];
    if (nFound > 0) parts.push(`найдено: ${found.slice(0, nFound).map((item) => `${item.id} (${item.name})`).join(", ")}`);
    const rowText = (item: { id: string; variantId?: string; quantity: number }) => `${item.id}${item.variantId ? `::${item.variantId}` : ""} × ${item.quantity}`;
    if (nCalc > 0) parts.push(`расчёт: ${calc.slice(0, nCalc).map(rowText).join(", ")}`);
    if (nDraft > 0) {
      parts.push(`черновик не отправлен: ${draft.slice(0, nDraft).map(rowText).join(", ")}`);
    }
    return parts.join("; ");
  };
  const counts = [found.length, calc.length, draft.length];
  let note = render(counts[0], counts[1], counts[2]);
  while (note.length > MAX_CONTEXT_NOTE) {
    const biggest = counts.indexOf(Math.max(...counts));
    if (counts[biggest] === 0) return undefined;
    counts[biggest]--;
    note = render(counts[0], counts[1], counts[2]);
  }
  return note === "" ? undefined : note;
}
