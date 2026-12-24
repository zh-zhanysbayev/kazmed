import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link } from "react-router";
import { Check, ChevronDown, CircleAlert, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useI18n, type Lang, type MessageKey } from "@/i18n";
import {
  MAX_QUESTION_LENGTH,
  type ChatEntry,
  type ConsultantChat,
  type ConsultCall,
  type ConsultError,
  type ConsultResult,
  type StubType,
} from "@/lib/consultant";
import { useStaffContacts, type StaffContactsState } from "@/lib/staff-contacts";
import { clearDraftAfterSubmit, loadDraft, removeDraft, saveDraft } from "@/lib/draft-storage";
import { partitionUnconfirmed, type UnconfirmedLine } from "@/data/lines";
import { recalcSavedDraft, type RecalcResult } from "@/lib/draft-recalc";
import { cardProducts, loadSeen, mergeSeen, saveSeen } from "@/lib/consult-steps";
import { useCurrency } from "@/lib/currency";
import { getProduct } from "@/data/products";
import { NextSteps } from "./ConsultNextSteps";
import { DraftRequestCard } from "./DraftRequestCard";
import { StaffRequestForm } from "./StaffRequestForm";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

const examples: MessageKey[] = ["consult.example1", "consult.example2", "consult.example3"];

const stubs: { id: StubType; label: MessageKey }[] = [
  { id: "staff", label: "consult.staff" },
  { id: "claim", label: "consult.claim" },
  { id: "corporate", label: "consult.corporate" },
];

/** Кнопки с длинными подписями переносят текст, а не обрезают его */
const wrapping = "h-auto min-h-8 max-w-full py-1.5 text-left whitespace-normal";

type Translate = ReturnType<typeof useI18n>["t"];

/** Текст про контакты персонала: образцы с пометкой, настоящие без неё, сбой — «временно недоступны» */
function contactsText(t: Translate, state: StaffContactsState): string {
  if (state.status === "loading") return t("consult.contacts.loading");
  if (state.status === "error") return t("consult.contacts.unavailable");
  const { email, whatsapp } = state.contacts;
  if (email.sample && whatsapp.sample) return t("consult.stub", { email: email.value, whatsapp: whatsapp.value });
  const shown = (item: { value: string; sample: boolean }) =>
    item.sample ? t("consult.contacts.mark", { value: item.value }) : item.value;
  return t("consult.contacts.real", { email: shown(email), whatsapp: shown(whatsapp) });
}

function errorText(t: Translate, error: ConsultError): string {
  if (error.kind === "429") return t("consult.error429", { seconds: error.seconds });
  return t(`consult.error.${error.kind}`);
}

/** Итог вызова на языке сайта из meta; summary сервера (по-русски) — только запасной вариант */
function summaryText(t: Translate, lang: Lang, call: ConsultCall): string {
  const meta = call.meta;
  if (meta?.error) return t("consult.rejected");
  if (meta?.hours) return t(`consult.hours.${meta.hours}`);
  if (meta?.total !== undefined && meta.count !== undefined) {
    return t("consult.found", { total: meta.total, count: meta.count });
  }
  if (meta?.total !== undefined && meta.lines !== undefined) {
    if (meta.display) {
      const converted = formatMoney(meta.display.total, meta.display.currency, lang);
      const total = formatMoney(meta.total, "KZT", lang);
      return t("consult.totalConverted", { total, converted, lines: meta.lines });
    }
    return t("consult.totalSummary", { total: formatMoney(meta.total, "KZT", lang), lines: meta.lines });
  }
  return call.summary;
}

/** Подсказка и примеры: при пустом чате и по кнопке «Помощь» */
function Intro({ onExample, disabled }: { onExample: (text: string) => void; disabled: boolean }) {
  const { t } = useI18n();
  return (
    <div className="space-y-3">
      <p className="text-muted-foreground">{t("consult.hint")}</p>
      <h3 className="font-medium">{t("consult.examples")}</h3>
      <div className="flex flex-col items-start gap-2">
        {examples.map((key) => (
          <Button
            key={key}
            type="button"
            variant="outline"
            size="sm"
            className={wrapping}
            disabled={disabled}
            onClick={() => onExample(t(key))}
          >
            {t(key)}
          </Button>
        ))}
      </div>
    </div>
  );
}

