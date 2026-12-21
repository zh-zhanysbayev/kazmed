import { Info, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

/** Бейдж демо-карточки. Он же объясняет, почему кнопка «В корзину» неактивна. */
export function DemoBadge({ id }: { id: string }) {
  const { t } = useI18n();

  return (
    <p id={id} data-demo-badge="" className="inline-flex items-start gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-medium">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {t("product.demoOnly")}
    </p>
  );
}

interface DisabledCartButtonProps {
  /** id бейджа с объяснением */
  noteId: string;
  size?: "default" | "lg";
  className?: string;
}

/** Кнопка с `disabled` не получает фокус, поэтому фокус и причину несёт обёртка. */
export function DisabledCartButton({ noteId, size = "default", className }: DisabledCartButtonProps) {
  const { t } = useI18n();

  return (
    <span
      tabIndex={0}
      role="group"
      aria-label={t("product.addToCart")}
      aria-describedby={noteId}
      title={t("product.demoOnly")}
      className={cn("inline-flex cursor-not-allowed rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring", className)}
    >
      <Button type="button" size={size} className="w-full" disabled>
        <ShoppingCart />
        {t("product.addToCart")}
      </Button>
    </span>
  );
}
