/**
 * Память консультанта (проход «память», 0.24): история диалога, которую страница отправляет с каждым новым вопросом.
 * Общий модуль для сайта и воркера: без DOM и без псевдонима "@/", только относительные импорты.
 * Память живёт ТОЛЬКО на странице: закрытие вкладки или «Новый разговор» стирает её, на сервере ничего не хранится.
 */

/** Не больше 12 реплик (6 пар «вопрос — ответ») */
export const MAX_HISTORY_MESSAGES = 12;
/** Реплика длиннее обрезается; пустые отбрасываются */
export const MAX_HISTORY_CONTENT = 1500;
/** Строка с данными прошлого хода (id найденных товаров и строки черновика), которую строит код воркера */
export const MAX_CONTEXT_NOTE = 600;
/** Сколько товаров из результатов поиска попадает в строку данных хода */
export const MAX_NOTE_PRODUCTS = 8;

export interface HistoryMessage {
  role: "user" | "assistant";
  content: string;
}

/** Минимум полей записи чата, нужных для истории: сам ChatEntry живёт в consultant.ts и тянет React */
export interface HistoryEntry {
  type: string;
  question?: string;
  result?: { answer: string; context_note?: string };
  error?: unknown;
  cancelled?: unknown;
}

/** Обрезка до предела; не оставляет половину суррогатной пары (эмодзи) на конце */
export function clipContent(text: string, max = MAX_HISTORY_CONTENT): string {
  if (text.length <= max) return text;
  let cut = text.slice(0, max);
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) cut = cut.slice(0, -1);
  return cut.trimEnd();
}

/**
 * Реплика ассистента для истории: ответ плюс, если есть, одна строка `[данные хода: …]` в конце.
 * Строка нужна модели, чтобы знать id товаров прошлых результатов (иначе на втором шаге она их выдумывает);
 * в окне чата её нет. Общая длина не больше предела: при нехватке места обрезается ответ, а не строка данных.
 */
export function assistantContent(answer: string, contextNote?: string): string {
  const text = answer.trim();
  if (!text) return "";
  const note = typeof contextNote === "string" ? contextNote.replace(/\s+/g, " ").trim().slice(0, MAX_CONTEXT_NOTE) : "";
  if (!note) return clipContent(text);
  const suffix = `\n[данные хода: ${note}]`;
  const room = MAX_HISTORY_CONTENT - suffix.length;
  return `${clipContent(text, Math.max(0, room))}${suffix}`;
}

/**
 * История для запроса: последние 12 реплик по законченным ходам. В неё входят только вопросы с ответом консультанта:
 * вопросы без ответа (ошибка, отмена, ожидание), служебные карточки («Связаться с персоналом», «Помощь») и тексты
 * ошибок не входят. Пустые реплики отбрасываются вместе с парой, длинные обрезаются. Чистая функция.
 */
export function buildHistory(entries: readonly HistoryEntry[]): HistoryMessage[] {
  const messages: HistoryMessage[] = [];
  for (const entry of entries) {
    if (entry.type !== "question" || !entry.result || entry.error || entry.cancelled) continue;
    const user = clipContent((entry.question ?? "").trim());
    const assistant = assistantContent(entry.result.answer ?? "", entry.result.context_note);
    if (!user || !assistant) continue;
    messages.push({ role: "user", content: user }, { role: "assistant", content: assistant });
  }
  return messages.slice(-MAX_HISTORY_MESSAGES);
}
