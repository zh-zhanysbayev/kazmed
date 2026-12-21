import { useI18n } from "@/i18n";
import { useCurrency } from "@/lib/currency";

/** Одна строка на страницу с ценами: дата и источник курса либо сообщение, что курса нет. */
export function RateNote() {
  const { t } = useI18n();
  const { rateDate, unavailable } = useCurrency();
  if (!rateDate && !unavailable) return null;
  return (
    <p role="status" data-rate-note="" className="mb-6 text-sm text-muted-foreground">
      {rateDate ? t("currency.note", { date: rateDate }) : t("currency.unavailable")}
    </p>
  );
}
