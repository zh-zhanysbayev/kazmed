import { useId } from "react";
import { useI18n } from "@/i18n";
import { Check, Contrast, Moon, Settings, Sun, type LucideIcon } from "lucide-react";
import { palettes, usePalette } from "@/lib/palette";
import { useMouseSettings } from "@/lib/mouse";
import { useTheme, type ThemeChoice } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { NavTip } from "./NavTip";

const themeOptions: { value: ThemeChoice; label: `theme.${ThemeChoice}`; icon: LucideIcon }[] = [
  { value: "light", label: "theme.light", icon: Sun },
  { value: "contrast", label: "theme.contrast", icon: Contrast },
  { value: "dark", label: "theme.dark", icon: Moon },
];

const optionBase =
  "inv flex h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50";

const headingClass = "text-xs font-semibold tracking-wide text-muted-foreground uppercase";

function SettingsBody() {
  const uid = useId();
  const { t } = useI18n();
  const { choice, setChoice } = useTheme();
  const { palette, setPalette } = usePalette();
  const { coloredCursor, setColoredCursor, hoverInvert, setHoverInvert } = useMouseSettings();

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <h3 id={`${uid}-theme`} className={headingClass}>
          {t("settings.theme")}
        </h3>
        <div role="radiogroup" aria-labelledby={`${uid}-theme`} className="grid gap-2">
          {themeOptions.map(({ value, label, icon: Icon }) => {
            const active = choice === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={t("settings.themeOption", { name: t(label) })}
                onClick={() => setChoice(value)}
                className={cn(optionBase, active ? "border-primary bg-accent text-foreground" : "border-border")}
              >
                <Icon className={cn("size-5", active && "text-primary")} aria-hidden="true" />
                <span className="flex-1 text-left">{t(label)}</span>
                {active && <Check className="size-5 text-primary" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <h3 id={`${uid}-palette`} className={headingClass}>
          {t("settings.palette")}
        </h3>
        <div role="radiogroup" aria-labelledby={`${uid}-palette`} className="grid grid-cols-2 gap-2">
          {palettes.map((p) => {
            const active = palette === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={t("settings.paletteOption", { name: t(`palette.${p.id}`) })}
                onClick={() => setPalette(p.id)}
                className={cn(optionBase, active ? "border-primary bg-accent text-foreground" : "border-border")}
              >
                <span
                  className="size-5 shrink-0 rounded-full ring-2 ring-border"
                  style={{ backgroundColor: p.swatch }}
                  aria-hidden="true"
                />
                <span className="flex-1 truncate text-left">{t(`palette.${p.id}`)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <h3 className={headingClass}>{t("settings.mouse")}</h3>
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={`${uid}-cursor`} className="text-sm font-medium">
              {t("settings.cursor")}
            </label>
            <Switch
              id={`${uid}-cursor`}
              checked={coloredCursor}
              onCheckedChange={setColoredCursor}
              aria-label={t("settings.cursor")}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={`${uid}-invert`} className="text-sm font-medium">
              {t("settings.invert")}
            </label>
            <Switch
              id={`${uid}-invert`}
              checked={hoverInvert}
              onCheckedChange={setHoverInvert}
              aria-label={t("settings.invert")}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Одна кнопка-шестерёнка, которая открывает всплывающую панель настроек.
 * Выбран shadcn Popover, а не Sheet: панель привязана к кнопке, не закрывает страницу затемнением,
 * сама закрывается по Esc и возвращает фокус на кнопку; внутри панели Sheet на телефоне это тоже работает.
 */
export function SettingsPopover({ expanded, side }: { expanded: boolean; side: "right" | "top" }) {
  const { t } = useI18n();
  return (
    <Popover>
      <NavTip label={t("settings.button")} show={!expanded}>
        <PopoverTrigger asChild>
          <button
          type="button"
          aria-label={t("settings.button")}
          className="nav-item inv group/item flex h-10 w-full items-center gap-5 rounded-lg px-2.5 text-sm font-medium whitespace-nowrap text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-expanded:bg-muted"
        >
          <Settings
            className="size-5 shrink-0 motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover/item:rotate-45"
            aria-hidden="true"
          />
          <span className="nav-label truncate" data-expanded={expanded} aria-hidden="true">
            {t("settings.button")}
          </span>
          </button>
        </PopoverTrigger>
      </NavTip>
      <PopoverContent side={side} sideOffset={side === "right" ? 16 : 8} align="end" aria-label={t("settings.title")}>
        <SettingsBody />
      </PopoverContent>
    </Popover>
  );
}
