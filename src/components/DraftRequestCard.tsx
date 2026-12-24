import { useState } from "react";
import { Check, CircleCheck, ClipboardList, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formQuantity, type DraftCardData, type OrderUnit, type RecalcLine } from "@/data/order-rules";
import { getProduct } from "@/data/products";
import { getVariant } from "@/data/variant-lookup";
import type { UnconfirmedLine } from "@/data/lines";
import { useI18n } from "@/i18n";
import { clearDraftAfterSubmit, removeDraft, saveDraft } from "@/lib/draft-storage";
import { formatMoney } from "@/lib/format";
import { StaffRequestForm } from "./StaffRequestForm";

/**
 * Карточка черновика заявки под ответом консультанта (проход 6.5). Данные готовит код (prepare_request), модель их не пишет.
 * «Оформить заявку» открывает форму заявки с позициями; заявку отправляет только кнопка формы.
 * «Сохранить в черновики» кладёт в браузер только товары и количества (src/lib/draft-storage.ts), «Удалить» убирает
 * и сохранённый черновик, и карточку. Сама карточка ничего не отправляет на сервер.
 * Та же карточка показывает пересчитанный сохранённый черновик («Мой черновик»): строки, которые больше не проходят
 * правила (`rejected`), видны с причиной и в форму не передаются; `previousTotal` даёт строку «Было … стало …».
 * Проход 6.5е: после успешной отправки карточка переходит в состояние «отправлена» (`sentPublicId`, только в памяти страницы):
 * вместо «ещё не отправлена» заметная строка с номером, «Оформить заявку» и «Сохранить в черновики» отключены, «Удалить» работает.
 */

/** Вид карточки по состоянию «отправлена»: чистая функция, чтобы выбор кнопок и надписи проверялся без DOM */
export function draftCardView(sentPublicId: string | null, hasDraft: boolean, unconfirmedCount = 0) {
  const sent = sentPublicId !== null;
  // Строки, требующие подтверждения (V2а), блокируют отправку и сохранение, пока их не удалят
  const blocked = unconfirmedCount > 0;
  return {
    sent,
    showNotSent: !sent,
    confirmDisabled: sent || !hasDraft || blocked,
    saveDisabled: sent || !hasDraft || blocked,
    deleteDisabled: false,
  };
}

