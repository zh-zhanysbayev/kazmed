import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  formatKzt,
  formatTime,
  MAX_STAFF_NOTE,
  staffApi,
  STAFF_STATUSES,
  type ApiResult,
  type RequestCard,
  type StaffStatus,
} from "@/lib/staff-api";
import { ERROR_TEXT, EVENT_LABEL, METHOD_LABEL, SOURCE_LABEL, STATUS_ACTION, STATUS_LABEL, staffText as T } from "@/lib/staff-texts";
import { StatusBadge } from "./StatusBadge";

interface Props {
  publicId: string;
  onBack: () => void;
  onExpired: () => void;
  onMessage: (text: string) => void;
}

const textarea =
  "min-h-24 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-base shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

/** «new → in_progress» из журнала показывается словами */
function describeEvent(type: string, note: string | null): string {
  if (type === "status_changed" && note) {
    return note
      .split(" → ")
      .map((part) => STATUS_LABEL[part] ?? part)
      .join(" → ");
  }
  return note ?? "";
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-medium break-words whitespace-pre-wrap">{children}</dd>
    </div>
  );
}

export function RequestCardView({ publicId, onBack, onExpired, onMessage }: Props) {
  const [card, setCard] = useState<RequestCard | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);

  const load = useCallback(async () => {
    const result = await staffApi.card(publicId);
    if (!result.ok) {
      if (result.status === 401) return onExpired();
      setFailed(true);
      return;
    }
    setFailed(false);
    setCard(result.data);
  }, [publicId, onExpired]);

  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (card && !failed) headingRef.current?.focus();
    // Фокус на заголовок один раз, когда карточка открылась
  }, [card === null]);

  /** Общий разбор ответа на изменение: 401 — выход, иначе сообщение */
  async function mutate<R>(action: () => Promise<ApiResult<R>>, okText: string, failText: string): Promise<boolean> {
    setBusy(true);
    const result = await action();
    setBusy(false);
    if (result.ok) {
      onMessage(okText);
      await load();
      return true;
    }
    if (result.status === 401) {
      onExpired();
    } else if (result.status === 409) {
      onMessage(T.statusConflict);
      await load();
    } else {
      onMessage(`${failText}: ${ERROR_TEXT[result.error] ?? result.error}`);
    }
    return false;
  }

  async function submitNote(event: FormEvent) {
    event.preventDefault();
    const text = note.trim();
    if (text === "" || text.length > MAX_STAFF_NOTE) {
      setNoteError(T.noteEmpty);
      noteRef.current?.focus();
      return;
    }
    setNoteError("");
    if (await mutate(() => staffApi.addNote(publicId, text), T.noteSaved, T.noteFailed)) setNote("");
  }

  const r = card?.request;

  return (
    <section aria-labelledby="staff-card-title">
      <Button variant="ghost" onClick={onBack} className="mb-3 -ml-2">
        <ArrowLeft aria-hidden="true" />
        {T.backToList}
      </Button>
      <h2 id="staff-card-title" ref={headingRef} tabIndex={-1} className="mb-1 flex flex-wrap items-center gap-3 text-xl font-semibold outline-none">
        <span className="font-mono">{T.cardTitle(publicId)}</span>
        {r && <StatusBadge status={r.status} />}
        {r?.source === "smoke" && <span className="rounded-md border px-2 py-0.5 text-sm font-medium">{T.testBadge}</span>}
      </h2>

      {failed && (
        <p role="alert" className="my-3 font-medium text-destructive">
          {T.loadFailed}
        </p>
      )}
      {!card && !failed && <p className="text-muted-foreground">{T.loading}</p>}

      {card && r && (
        <div className="mt-4 flex flex-col gap-6">
          <dl className="grid gap-x-8 gap-y-3 rounded-lg border bg-card p-4 text-card-foreground sm:grid-cols-2">
            <Field label={T.created}>{formatTime(r.created_at)}</Field>
            <Field label={T.priorityLabel}>{T.priority(r.priority)}</Field>
            <Field label={T.contactMethod}>{METHOD_LABEL[r.contact_method] ?? r.contact_method}</Field>
            <Field label={T.contact}>{r.contact_value}</Field>
            <Field label={T.name}>{r.name ?? T.noName}</Field>
            <Field label={T.source}>{SOURCE_LABEL[r.source] ?? r.source}</Field>
            <Field label={T.language}>
              {r.lang.toUpperCase()} · {r.currency}
            </Field>
            <Field label={T.consent}>
              {formatTime(r.consent_at)} · {r.consent_version}
            </Field>
            <div className="sm:col-span-2">
              <Field label={T.note}>{r.note ?? T.noNote}</Field>
            </div>
          </dl>

          <div>
            <h3 className="mb-2 text-lg font-semibold">{T.context}</h3>
            {r.context.length === 0 ? (
              <p className="text-muted-foreground">{T.noContext}</p>
            ) : (
              <ol className="list-decimal pl-6">
                {r.context.map((question, index) => (
                  <li key={index} className="break-words whitespace-pre-wrap">
                    {question}
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div>
            <h3 className="mb-2 text-lg font-semibold">{T.items}</h3>
            {card.items.length === 0 ? (
              <p className="text-muted-foreground">{T.noItems}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">{T.items}</caption>
                  <thead>
                    <tr className="border-b">
                      <th scope="col" className="py-2 pr-3 font-medium">
                        {T.itemName}
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        {T.itemQty}
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        {T.itemPrice}
                      </th>
                      <th scope="col" className="py-2 pl-3 text-right font-medium">
                        {T.itemSum}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {card.items.map((item, index) => (
                      <tr key={index} className="border-b">
                        <td className="py-2 pr-3 break-words">{item.name}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{item.qty}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatKzt(item.unit_price_kzt)}</td>
                        <td className="py-2 pl-3 text-right tabular-nums">{formatKzt(item.line_total_kzt)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row" colSpan={3} className="py-2 pr-3 text-right font-semibold">
                        {T.totalSum}
                      </th>
                      <td className="py-2 pl-3 text-right font-semibold tabular-nums">{formatKzt(card.total_kzt)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          <div>
            <h3 className="mb-2 text-lg font-semibold">{T.changeStatus}</h3>
            <div className="flex flex-wrap gap-2">
              {STAFF_STATUSES.filter((value: StaffStatus) => value !== r.status).map((value) => (
                <Button
                  key={value}
                  variant={value === "rejected" ? "destructive" : "outline"}
                  disabled={busy}
                  onClick={() => void mutate(() => staffApi.setStatus(publicId, value), T.statusChanged, T.statusFailed)}
                >
                  {STATUS_ACTION[value]}
                </Button>
              ))}
            </div>
          </div>

          <form onSubmit={(event) => void submitNote(event)} noValidate>
            <label htmlFor="staff-note" className="mb-1.5 block text-lg font-semibold">
              {T.noteLabel}
            </label>
            <textarea
              id="staff-note"
              ref={noteRef}
              value={note}
              maxLength={MAX_STAFF_NOTE}
              onChange={(event) => setNote(event.target.value)}
              aria-invalid={noteError !== ""}
              aria-describedby="staff-note-hint"
              className={textarea}
            />
            <p id="staff-note-hint" className="mt-1 text-sm text-muted-foreground">
              {T.noteHint(MAX_STAFF_NOTE)} · {T.noteCounter(note.length, MAX_STAFF_NOTE)}
            </p>
            {noteError && (
              <p role="alert" className="mt-1 text-sm font-medium text-destructive">
                {noteError}
              </p>
            )}
            <Button type="submit" className="mt-3" disabled={busy}>
              {T.noteAdd}
            </Button>
          </form>

          <div>
            <h3 className="mb-2 text-lg font-semibold">{T.events}</h3>
            {card.events.length === 0 ? (
              <p className="text-muted-foreground">{T.noEvents}</p>
            ) : (
              <ol className="flex flex-col gap-2">
                {card.events.map((event, index) => (
                  <li key={index} className="rounded-lg border p-3 text-sm">
                    <p className="font-medium">
                      {EVENT_LABEL[event.type] ?? event.type}
                      <span className="font-normal text-muted-foreground">
                        {" · "}
                        {formatTime(event.at)}
                        {" · "}
                        {event.actor === "system" ? T.systemActor : event.actor}
                      </span>
                    </p>
                    {event.note && <p className="mt-1 break-words whitespace-pre-wrap">{describeEvent(event.type, event.note)}</p>}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
