import { LANGS, useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

/** Переключатель языка в шапке: полные названия от 1024 px, коды KK / RU / EN на узких экранах. */
export function LangSwitcher() {
  const { lang, setLang, t } = useI18n();

  return (
    <div role="group" aria-label={t("lang.label")} className="flex items-center gap-0.5 rounded-lg border p-0.5">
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
  );
}
