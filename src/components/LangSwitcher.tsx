import { useId } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { LANGS, useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

/**
 * Переключатель языка в шапке.
 * - уже 640 px (sm): компактная кнопка «RU ▾» с панелью выбора, тот же приём, что у переключателя валюты;
 * - от 640 px: три кнопки, коды KK / RU / EN, а от 1024 px полные названия.
 */
export function LangSwitcher() {
  const uid = useId();
  const { lang, setLang, t } = useI18n();
  const current = LANGS.find((l) => l.id === lang) ?? LANGS[0];

  return (
    <>
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            data-lang-switcher=""
            aria-label={t("lang.button", { name: current.name })}
            className="inv flex h-10 min-w-10 shrink-0 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-semibold transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-expanded:bg-muted sm:hidden"
          >
            <span aria-hidden="true">{current.code}</span>
            <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" sideOffset={8} aria-label={t("lang.label")}>
          <h3 id={uid} className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t("lang.label")}
          </h3>
          <div role="radiogroup" aria-labelledby={uid} className="grid gap-2">
            {LANGS.map(({ id, code, name }) => {
              const active = lang === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  lang={id}
                  aria-checked={active}
                  aria-label={`${code} — ${name}`}
                  onClick={() => setLang(id)}
                  className={cn(
                    "inv flex min-h-10 items-center gap-2 rounded-lg border px-3 py-1 text-left text-sm font-medium transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
                    active ? "border-primary bg-accent text-foreground" : "border-border",
                  )}
                >
                  <span className="w-6 shrink-0 font-semibold" aria-hidden="true">
                    {code}
                  </span>
                  <span className="flex-1 text-muted-foreground" aria-hidden="true">
                    {name}
                  </span>
                  {active && <Check className="size-5 shrink-0 text-primary" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>

      <div role="group" aria-label={t("lang.label")} className="hidden items-center gap-0.5 rounded-lg border p-0.5 sm:flex">
        {LANGS.map(({ id, code, name }) => {
          const active = lang === id;
          return (
            <button
              key={id}
              type="button"
              lang={id}
              aria-pressed={active}
              aria-label={`${code} — ${name}`}
              onClick={() => setLang(id)}
              className={cn(
                "inv h-8 rounded-md px-2 text-xs font-semibold transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 lg:px-2.5 lg:text-sm",
                active ? "bg-accent text-primary" : "text-muted-foreground",
              )}
            >
              <span className="lg:hidden">{code}</span>
              <span className="hidden lg:inline">{name}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
