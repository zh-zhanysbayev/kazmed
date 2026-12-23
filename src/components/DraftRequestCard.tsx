import { ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formQuantity, type DraftCardData } from "@/data/order-rules";
import { getProduct } from "@/data/products";
import { useI18n } from "@/i18n";
import { formatMoney } from "@/lib/format";
import { StaffRequestForm } from "./StaffRequestForm";

/**
 * Карточка черновика заявки под ответом консультанта (проход 6.5). Данные готовит код (prepare_request), модель их не пишет.
 * «Оформить заявку» открывает форму заявки с позициями; заявку отправляет только кнопка формы. «Отмена» убирает карточку.
 * Сама карточка ничего не отправляет и не сохраняет.
 */
export function DraftRequestCard({
  draft,
  questions,
  onCancel,
}: {
  draft: DraftCardData;
  questions: string[];
  onCancel: () => void;
}) {
  const { t, lang } = useI18n();
  const money = (value: number) => formatMoney(value, "KZT", lang);
  const unit = (value: "pcs" | "pack") => t(`draft.unit.${value}`);
  const name = (id: string) => getProduct(id)?.name[lang] ?? id;
  const zone = t(`draft.zone.${draft.zone}`);

  // Форма и база хранят количество в упаковках каталога: штуки шприцов переводятся в упаковки по 100 шт.
  const formItems = draft.items.map((item) => ({ productId: item.id, qty: formQuantity(item.id, item.quantity) }));

  return (
    <section data-draft="" aria-label={t("draft.title")} className="space-y-2 rounded-lg border border-primary/40 bg-muted px-3 py-3">
      <h3 className="flex items-center gap-2 font-medium">
        <ClipboardList className="size-4 shrink-0 text-primary" aria-hidden="true" />
        {t("draft.title")}
      </h3>
      <ul className="space-y-1">
        {draft.items.map((item) => (
          <li key={item.id} data-draft-item={item.id} className="break-words">
            {name(item.id)}: {item.quantity} {unit(item.unit)} × {money(item.price)} = {money(item.sum)}
          </li>
        ))}
      </ul>
      <p className="font-medium" data-draft-total="">
        {t("draft.total", { total: money(draft.total) })}
      </p>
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
      <p className="text-muted-foreground">{t("draft.notSent")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <StaffRequestForm source="consultant" items={formItems} questions={questions} triggerLabel="draft.confirm" />
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          {t("draft.cancel")}
        </Button>
      </div>
    </section>
  );
}
