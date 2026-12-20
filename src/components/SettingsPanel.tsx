import { Check, Monitor, Moon, Sun } from "lucide-react";
import { palettes, usePalette } from "@/lib/palette";
import { useTheme, type ThemeChoice } from "@/lib/theme";
import { cn } from "@/lib/utils";

const themeOptions: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Светлая", icon: Sun },
  { value: "dark", label: "Тёмная", icon: Moon },
  { value: "system", label: "Как в системе", icon: Monitor },
];

const optionBase =
  "flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 hover:bg-muted";

/** Блок настроек: тема и цветовая схема. Используется в панели и в Sheet. */
export function SettingsPanel({ idPrefix }: { idPrefix: string }) {
  const { choice, setChoice } = useTheme();
  const { palette, setPalette } = usePalette();

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <h3 id={`${idPrefix}-theme`} className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Тема
        </h3>
        <div role="radiogroup" aria-labelledby={`${idPrefix}-theme`} className="grid gap-1.5">
          {themeOptions.map(({ value, label, icon: Icon }) => {
            const active = choice === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={`Тема: ${label}`}
                onClick={() => setChoice(value)}
                className={cn(optionBase, active ? "border-primary bg-accent text-foreground" : "border-border")}
              >
                <Icon className={cn("size-4", active && "text-primary")} aria-hidden="true" />
                <span className="flex-1 text-left">{label}</span>
                {active && <Check className="size-4 text-primary" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <h3 id={`${idPrefix}-palette`} className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Цветовая схема
        </h3>
        <div role="radiogroup" aria-labelledby={`${idPrefix}-palette`} className="grid grid-cols-2 gap-1.5">
          {palettes.map((p) => {
            const active = palette === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={`Цветовая схема: ${p.label}`}
                onClick={() => setPalette(p.id)}
                className={cn(optionBase, active ? "border-primary bg-accent text-foreground" : "border-border")}
              >
                <span
                  className="size-4 shrink-0 rounded-full ring-2 ring-border"
                  style={{ backgroundColor: p.swatch }}
                  aria-hidden="true"
                />
                <span className="flex-1 text-left">{p.label}</span>
                {active && <Check className="size-4 text-primary" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
