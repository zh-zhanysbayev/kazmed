import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Check, CircleAlert, LoaderCircle, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useI18n, type MessageKey } from "@/i18n";
import { useCurrency } from "@/lib/currency";
import {
  CONSENT_VERSION,
  CONTACT_METHODS,
  MAX_CONTACT,
  MAX_ITEMS,
  MAX_NAME,
  MAX_NOTE,
  normalizeContact,
  type ContactMethod,
  type RequestSource,
} from "@/lib/request-rules";
import { cn } from "@/lib/utils";

export interface RequestItem {
  productId: string;
  /** Вариант строки (V2а). Нет поля = `default`: тело запроса прежнее */
  variantId?: string;
  qty: number;
}

type Field = "contact_method" | "contact_value" | "name" | "note" | "consent" | "items";
type Errors = Partial<Record<Field, string>>;
type Status = "idle" | "sending" | "sent";

const methodLabel: Record<ContactMethod, MessageKey> = {
  phone: "request.method.phone",
  whatsapp: "request.method.whatsapp",
  telegram: "request.method.telegram",
  email: "request.method.email",
};
const methodHint: Record<ContactMethod, MessageKey> = {
  phone: "request.method.phone.hint",
  whatsapp: "request.method.whatsapp.hint",
  telegram: "request.method.telegram.hint",
  email: "request.method.email.hint",
};
const contactLabel: Record<ContactMethod, MessageKey> = {
  phone: "request.contact.phone",
  whatsapp: "request.contact.whatsapp",
  telegram: "request.contact.telegram",
  email: "request.contact.email",
};
const FIELD_ORDER: Field[] = ["contact_method", "contact_value", "name", "note", "consent", "items"];

const textarea =
  "min-h-20 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-base shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30";

/**
 * Кнопка «Связаться с персоналом» и окно с формой. Запрос создаёт только эта форма (действие человека).
 * Проверка в форме нужна для удобства; окончательно данные проверяет сервер (worker/request.ts).
 */
