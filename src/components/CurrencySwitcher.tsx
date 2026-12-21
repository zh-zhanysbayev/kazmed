import { useId } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CURRENCIES, type Currency } from "@/data/currency";
import { useI18n } from "@/i18n";
import { useCurrency } from "@/lib/currency";
import { cn } from "@/lib/utils";

const SYMBOLS: Record<Currency, string> = { KZT: "₸", RUB: "₽", BYN: "Br", CNY: "¥", USD: "$", TRY: "₺" };

/** Переключатель валюты: кнопка с символом и кодом, панель с выбором — тот же приём, что у тем в настройках. */
export function CurrencySwitcher({ className }: { className?: string }) {
  const uid = useId();
  const { t } = useI18n();
  const { currency, setCurrency } = useCurrency();

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-currency-switcher=""
          aria-label={t("currency.button", { code: currency, name: t(`currency.${currency}`) })}
          className={cn(
            "inv flex h-10 shrink-0 items-center gap-1 rounded-lg border px-2 text-xs font-semibold transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-expanded:bg-muted lg:text-sm",
            className,
          )}
        >
          <span aria-hidden="true">{SYMBOLS[currency]}</span>
          <span aria-hidden="true">{currency}</span>
          <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} aria-label={t("currency.label")}>
        <h3 id={uid} className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t("currency.label")}
        </h3>
        <div role="radiogroup" aria-labelledby={uid} className="grid gap-2">
          {CURRENCIES.map((code) => {
            const active = currency === code;
            const name = t(`currency.${code}`);
            return (
              <button
                key={code}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={t("currency.option", { code, name })}
                onClick={() => setCurrency(code)}
                className={cn(
                  "inv flex min-h-10 items-center gap-2 rounded-lg border px-3 py-1 text-left text-sm font-medium transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
                  active ? "border-primary bg-accent text-foreground" : "border-border",
                )}
              >
                <span className="w-6 shrink-0 text-center" aria-hidden="true">
                  {SYMBOLS[code]}
                </span>
                <span className="shrink-0 font-semibold">{code}</span>
                <span className="flex-1 text-muted-foreground">{name}</span>
                {active && <Check className="size-5 shrink-0 text-primary" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