export function DraftRequestCard({
  draft,
  rejected = [],
  previousTotal,
  questions,
  onDelete,
  onStoredChange,
  initialSentPublicId = null,
  onSent,
  unconfirmed = [],
  onRemoveUnconfirmed,
}: {
  /** null: допустимых позиций нет (после пересчёта) */
  draft: DraftCardData | null;
  rejected?: RecalcLine[];
  /** Итог, который видел посетитель при сохранении */
  previousTotal?: number;
  questions: string[];
  onDelete: () => void;
  /** Сохранённый черновик появился или исчез: окно обновляет кнопку «Мой черновик» */
  onStoredChange?: () => void;
  /** Только для проверок серверным рендером: карточка сразу в состоянии «отправлена» ("" = номер неизвестен) */
  initialSentPublicId?: string | null;
  /** Заявка отправлена: окно запоминает номер выше карточки, чтобы после закрытия и открытия окна карточка осталась «отправлена» */
  onSent?: (publicId: string) => void;
  /** Строки сохранённого черновика, чей вариант исчез из каталога (V2а): не в итоге, оформление заблокировано, пока их не удалят */
  unconfirmed?: UnconfirmedLine[];
  onRemoveUnconfirmed?: (line: UnconfirmedLine["line"]) => void;
}) {
  const { t, lang } = useI18n();
  const [saveState, setSaveState] = useState<"idle" | "saved" | "failed">("idle");
  const [seenTotal, setSeenTotal] = useState(previousTotal);
  const [sentPublicId, setSentPublicId] = useState<string | null>(initialSentPublicId);
  const view = draftCardView(sentPublicId, Boolean(draft), unconfirmed.length);
  const money = (value: number) => formatMoney(value, "KZT", lang);
  const unit = (value: OrderUnit) => t(`draft.unit.${value}`);
  const name = (id: string, variantId?: string) => {
    const product = getProduct(id);
    const base = product?.name[lang] ?? id;
    // Подпись варианта после названия только у варианта, отличного от default (V2а)
    const label = product && variantId && variantId !== "default" ? getVariant(product, variantId)?.label?.[lang] : undefined;
    return label ? `${base} (${label})` : base;
  };
  const zone = t(`draft.zone.${draft?.zone ?? "city"}`);

  // Форма и база хранят количество в упаковках каталога: штуки шприцов переводятся в упаковки по 100 шт.
  const items = draft?.items ?? [];
  const formItems = items.map((item) => ({
    productId: item.id,
    ...(item.variantId !== undefined ? { variantId: item.variantId } : {}),
    qty: formQuantity(item.id, item.quantity, item.variantId),
  }));

  function save() {
    if (!draft || view.sent) return;
    const ok = saveDraft({
      items: draft.items.map(({ id, variantId, quantity }) => ({ id, ...(variantId !== undefined ? { variantId } : {}), quantity })),
      zone: draft.zoneAssumed ? null : draft.zone,
      total: draft.total,
    });
    setSaveState(ok ? "saved" : "failed");
    // «Было … стало …» относится к прошлому сохранению: после нового его больше нет
    if (ok) {
      setSeenTotal(undefined);
      onStoredChange?.();
    }
  }

  function remove() {
    removeDraft();
    onStoredChange?.();
    onDelete();
  }

  const reason = (line: RecalcLine) =>
    line.status === "product_not_found" ? t("draft.notFound", { name: name(line.id) }) : (line.message?.[lang] ?? line.status);

  return (
    <section data-draft="" aria-label={t("draft.title")} className="space-y-2 rounded-lg border border-primary/40 bg-muted px-3 py-3">
      <h3 className="flex items-center gap-2 font-medium">
        <ClipboardList className="size-4 shrink-0 text-primary" aria-hidden="true" />
        {t("draft.title")}
      </h3>
      {draft && (
        <>
          <ul className="space-y-1">
            {draft.items.map((item) => (
              <li key={item.variantId ? `${item.id}::${item.variantId}` : item.id} data-draft-item={item.id} className="break-words">
                {name(item.id, item.variantId)}: {item.quantity} {unit(item.unit)} × {money(item.price)} = {money(item.sum)}
              </li>
            ))}
          </ul>
          <p className="font-medium" data-draft-total="">
            {t("draft.total", { total: money(draft.total) })}
          </p>
          {seenTotal !== undefined && seenTotal !== draft.total && (
            <p data-draft-changed="" className="font-medium text-primary">
              {t("draft.changed", { was: money(seenTotal), now: money(draft.total) })}
            </p>
          )}
          {draft.threshold === null ? (
            <p>{t("draft.freeByProduct")}</p>
          ) : draft.shortfall > 0 ? (
            <p data-draft-shortfall="">
              {t("draft.shortfall", { zone, threshold: money(draft.threshold), amount: money(draft.shortfall) })}
            </p>
          ) : (
            <p>{t("draft.reached", { zone, threshold: money(draft.threshold) })}</p>
          )}
          {draft.zoneAssumed && draft.threshold !== null && <p className="text-muted-foreground">{t("draft.zoneAssumed")}</p>}
          {draft.suggestions.length > 0 && (
            <div data-draft-suggestions="" className="space-y-1">
              <p>{t("draft.suggestions")}</p>
              <ul className="list-disc space-y-0.5 pl-5">
                {draft.suggestions.map((item) => (
                  <li key={item.id} className="break-words">
                    {name(item.id)}: {item.quantity} {unit(item.unit)}, {money(item.sum)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {draft.minUnset && <p className="text-muted-foreground">{t("draft.minUnset")}</p>}
          {draft.demoRules && <p className="text-xs text-muted-foreground">{t("consult.demoRules")}</p>}
        </>
      )}
      {rejected.length > 0 && (
        <div data-draft-rejected="" className="space-y-1">
          <p className="font-medium text-destructive">{t("draft.rejected")}</p>
          <ul className="list-disc space-y-0.5 pl-5">
            {rejected.map((line, index) => (
              <li key={`${line.id}-${index}`} data-draft-rejected-item={line.id} data-status={line.status} className="break-words">
                {reason(line)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {unconfirmed.length > 0 && (
        <div data-draft-unconfirmed="" className="space-y-1">
          <ul className="list-disc space-y-0.5 pl-5">
            {unconfirmed.map(({ line, reason }) => (
              <li key={`${line.productId}::${line.variantId}`} data-draft-unconfirmed-item={line.productId} data-reason={reason} className="break-words text-destructive">
                {t(reason === "variant_removed" ? "variant.removed" : "variant.required", { name: name(line.productId), variant: line.variantId })}{" "}
                <Button type="button" variant="outline" size="sm" onClick={() => onRemoveUnconfirmed?.(line)}>
                  {t("variant.removeLine")}
                </Button>
              </li>
            ))}
          </ul>
          <p data-draft-blocked="" className="font-medium text-destructive">
            {t("variant.blocked")}
          </p>
        </div>
      )}
      {!draft && <p data-draft-novalid="">{t("draft.noValid")}</p>}
      {view.showNotSent ? (
        <p className="text-muted-foreground">{t("draft.notSent")}</p>
      ) : (
        <div data-draft-sent={sentPublicId} className="space-y-1 rounded-lg border border-primary/40 bg-background px-3 py-2">
          <p className="flex items-start gap-2 font-medium">
            <CircleCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
            <span>{t("draft.sent")}</span>
          </p>
          {sentPublicId !== "" && <p data-draft-sent-number="">{t("request.number", { id: sentPublicId ?? "" })}</p>}
          <p className="text-muted-foreground">{t("draft.sentNote")}</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {draft && unconfirmed.length === 0 ? (
          <>
            {/* Форма остаётся смонтированной и после успеха: в ней окно с номером заявки. Её кнопка скрыта, вместо неё отключённая */}
            <span hidden={view.sent} data-draft-form="">
              <StaffRequestForm
                source="consultant"
                items={formItems}
                questions={questions}
                triggerLabel="draft.confirm"
                onSubmitted={({ items: sent, publicId }) => {
                  // Сначала состояние «отправлена»: оно не зависит от хранилища (его сбой не возвращает карточку в «не отправлена»)
                  setSentPublicId(publicId ?? "");
                  onSent?.(publicId ?? "");
                  // Сохранённый черновик больше не нужен. Карточка остаётся на месте, чтобы не убрать окно с номером заявки
                  if (clearDraftAfterSubmit(sent, true)) onStoredChange?.();
                }}
              />
            </span>
            {view.sent && (
              <Button type="button" variant="secondary" size="sm" disabled aria-disabled="true" data-draft-confirm="disabled" className="h-auto min-h-8 max-w-full py-1.5 text-left whitespace-normal">
                <MessageSquareText aria-hidden="true" />
                {t("draft.confirm")}
              </Button>
            )}
          </>
        ) : (
          <Button type="button" size="sm" disabled>
            {t("draft.confirm")}
          </Button>
        )}
        <Button type="button" variant="outline" size="sm" disabled={view.saveDisabled} aria-disabled={view.saveDisabled} onClick={save}>
          {t("draft.save")}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={remove}>
          {t("draft.delete")}
        </Button>
      </div>
      <p role="status" aria-live="polite" data-draft-save={saveState} className="text-sm">
        {saveState === "saved" && (
          <span className="inline-flex items-center gap-1 text-primary">
            <Check className="size-4" aria-hidden="true" />
            {t("draft.saved")}
          </span>
        )}
        {saveState === "saved" && <span className="block text-xs text-muted-foreground">{t("draft.storedNote")}</span>}
        {saveState === "failed" && <span className="text-destructive">{t("draft.saveFailed")}</span>}
      </p>
    </section>
  );
}