function CallLog({ result }: { result: ConsultResult }) {
  const { t, lang } = useI18n();
  return (
    <details open data-call-log="" className="group rounded-lg border">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-3 py-2 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        {t("consult.log")}
        <ChevronDown className="size-5 shrink-0 group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-3 border-t px-3 py-3">
        {result.calls.length === 0 ? (
          <p>{t("consult.noCalls")}</p>
        ) : (
          <ol className="space-y-3">
            {result.calls.map((call, index) => (
              <li key={index} className="space-y-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-mono font-semibold break-all">
                    {index + 1}. {call.name}
                  </span>
                  <span
                    className={cn("inline-flex items-center gap-1", call.ok ? "text-primary" : "text-destructive")}
                  >
                    {call.ok ? (
                      <Check className="size-4" aria-hidden="true" />
                    ) : (
                      <CircleAlert className="size-4" aria-hidden="true" />
                    )}
                    {t(call.ok ? "consult.ok" : "consult.failed")}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{t("consult.args")}</p>
                <pre className="rounded-lg bg-muted px-2 py-1.5 font-mono text-xs break-all whitespace-pre-wrap">
                  {typeof call.arguments === "string" ? call.arguments : JSON.stringify(call.arguments)}
                </pre>
                <p>{summaryText(t, lang, call)}</p>
                {call.meta?.demoRules && <p className="text-xs text-muted-foreground">{t("consult.demoRules")}</p>}
              </li>
            ))}
          </ol>
        )}
        <p className="text-xs break-all text-muted-foreground">
          {t("consult.time", { ms: result.ms })} · {t("consult.model", { model: result.model })}
        </p>
      </div>
    </details>
  );
}

/** Последний удачный prepare_request с черновиком: по нему под ответом строится карточка */
function lastDraft(result: ConsultResult) {
  for (let index = result.calls.length - 1; index >= 0; index--) {
    const call = result.calls[index];
    if (call.name === "prepare_request" && call.ok && call.meta?.draft?.status === "draft_needs_human_confirmation") {
      return call.meta.draft;
    }
  }
  return undefined;
}

