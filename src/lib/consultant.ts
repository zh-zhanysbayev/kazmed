/**
 * Состояние чата консультанта и запрос к /api/consult. Живёт в кнопке, а не в окне:
 * закрытие окна не отменяет запрос и ничего не сбрасывает (реплики, карточки, «заявка отправлена», поле ввода, ошибки).
 * Всё в памяти страницы, после перезагрузки или «Нового разговора» чат пуст. Память диалога (проход 0.24): с каждым
 * вопросом уходят последние реплики (buildHistory), на сервере они не хранятся.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Currency } from "@/data/currency";
import type { DraftCardData } from "@/data/order-rules";
import type { Lang } from "@/i18n";
import { buildHistory } from "./consult-history";

export const MAX_QUESTION_LENGTH = 500;
const TIMEOUT_MS = 35_000;

export interface ConsultCall {
  name: string;
  /** Как прислала модель */
  arguments: unknown;
  ok: boolean;
  summary: string;
  meta?: { count?: number; total?: number; lines?: number; demoRules?: boolean; display?: { currency: Currency; total: number }; hours?: "open" | "closed" | "date"; error?: boolean; draft?: DraftCardData };
}

export interface ConsultResult {
  answer: string;
  calls: ConsultCall[];
  /** id товаров для карточек под ответом: выбирает воркер, модель их не создаёт */
  products?: string[];
  model: string;
  ms: number;
  /** Данные хода, которые построил код воркера (id найденных товаров, строки черновика): уходят в историю, в окне не показываются */
  context_note?: string;
}

export type ConsultError =
  | { kind: "400" | "403" | "502" | "quota" | "network" | "timeout" }
  | { kind: "429"; seconds: number };

export type StubType = "staff" | "claim" | "corporate";

export type ChatEntry = { id: number } & (
  | { type: "question"; question: string; result?: ConsultResult; error?: ConsultError; cancelled?: true; draftDismissed?: true }
  | { type: "stub"; stub: StubType }
  | { type: "help" }
);

type QuestionPatch = Partial<{ result: ConsultResult; error: ConsultError; cancelled: true }>;

function isResult(value: unknown): value is ConsultResult {
  const data = value as ConsultResult | null;
  return typeof data?.answer === "string" && Array.isArray(data.calls);
}

async function httpError(response: Response): Promise<ConsultError> {
  if (response.status === 429) {
    const seconds = Number(response.headers.get("Retry-After"));
    return { kind: "429", seconds: Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 60 };
  }
  if (response.status === 400 || response.status === 403) return { kind: `${response.status}` };
  if (response.status === 502) {
    const body = (await response.json().catch(() => null)) as { code?: unknown } | null;
    if (body?.code === "quota") return { kind: "quota" };
  }
  return { kind: "502" };
}

export function useConsultantChat(isOpen: () => boolean) {
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  /** Номер отправленной заявки по записи чата ("" — номер неизвестен): карточка черновика переживает закрытие окна */
  const [sent, setSent] = useState<Record<number, string>>({});
  // Свежий список записей для запроса: ask не пересоздаётся при каждом ответе
  const entriesRef = useRef<ChatEntry[]>([]);
  entriesRef.current = entries;
  /** Ответ пришёл при закрытом окне */
  const [unread, setUnread] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const nextId = useRef(1);

  useEffect(() => () => controller.current?.abort(), []);

  const ask = useCallback(
    async (text: string, lang: Lang, currency: Currency) => {
      const question = text.trim();
      if (!question || question.length > MAX_QUESTION_LENGTH || controller.current) return;

      const abort = new AbortController();
      controller.current = abort;
      let timedOut = false;
      const timer = window.setTimeout(() => {
        timedOut = true;
        abort.abort();
      }, TIMEOUT_MS);

      // История берётся до добавления нового вопроса: только законченные ходы
      const history = buildHistory(entriesRef.current);
      const id = nextId.current++;
      setEntries((list) => [...list, { id, type: "question", question }]);
      setPending(true);

      let patch: QuestionPatch;
      try {
        const response = await fetch("/api/consult", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question,
            lang,
            currency,
            tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
            ...(history.length > 0 ? { history } : {}),
          }),
          signal: abort.signal,
        });
        if (response.ok) {
          // Оборванное или не-JSON тело при 200 — ошибка сервиса, а не сети
          const data: unknown = await response.json().catch((error: unknown) => {
            if (abort.signal.aborted) throw error;
            return null;
          });
          patch = isResult(data) ? { result: data } : { error: { kind: "502" } };
        } else {
          patch = { error: await httpError(response) };
          // Отмена или таймаут во время чтения тела не должны выглядеть как ошибка сервиса
          abort.signal.throwIfAborted();
        }
      } catch {
        if (timedOut) patch = { error: { kind: "timeout" } };
        else if (abort.signal.aborted) patch = { cancelled: true };
        else patch = { error: { kind: "network" } };
      } finally {
        window.clearTimeout(timer);
      }

      // «Очистить» во время запроса: этот ответ уже никому не нужен
      if (controller.current !== abort) return;
      controller.current = null;
      setPending(false);
      setEntries((list) => list.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));
      // После ошибки и отмены вопрос остаётся в поле ввода
      if (patch.result) setDraft("");
      if (!patch.cancelled && !isOpen()) setUnread(true);
    },
    [isOpen],
  );

  const cancel = useCallback(() => controller.current?.abort(), []);

  const clear = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    setPending(false);
    setEntries([]);
    setSent({});
    setDraft("");
  }, []);

  const addStub = useCallback((stub: StubType) => {
    const id = nextId.current++;
    setEntries((list) => [...list, { id, type: "stub", stub }]);
  }, []);

  // Подсказка в чате всегда одна: повторная «Помощь» переносит её в конец, а не копирует
  const addHelp = useCallback(() => {
    const id = nextId.current++;
    setEntries((list) => [...list.filter((entry) => entry.type !== "help"), { id, type: "help" }]);
  }, []);

  /** «Отмена» под карточкой черновика заявки: карточка убирается, заявка не создаётся */
  const dismissDraft = useCallback((id: number) => {
    setEntries((list) => list.map((entry) => (entry.id === id && entry.type === "question" ? { ...entry, draftDismissed: true as const } : entry)));
  }, []);

  /** Заявка из карточки отправлена: состояние хранится здесь, а не в карточке, которая исчезает вместе с окном */
  const markSent = useCallback((id: number, publicId: string) => {
    setSent((map) => ({ ...map, [id]: publicId }));
  }, []);

  const markRead = useCallback(() => setUnread(false), []);

  return { entries, draft, setDraft, pending, unread, markRead, ask, cancel, clear, addStub, addHelp, dismissDraft, sent, markSent };
}

export type ConsultantChat = ReturnType<typeof useConsultantChat>;
