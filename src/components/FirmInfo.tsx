import { useId, useState } from "react";
import { useI18n } from "@/i18n";
import { firmMonogram, getFirm, type Firm } from "@/data/firms";
import { cn } from "@/lib/utils";

/** Текстовая монограмма вместо логотипа: цвета только из переменных темы */
export function FirmMonogram({ firm, className }: { firm: Firm; className?: string }) {
  const { t } = useI18n();
  return (
    <span
      role="img"
      aria-label={t("firm.monogram", { name: firm.name })}
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-md border bg-muted text-xs font-bold text-foreground",
        className,
      )}
    >
      {firmMonogram(firm)}
    </span>
  );
}

/**
 * Строка «Производитель: <название>, <страна>, <город>, <год>» с пометкой «данные демонстрационные»
 * и легендой, которая раскрывается по кнопке. Товар без фирмы: ничего не показывается.
 */
export function FirmInfo({ firmId, className }: { firmId: string | undefined; className?: string }) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const firm = getFirm(firmId);
  if (!firm) return null;
  return (
    <div data-firm-info="" className={cn("space-y-1 text-sm text-muted-foreground", className)}>
      <p className="flex items-start gap-2">
        <FirmMonogram firm={firm} />
        <span data-firm-line="">
          {t("firm.label")}: {firm.name}, {firm.country}, {firm.city}, {firm.year}{" "}
          <span data-firm-demo="" className="whitespace-nowrap">
            ({t("firm.demo")})
          </span>
        </span>
      </p>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="rounded-md font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {open ? t("firm.legendHide") : t("firm.legendShow")}
      </button>
      <div id={panelId} hidden={!open}>
        <p data-firm-legend="">{firm.legend}</p>
        {lang !== "ru" && <p className="mt-1 italic">{t("firm.legendRu")}</p>}
      </div>
    </div>
  );
}