export function StaffRequestForm({
  source,
  items = [],
  questions = [],
  triggerLabel,
  className,
  onSubmitted,
  onSuccessClosed,
}: {
  source: Exclude<RequestSource, "smoke">;
  /** Позиции списка запроса: уходят только id и количество, цену и название берёт сервер */
  items?: RequestItem[];
  /** Вопросы посетителя консультанту; уходят до трёх последних */
  questions?: string[];
  /** Подпись кнопки, открывающей форму (по умолчанию «Связаться с персоналом») */
  triggerLabel?: MessageKey;
  className?: string;
  /** Один раз после успешного ответа сервера: отправленные позиции (id и количество, как в форме) и номер заявки */
  onSubmitted?: (info: { items: { id: string; variantId?: string; quantity: number }[]; publicId?: string }) => void;
  /** Один раз, когда окно успеха закрыто после успешной отправки (не вызывается при закрытии без отправки) */
  onSuccessClosed?: () => void;
}) {
  const { t, lang } = useI18n();
  const { currency } = useCurrency();
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<ContactMethod>("phone");
  const [contact, setContact] = useState("");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);
  const [trap, setTrap] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [publicId, setPublicId] = useState("");
  const resultRef = useRef<HTMLDivElement>(null);
  const id = (field: string) => `${uid}-${field}`;

  // После успеха фокус на результат: экранный читалке он озвучится как статус
  useEffect(() => {
    if (status === "sent") resultRef.current?.focus();
  }, [status]);

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) return;
    // Закрытие после успеха: форма готова к новому запросу; при неудаче введённое остаётся
    if (status === "sent") {
      setStatus("idle");
      setPublicId("");
      setContact("");
      setName("");
      setNote("");
      setConsent(false);
      try {
        onSuccessClosed?.();
      } catch {
        // сбой обратного вызова не должен испортить закрытие окна
      }
    }
    setErrors({});
    setFormError("");
  }

  function messageFor(field: Field, code: string): string {
    if (code === "required") return t("request.error.required");
    if (code === "too_long") return t("request.error.tooLong", { max: field === "note" ? MAX_NOTE : field === "name" ? MAX_NAME : MAX_CONTACT });
    if (code === "consent_required") return t("request.error.consent");
    if (code === "too_many_items") return t("request.error.tooManyItems");
    if (field === "items") return t("request.error.items");
    if (field === "contact_value") {
      return t(method === "telegram" ? "request.error.telegram" : method === "email" ? "request.error.email" : "request.error.phone");
    }
    return t("request.error.generic");
  }

  function validate(): Errors {
    const found: Errors = {};
    if (contact.trim() === "") found.contact_value = t("request.error.required");
    else if (contact.length > MAX_CONTACT) found.contact_value = messageFor("contact_value", "too_long");
    else if (normalizeContact(method, contact) === null) found.contact_value = messageFor("contact_value", "invalid_value");
    if (name.trim().length > MAX_NAME) found.name = messageFor("name", "too_long");
    if (note.trim().length > MAX_NOTE) found.note = messageFor("note", "too_long");
    if (!consent) found.consent = t("request.error.consent");
    if (items.length > MAX_ITEMS) found.items = t("request.error.tooManyItems");
    return found;
  }

  function focusFirst(found: Errors) {
    const first = FIELD_ORDER.find((field) => found[field]);
    if (!first) return;
    const target = first === "contact_method" || first === "items" ? "contact_value" : first;
    document.getElementById(id(target))?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (status === "sending") return;
    setFormError("");
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirst(found);
      return;
    }
    setStatus("sending");
    try {
      const response = await fetch("/api/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactMethod: method,
          contactValue: contact.trim(),
          name: name.trim() || undefined,
          note: note.trim() || undefined,
          lang,
          currency,
          source,
          consent: true,
          consentVersion: CONSENT_VERSION,
          website: trap,
          items: items.map((item) => ({ productId: item.productId, ...(item.variantId !== undefined ? { variantId: item.variantId } : {}), qty: item.qty })),
          context: questions.slice(-3),
        }),
        signal: AbortSignal.timeout(15_000),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; public_id?: unknown; error?: string; field?: string } | null;
      if (response.ok && data?.ok === true && typeof data.public_id === "string") {
        setPublicId(data.public_id);
        setStatus("sent");
        try {
          onSubmitted?.({
            items: items.map((item) => ({ id: item.productId, ...(item.variantId !== undefined ? { variantId: item.variantId } : {}), quantity: item.qty })),
            publicId: data.public_id,
          });
        } catch {
          // сбой обратного вызова не должен испортить показ успеха
        }
        return;
      }
      setStatus("idle");
      if (response.status === 400 && data?.field && FIELD_ORDER.includes(data.field as Field)) {
        const next: Errors = { [data.field as Field]: messageFor(data.field as Field, data.error ?? "") };
        setErrors(next);
        focusFirst(next);
      } else if (response.status === 429 || response.status === 503) {
        setFormError(t(`request.error.${data?.error === "daily_limit" ? "daily_limit" : response.status === 429 ? "rate_limited" : "db_unavailable"}`));
      } else {
        setFormError(t("request.error.generic"));
      }
    } catch {
      setStatus("idle");
      setFormError(t("request.error.network"));
    }
  }

  const fieldError = (field: Field) =>
    errors[field] && (
      <p id={id(`${field}-error`)} className="flex gap-1.5 text-sm text-destructive">
        <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {errors[field]}
      </p>
    );
  const invalid = (field: Field) => (errors[field] ? { "aria-invalid": true, "aria-describedby": id(`${field}-error`) } : {});

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" variant="secondary" size="sm" className={cn("h-auto min-h-8 max-w-full py-1.5 text-left whitespace-normal", className)}>
          <MessageSquareText aria-hidden="true" />
          {t(triggerLabel ?? "request.button")}
        </Button>
      </DialogTrigger>
      <DialogContent aria-label={t("request.title")}>
        <DialogHeader>
          <DialogTitle>{t("request.title")}</DialogTitle>
          <DialogDescription>{t("request.description")}</DialogDescription>
        </DialogHeader>

        {status === "sent" ? (
          <div className="space-y-4">
            <div ref={resultRef} tabIndex={-1} role="status" aria-live="polite" className="space-y-2 rounded-lg border border-primary/40 bg-muted px-3 py-3 outline-none">
              <p className="flex gap-2 font-medium">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                {t("request.done")}
              </p>
              <p data-public-id="">{t("request.number", { id: publicId })}</p>
            </div>
            <Button type="button" onClick={() => onOpenChange(false)}>
              {t("common.close")}
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4">
            <fieldset className="space-y-2" id={id("contact_method")}>
              <legend className="mb-1 font-medium">{t("request.method")}</legend>
              {CONTACT_METHODS.map((item) => (
                <label key={item} className={cn("flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2", method === item && "border-primary bg-accent")}>
                  <input
                    type="radio"
                    name={id("method")}
                    value={item}
                    checked={method === item}
                    onChange={() => {
                      setMethod(item);
                      setErrors((current) => ({ ...current, contact_value: undefined }));
                    }}
                    className="mt-1 size-4 accent-[var(--primary)]"
                  />
                  <span>
                    <span className="block font-medium">{t(methodLabel[item])}</span>
                    <span className="block text-muted-foreground">{t(methodHint[item])}</span>
                  </span>
                </label>
              ))}
            </fieldset>

            <div className="space-y-1.5">
              <label htmlFor={id("contact_value")} className="font-medium">
                {t(contactLabel[method])}
              </label>
              <Input
                id={id("contact_value")}
                name="contact"
                type={method === "email" ? "email" : "text"}
                inputMode={method === "email" ? "email" : method === "telegram" ? "text" : "tel"}
                autoComplete={method === "email" ? "email" : method === "telegram" ? "off" : "tel"}
                value={contact}
                onChange={(event) => setContact(event.target.value)}
                maxLength={MAX_CONTACT + 20}
                {...invalid("contact_value")}
              />
              {fieldError("contact_value")}
            </div>

            <div className="space-y-1.5">
              <label htmlFor={id("name")} className="font-medium">
                {t("request.name")}
              </label>
              <Input id={id("name")} name="name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} {...invalid("name")} />
              {fieldError("name")}
            </div>

            <div className="space-y-1.5">
              <label htmlFor={id("note")} className="font-medium">
                {t("request.note")}
              </label>
              <textarea id={id("note")} name="note" className={textarea} value={note} onChange={(event) => setNote(event.target.value)} {...invalid("note")} />
              <p className={cn("text-right text-xs", note.length > MAX_NOTE ? "text-destructive" : "text-muted-foreground")}>
                {t("request.noteCount", { count: note.length, max: MAX_NOTE })}
              </p>
              {fieldError("note")}
            </div>

            {/* Скрытое поле-ловушка для ботов: человек его не видит, читалка и Tab его пропускают */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label>
                Website
                <input type="text" name="website" tabIndex={-1} autoComplete="off" value={trap} onChange={(event) => setTrap(event.target.value)} />
              </label>
            </div>

            {items.length > 0 && <p className="text-muted-foreground">{t("request.items", { count: items.length })}</p>}
            {errors.items && fieldError("items")}
            {questions.length > 0 && <p className="text-muted-foreground">{t("request.context")}</p>}

            <div className="space-y-1.5">
              <label className="flex cursor-pointer items-start gap-2">
                <input
                  id={id("consent")}
                  type="checkbox"
                  checked={consent}
                  onChange={(event) => setConsent(event.target.checked)}
                  className="mt-1 size-4 accent-[var(--primary)]"
                  {...invalid("consent")}
                />
                <span>{t("request.consent")}</span>
              </label>
              {fieldError("consent")}
            </div>

            {formError && (
              <p role="alert" className="flex gap-2 rounded-lg border border-destructive px-3 py-2">
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
                {formError}
              </p>
            )}

            <Button type="submit" disabled={status === "sending"} aria-busy={status === "sending"}>
              {status === "sending" && <LoaderCircle className="motion-safe:animate-spin" aria-hidden="true" />}
              {status === "sending" ? t("request.sending") : t("request.send")}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
