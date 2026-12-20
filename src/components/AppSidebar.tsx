import { useEffect, useRef, type ReactNode } from "react";
import { Link, NavLink, useLocation, useSearchParams } from "react-router";
import { Home, LayoutGrid, Menu, Pin, Settings, ShoppingCart, type LucideIcon } from "lucide-react";
import { categories } from "@/data/products";
import { categoryStyles } from "@/lib/category-style";
import { useSidebar } from "@/lib/sidebar";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { SettingsPanel } from "./SettingsPanel";

const navItems: { to: string; label: string; icon: LucideIcon; end: boolean }[] = [
  { to: "/", label: "Главная", icon: Home, end: true },
  { to: "/catalog", label: "Каталог", icon: LayoutGrid, end: false },
  { to: "/cart", label: "Корзина", icon: ShoppingCart, end: false },
];

const itemBase =
  "flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50";

function ItemLabel({ expanded, children }: { expanded: boolean; children: ReactNode }) {
  return expanded ? <span className="truncate">{children}</span> : null;
}

interface BodyProps {
  expanded: boolean;
  settingsId: string;
  onNavigate: () => void;
  /** Для узкой полосы: развернуть панель, чтобы показать настройки */
  onRequestExpand?: () => void;
}

/** Содержимое панели: навигация, категории, настройки. Общее для полосы и Sheet. */
export function SidebarBody({ expanded, settingsId, onNavigate, onRequestExpand }: BodyProps) {
  const location = useLocation();
  const [params] = useSearchParams();
  const activeCategory = location.pathname === "/catalog" ? params.get("category") : null;

  function openSettings() {
    if (!expanded) onRequestExpand?.();
    requestAnimationFrame(() => {
      const el = document.getElementById(settingsId);
      el?.scrollIntoView({ block: "nearest" });
      el?.querySelector<HTMLElement>("[role=radio]")?.focus();
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 [scrollbar-width:thin] overflow-x-hidden overflow-y-auto px-3 pb-4">
      <nav aria-label="Основная навигация" className="flex flex-col gap-1">
        {navItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            aria-label={label}
            title={expanded ? undefined : label}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(itemBase, isActive ? "bg-accent text-primary" : "text-foreground")
            }
          >
            <Icon className="size-5 shrink-0" aria-hidden="true" />
            <ItemLabel expanded={expanded}>{label}</ItemLabel>
          </NavLink>
        ))}
      </nav>

      <div className="flex flex-col gap-1">
        {expanded ? (
          <h2 className="px-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Категории
          </h2>
        ) : (
          <div className="mx-3 border-t" aria-hidden="true" />
        )}
        <nav aria-label="Категории" className="flex flex-col gap-1">
          {categories.map((c) => {
            const style = categoryStyles[c.id];
            return (
              <Link
                key={c.id}
                to={`/catalog?category=${c.id}`}
                aria-label={c.name}
                title={expanded ? undefined : c.name}
                onClick={onNavigate}
                className={cn(itemBase, activeCategory === c.id ? "bg-muted" : "text-foreground")}
              >
                <span className="flex size-5 shrink-0 items-center justify-center" aria-hidden="true">
                  <span className={cn("size-3 rounded-full", style.dot)} />
                </span>
                <ItemLabel expanded={expanded}>{c.name}</ItemLabel>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-auto flex flex-col gap-3">
        <div className="mx-3 border-t" aria-hidden="true" />
        <button
          type="button"
          aria-label="Настройки"
          title={expanded ? undefined : "Настройки"}
          onClick={openSettings}
          className={cn(itemBase, "text-foreground")}
        >
          <Settings className="size-5 shrink-0" aria-hidden="true" />
          <ItemLabel expanded={expanded}>Настройки</ItemLabel>
        </button>
        {expanded && (
          <section id={settingsId} aria-label="Настройки" className="rounded-xl border bg-card p-3">
            <SettingsPanel idPrefix={settingsId} />
          </section>
        )}
      </div>
    </div>
  );
}

/** Узкая панель слева (от 1024 px): выезжает по кнопке, закрепляется. */
export function DesktopSidebar() {
  const { pinned, setPinned, open, setOpen } = useSidebar();
  const asideRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const expanded = pinned || open;

  useEffect(() => {
    if (!open || pinned) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    }
    function onPointer(e: PointerEvent) {
      if (asideRef.current && !asideRef.current.contains(e.target as Node)) setOpen(false);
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
      aria-label="Боковая панель"
      data-open={open}
      className="app-sidebar fixed inset-y-0 left-0 z-50 hidden flex-col border-r bg-sidebar data-[open=true]:shadow-soft-lg lg:flex"
    >
      <div className={cn("flex h-16 shrink-0 items-center gap-2 px-3", expanded && "justify-between")}>
        <Button
          ref={toggleRef}
          type="button"
          variant="ghost"
          size="icon"
          aria-label={expanded ? "Свернуть панель" : "Открыть панель"}
          aria-expanded={expanded}
          onClick={() => (pinned ? setPinned(false) : setOpen(!open))}
        >
          <Menu className="size-5" />
        </Button>
        {expanded && (
          <>
            <span className="flex-1 truncate text-sm font-semibold">Меню</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Закрепить панель"
              aria-pressed={pinned}
              title={pinned ? "Открепить панель" : "Закрепить панель"}
              onClick={() => setPinned(!pinned)}
              className={cn(pinned && "bg-accent text-primary")}
            >
              <Pin className="size-4" />
            </Button>
          </>
        )}
      </div>
      <SidebarBody
        expanded={expanded}
        settingsId="sidebar-settings"
        onNavigate={() => setOpen(false)}
        onRequestExpand={() => setOpen(true)}
      />
    </aside>
  );
}
