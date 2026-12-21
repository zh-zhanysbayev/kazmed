import { useEffect, useRef, type ReactNode } from "react";
import { Link, useLocation, useMatch, useSearchParams } from "react-router";
import { Home, Info, LayoutGrid, Menu, Pin, ShoppingCart, type LucideIcon } from "lucide-react";
import { useI18n, type MessageKey } from "@/i18n";
import { categories } from "@/data/products";
import { categoryStyles } from "@/lib/category-style";
import { useSidebar } from "@/lib/sidebar";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { NavTip } from "./NavTip";
import { SettingsPopover } from "./SettingsPopover";

const navItems: { to: string; label: MessageKey; icon: LucideIcon; end: boolean }[] = [
  { to: "/", label: "nav.home", icon: Home, end: true },
  { to: "/catalog", label: "nav.catalog", icon: LayoutGrid, end: false },
  { to: "/cart", label: "nav.cart", icon: ShoppingCart, end: false },
  { to: "/about", label: "nav.about", icon: Info, end: false },
];

/** Один вид пункта для всей панели: высота 40, скругление lg, иконка 20 px */
const itemBase =
  "nav-item inv group/item flex h-10 w-full items-center gap-3 rounded-lg px-2.5 text-sm font-medium whitespace-nowrap transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50";

function ItemLabel({ expanded, children }: { expanded: boolean; children: ReactNode }) {
  // Подпись всегда в разметке (плавное появление), а имя пункта задаёт aria-label ссылки
  return (
    <span className="nav-label truncate" data-expanded={expanded} aria-hidden="true">
      {children}
    </span>
  );
}

/**
 * Пункт основной навигации. Активность считаем сами (useMatch), а не через NavLink с функцией
 * в className: подсказка (Radix Slot) склеивает className строкой и сломала бы функцию.
 */
function NavItem({
  to,
  label,
  icon: Icon,
  end,
  expanded,
  onNavigate,
}: {
  to: string;
  label: string;
  icon: LucideIcon;
  end: boolean;
  expanded: boolean;
  onNavigate: () => void;
}) {
  const active = useMatch({ path: to, end }) !== null;
  return (
    <NavTip label={label} show={!expanded}>
      <Link
        to={to}
        aria-label={label}
        aria-current={active ? "page" : undefined}
        onClick={onNavigate}
        className={cn(itemBase, "gap-5", active ? "bg-accent text-primary" : "text-foreground")}
      >
        <Icon
          className="size-5 shrink-0 motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover/item:-translate-y-0.5"
          aria-hidden="true"
        />
        <ItemLabel expanded={expanded}>{label}</ItemLabel>
      </Link>
    </NavTip>
  );
}

interface BodyProps {
  expanded: boolean;
  onNavigate: () => void;
  /** Где открывать панель настроек: справа от узкой полосы или над кнопкой в Sheet */
  settingsSide: "right" | "top";
}

/** Содержимое панели: навигация, категории, кнопка настроек. Общее для полосы и Sheet. */
export function SidebarBody({ expanded, onNavigate, settingsSide }: BodyProps) {
  const { t, l } = useI18n();
  const location = useLocation();
  const [params] = useSearchParams();
  const activeCategory = location.pathname === "/catalog" ? params.get("category") : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 [scrollbar-width:thin] overflow-x-hidden overflow-y-auto px-3 pb-4">
      <nav aria-label={t("nav.main")} className="flex flex-col gap-1">
        {navItems.map((item) => (
          <NavItem key={item.to} {...item} label={t(item.label)} expanded={expanded} onNavigate={onNavigate} />
        ))}
      </nav>

      <div className="flex flex-col gap-1">
        {expanded ? (
          <h2 className="px-2.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t("nav.categories")}</h2>
        ) : (
          <div className="mx-2.5 border-t" aria-hidden="true" />
        )}
        <nav aria-label={t("nav.categories")} className="flex flex-col gap-1">
          {categories.map((c) => {
            const style = categoryStyles[c.id];
            const Icon = style.icon;
            const active = activeCategory === c.id;
            return (
              <NavTip key={c.id} label={l(c.name)} show={!expanded}>
                <Link
                  to={`/catalog?category=${c.id}`}
                  aria-label={l(c.name)}
                  aria-current={active ? "true" : undefined}
                  onClick={onNavigate}
                  className={cn(itemBase, "gap-2.5 px-0 pr-3", active ? "bg-muted" : "text-foreground")}
                >
                  {/* Эмблема категории: иконка 20 px в чипе своего акцента */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-lg motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover/item:-translate-y-0.5",
                      style.chip,
                      active && "ring-2 ring-current",
                    )}
                  >
                    <Icon className="size-5" />
                  </span>
                  <ItemLabel expanded={expanded}>{l(c.name)}</ItemLabel>
                </Link>
              </NavTip>
            );
          })}
        </nav>
      </div>

      <div className="mt-auto flex flex-col gap-3">
        <div className="mx-2.5 border-t" aria-hidden="true" />
        <SettingsPopover expanded={expanded} side={settingsSide} />
      </div>
    </div>
  );
}

/** Узкая панель слева (от 1024 px): выезжает по кнопке, закрепляется. */
export function DesktopSidebar() {
  const { t } = useI18n();
  const { pinned, setPinned, open, setOpen } = useSidebar();
  const asideRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const expanded = pinned || open;

  useEffect(() => {
    if (!open || pinned) return;
    // Окно настроек выносится в body (Popover): клики и Esc в нём не должны сворачивать панель
    const inSettings = (el: EventTarget | null) =>
      el instanceof Element && el.closest('[data-slot="popover-content"], [data-slot="tooltip-content"]') !== null;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !document.querySelector('[data-slot="popover-content"]')) {
        setOpen(false);
        toggleRef.current?.focus();
      }
    }
    function onPointer(e: PointerEvent) {
      if (asideRef.current && !asideRef.current.contains(e.target as Node) && !inSettings(e.target)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open, pinned, setOpen]);

  return (
    <aside
      ref={asideRef}
      aria-label={t("sidebar.label")}
      data-open={open}
      className="app-sidebar fixed inset-y-0 left-0 z-50 hidden flex-col border-r bg-sidebar data-[open=true]:shadow-soft-lg lg:flex"
    >
      <div className={cn("flex h-16 shrink-0 items-center gap-2 px-3", expanded && "justify-between")}>
        <Button
          ref={toggleRef}
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t(expanded ? "sidebar.collapse" : "sidebar.open")}
          aria-expanded={expanded}
          onClick={() => (pinned ? setPinned(false) : setOpen(!open))}
        >
          <Menu className="size-5" />
        </Button>
        {expanded && (
          <>
            <span className="flex-1 truncate text-sm font-semibold">{t("sidebar.menu")}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t("sidebar.pin")}
              aria-pressed={pinned}
              title={t(pinned ? "sidebar.unpin" : "sidebar.pin")}
              onClick={() => setPinned(!pinned)}
              className={cn(pinned && "bg-accent text-primary")}
            >
              <Pin className="size-5" />
            </Button>
          </>
        )}
      </div>
      <SidebarBody expanded={expanded} onNavigate={() => setOpen(false)} settingsSide="right" />
    </aside>
  );
}