function Entry({
  entry,
  onExample,
  disabled,
  onCalculate,
  onFollowUp,
  onAnother,
  onNavigate,
  onDismissDraft,
  onStoredChange,
  sentPublicId,
  onSent,
  questions,
  contacts,
}: {
  entry: ChatEntry;
  onExample: (text: string) => void;
  disabled: boolean;
  onCalculate: (question: string) => void;
  onFollowUp: () => void;
  onAnother: () => void;
  onNavigate: () => void;
  onDismissDraft: (id: number) => void;
  onStoredChange: () => void;
  /** Номер уже отправленной заявки из карточки ("" — номер неизвестен): состояние живёт выше окна и переживает его закрытие */
  sentPublicId: string | null;
  onSent: (id: number, publicId: string) => void;
  /** Вопросы посетителя консультанту: до трёх последних уходят вместе с запросом персоналу */
  questions: string[];
  contacts: StaffContactsState;
}) {
  const { t } = useI18n();

  if (entry.type === "help") return <Intro onExample={onExample} disabled={disabled} />;
  if (entry.type === "stub") {
    const label = stubs.find((stub) => stub.id === entry.stub)!.label;
    return (
      <div data-stub="" className="rounded-lg border bg-muted px-3 py-2">
        <p className="font-medium">{t(label)}</p>
        <p data-contacts={contacts.status}>{contactsText(t, contacts)}</p>
        {entry.stub === "staff" && (
          <StaffRequestForm
            source="consultant"
            questions={questions}
            className="mt-2"
            onSubmitted={({ items: sent }) => {
              if (clearDraftAfterSubmit(sent, false)) onStoredChange();
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p className="ml-auto w-fit max-w-[85%] rounded-lg bg-accent px-3 py-2 break-words whitespace-pre-wrap">
        <span className="sr-only">{t("consult.input")}: </span>
        {entry.question}
      </p>
      {entry.result && (
        <>
          <p data-answer="" className="break-words whitespace-pre-wrap">
            <span className="sr-only">{t("consult.answer")}: </span>
            {entry.result.answer}
          </p>
          <NextSteps
            products={cardProducts(entry.result.products)}
            disabled={disabled}
            onCalculate={onCalculate}
            onFollowUp={onFollowUp}
            onAnother={onAnother}
            onNavigate={onNavigate}
          />
          {!entry.draftDismissed && lastDraft(entry.result) && (
            <DraftRequestCard
              draft={lastDraft(entry.result)!}
              questions={questions}
              onDelete={() => onDismissDraft(entry.id)}
              onStoredChange={onStoredChange}
              initialSentPublicId={sentPublicId}
              onSent={(publicId) => onSent(entry.id, publicId)}
            />
          )}
          <CallLog result={entry.result} />
        </>
      )}
      {entry.error && (
        <p data-error="" className="flex gap-2 rounded-lg border border-destructive px-3 py-2">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
          <span>{errorText(t, entry.error)}</span>
        </p>
      )}
      {entry.cancelled && <p className="text-muted-foreground">{t("consult.cancelled")}</p>}
    </div>
  );
}

/** Что озвучить экранному читалке о последней записи (сам журнал целиком не читается) */
function announcement(t: Translate, entry: ChatEntry | undefined, contacts: StaffContactsState): string {
  if (!entry) return "";
  if (entry.type === "stub") return contactsText(t, contacts);
  if (entry.type === "help") return t("consult.hint");
  if (entry.result) return entry.result.answer;
  if (entry.error) return errorText(t, entry.error);
  return entry.cancelled ? t("consult.cancelled") : "";
}

export function ConsultantWindow({ chat, onClose }: { chat: ConsultantChat; onClose: () => void }) {
  const { t, l, lang } = useI18n();
  const { currency } = useCurrency();
  const { entries, draft, setDraft, pending, ask, cancel, clear, addStub, addHelp, dismissDraft, sent, markSent } = chat;
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const last = entries.at(-1);
  const contacts = useStaffContacts(entries.some((entry) => entry.type === "stub"));
  const [seen, setSeen] = useState<string[]>(loadSeen);
  // «Мой черновик»: кнопка видна, пока в этом браузере есть непросроченный сохранённый черновик
  const [hasStored, setHasStored] = useState(() => loadDraft() !== null);
  const [mine, setMine] = useState<
    { status: "loading" } | { status: "error" } | { status: "ready"; result: RecalcResult; previousTotal: number; unconfirmed: UnconfirmedLine[] } | null
  >(null);
  const canSend = !pending && draft.trim() !== "" && draft.length <= MAX_QUESTION_LENGTH;

  // Новая запись и пришедший ответ: показать начало последней записи, дальше прокрутит сам читающий
  const answered = last?.type === "question" && Boolean(last.result || last.error || last.cancelled);
  useEffect(() => {
    const box = scrollRef.current;
    const element = box?.querySelector<HTMLElement>("[data-entry]:last-of-type");
    if (!box || !element) return;
    box.scrollTop += element.getBoundingClientRect().top - box.getBoundingClientRect().top - 12;
  }, [last?.id, answered]);

  function send(event?: FormEvent) {
    event?.preventDefault();
    if (!canSend) return;
    // Кнопка «Спросить» сейчас заблокируется: фокус не должен пропасть из окна
    inputRef.current?.focus();
    void ask(draft, lang, currency);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  }

  function fill(text: string) {
    setDraft(text);
    inputRef.current?.focus();
  }

  /** «Другой вопрос»: запомнить товары беседы, очистить её; окно остаётся */
  function another() {
    const ids = entries.flatMap((entry) => (entry.type === "question" ? (entry.result?.products ?? []) : []));
    const next = mergeSeen(seen, ids);
    setSeen(next);
    saveSeen(next);
    clear();
    inputRef.current?.focus();
  }

  function clearSeen() {
    setSeen([]);
    saveSeen([]);
    inputRef.current?.focus();
  }

  function refreshStored() {
    setHasStored(loadDraft() !== null);
  }

  /** «Мой черновик»: пересчёт по текущим ценам и правилам на сервере, затем карточка */
  async function openMyDraft() {
    const stored = loadDraft();
    setHasStored(stored !== null);
    if (!stored) {
      setMine(null);
      return;
    }
    setMine({ status: "loading" });
    // V2а: строки с исчезнувшим вариантом на сервер не уходят и в итог не входят: их показывает карточка, оформление заблокировано
    const { ok, unconfirmed } = partitionUnconfirmed(stored.items.map(({ id, variantId, quantity }) => ({ productId: id, variantId, quantity })));
    const okItems = ok.map(({ productId, variantId, quantity }) => ({ id: productId, variantId, quantity }));
    const result = okItems.length > 0 ? await recalcSavedDraft(okItems, stored.zone) : { lines: [], draft: null };
    setMine(result ? { status: "ready", result, previousTotal: stored.total_seen, unconfirmed } : { status: "error" });
  }

  /** Удаляет из сохранённого черновика строку, требующую подтверждения (явное действие посетителя) */
  function removeUnconfirmed(line: UnconfirmedLine["line"]) {
    const stored = loadDraft();
    if (!stored) return;
    const rest = stored.items.filter((item) => !(item.id === line.productId && item.variantId === line.variantId));
    if (rest.length === 0) removeDraft();
    else saveDraft({ items: rest, zone: stored.zone, total: stored.total_seen }, Date.parse(stored.saved_at));
    void openMyDraft();
    refreshStored();
  }

  function calculate(question: string) {
    inputRef.current?.focus();
    void ask(question, lang, currency);
  }

  const seenProducts = seen.flatMap((id) => getProduct(id) ?? []);

  return (
    <>
      <SheetHeader className="border-b pr-14">
        <SheetTitle className="text-lg">{t("consult.title")}</SheetTitle>
        <SheetDescription className="sr-only">{t("consult.hint")}</SheetDescription>
      </SheetHeader>

      <div ref={scrollRef} data-chat="" className="min-h-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto p-4">
        {entries.length === 0 && <Intro onExample={fill} disabled={pending} />}
        {entries.map((entry) => (
          <div key={entry.id} data-entry="">
            <Entry
              entry={entry}
              onExample={fill}
              disabled={pending}
              onCalculate={calculate}
              onFollowUp={() => inputRef.current?.focus()}
              onAnother={another}
              onNavigate={onClose}
              onDismissDraft={dismissDraft}
              onStoredChange={refreshStored}
              sentPublicId={sent[entry.id] ?? null}
              onSent={markSent}
              questions={entries.flatMap((item) => (item.type === "question" ? [item.question] : [])).slice(-3)}
              contacts={contacts}
            />
          </div>
        ))}
        {mine && (
          <div data-my-draft="" aria-live="polite">
            {mine.status === "loading" && (
              <p className="flex items-center gap-2 text-muted-foreground">
                <LoaderCircle className="size-5 shrink-0 text-primary motion-safe:animate-spin" aria-hidden="true" />
                {t("draft.loading")}
              </p>
            )}
            {mine.status === "error" && (
              <p data-error="" className="flex gap-2 rounded-lg border border-destructive px-3 py-2">
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
                <span>{t("draft.recalcFailed")}</span>
              </p>
            )}
            {mine.status === "ready" && (
              <DraftRequestCard
                draft={mine.result.draft}
                rejected={mine.result.lines.filter((line) => line.status !== "ok")}
                previousTotal={mine.previousTotal}
                questions={entries.flatMap((item) => (item.type === "question" ? [item.question] : [])).slice(-3)}
                onDelete={() => setMine(null)}
                onStoredChange={refreshStored}
                unconfirmed={mine.unconfirmed}
                onRemoveUnconfirmed={removeUnconfirmed}
              />
            )}
          </div>
        )}
        <div aria-live="polite">
          {pending && (
            <p data-pending="" className="flex items-center gap-2 text-muted-foreground">
              <LoaderCircle className="size-5 shrink-0 text-primary motion-safe:animate-spin" aria-hidden="true" />
              {t("consult.pending")}
            </p>
          )}
        </div>
        <p role="status" aria-live="polite" className="sr-only">
          {announcement(t, last, contacts)}
        </p>
      </div>

      <div className="space-y-3 border-t p-4">
        <div role="group" aria-label={t("consult.quick")} className="flex flex-wrap gap-2">
          {stubs.map((stub) => (
            <Button
              key={stub.id}
              type="button"
              variant="secondary"
              size="sm"
              className={wrapping}
              onClick={() => addStub(stub.id)}
            >
              {t(stub.label)}
            </Button>
          ))}
          <Button type="button" variant="secondary" size="sm" className={wrapping} onClick={addHelp}>
            {t("consult.help")}
          </Button>
          {hasStored && (
            <Button type="button" variant="secondary" size="sm" className={wrapping} data-my-draft-button="" onClick={() => void openMyDraft()}>
              {t("draft.mine")}
            </Button>
          )}
        </div>

        {seenProducts.length > 0 && (
          <section data-seen="" aria-label={t("consult.seen")} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium">{t("consult.seen")}</h3>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={t("consult.seenClearAria")}
                onClick={clearSeen}
              >
                {t("consult.seenClear")}
              </Button>
            </div>
            <ul className="flex flex-wrap gap-1.5">
              {seenProducts.map((product) => (
                <li key={product.id}>
                  <Link
                    to={`/product/${product.id}`}
                    onClick={onClose}
                    className="inline-block max-w-full rounded-full border px-2.5 py-1 text-xs break-words hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {l(product.name)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p data-memory-note="" className="text-xs text-muted-foreground">
          {t("consult.memoryNote")}
        </p>

        <form onSubmit={send} className="space-y-2">
          <textarea
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            rows={3}
            maxLength={MAX_QUESTION_LENGTH}
            // readOnly, а не disabled: фокус остаётся в окне
            readOnly={pending}
            aria-disabled={pending}
            aria-label={t("consult.input")}
            aria-describedby="consultant-counter"
            placeholder={t("consult.placeholder")}
            className="block w-full resize-none rounded-lg border border-input bg-transparent px-2.5 py-2 text-base shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-disabled:opacity-50 md:text-sm dark:bg-input/30"
          />
          <div className="flex flex-wrap items-center gap-2">
            <span id="consultant-counter" className="mr-auto text-xs text-muted-foreground tabular-nums">
              {draft.length} / {MAX_QUESTION_LENGTH}
            </span>
            {entries.length > 0 && (
              // «Новый разговор»: стирает реплики, карточки, историю и поле ввода, прерывает идущий запрос; на сервер ничего не шлёт,
              // сохранённый в браузере черновик заявки не трогает
              <Button
                type="button"
                variant="ghost"
                className="h-10 min-w-10"
                data-new-chat=""
                aria-label={t("consult.newChatAria")}
                onClick={() => {
                  clear();
                  inputRef.current?.focus();
                }}
              >
                {t("consult.newChat")}
              </Button>
            )}
            {pending && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  cancel();
                  inputRef.current?.focus();
                }}
              >
                {t("consult.cancel")}
              </Button>
            )}
            <Button type="submit" disabled={!canSend}>
              {t("consult.ask")}
            </Button>
          </div>
        </form>
      </div>
    </>
  );
}
