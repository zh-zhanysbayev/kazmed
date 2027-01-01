import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Outlet, useLocation, useNavigate, useSearchParams } from "react-router";
import { ExternalLink, Images, Info, Menu, Search, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useI18n } from "@/i18n";
import { useCart } from "@/lib/cart";
import { cn } from "@/lib/utils";
import { DesktopSidebar, SidebarBody } from "./AppSidebar";
import { Consultant } from "./Consultant";
import { CurrencySwitcher } from "./CurrencySwitcher";
import { LangSwitcher } from "./LangSwitcher";
import { Logo } from "./Logo";
import { COMPANY_SLOGAN } from "@/data/company";
import { DemoNotice } from "./DemoNotice";
import { RateNote } from "./RateNote";

const REPO_URL = "https://github.com/zh-zhanysbayev/kazmed";

function HeaderSearch({ className }: { className?: string }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const urlQuery = location.pathname === "/catalog" ? (params.get("q") ?? "") : "";
  const [value, setValue] = useState(urlQuery);

  useEffect(() => setValue(urlQuery), [urlQuery]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const q = value.trim();
    navigate(q ? `/catalog?q=${encodeURIComponent(q)}` : "/catalog");
  }

  return (
    <form onSubmit={onSubmit} role="search" className={cn("relative", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={t("header.search")}
        aria-label={t("header.search")}
        className="h-10 rounded-lg pl-10"
      />
    </form>
  );
}

/** На телефоне и планшете (< 1024 px) панель открывается как Sheet слева; закрепления там нет. */
function MobileNav() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const onChange = () => media.matches && setOpen(false);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label={t("header.menu")}>
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="data-[side=left]:w-72">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Logo className="size-7" />
            KazMed
          </SheetTitle>
          <SheetDescription className="sr-only">{t("header.menuDescription")}</SheetDescription>
        </SheetHeader>
        <SidebarBody expanded onNavigate={() => setOpen(false)} settingsSide="top" />
      </SheetContent>
    </Sheet>
  );
}

/** Значок количества: при увеличении числа «подпрыгивает» (не при первой загрузке) */
function CartBadge({ count }: { count: number }) {
  const prev = useRef(count);
  const [pops, setPops] = useState(0);

  useEffect(() => {
    if (count > prev.current) setPops((n) => n + 1);
    prev.current = count;
  }, [count]);

  if (count === 0) return null;
  return (
    <span
      key={pops}
      className={cn(
        "absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-semibold text-primary-foreground",
        pops > 0 && "badge-pop",
      )}
    >
      {count}
    </span>
  );
}

export function Layout() {
  const { count } = useCart();
  const location = useLocation();
  const { t } = useI18n();
  const hasPrices = ["/", "/catalog", "/cart"].includes(location.pathname) || location.pathname.startsWith("/product/");

  return (
    <TooltipProvider>
      <DesktopSidebar />
      <div className="app-shell flex min-h-screen flex-col">
        <DemoNotice />
        <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
          <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-3 sm:gap-3 sm:px-6">
            <MobileNav />

            <Link to="/" className="group flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-lg" aria-label={t("header.home")}>
              <Logo className="size-8 shrink-0 motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:-translate-y-0.5" />
              <span className="hidden text-xl font-bold tracking-tight min-[19rem]:inline">KazMed</span>
            </Link>

            <HeaderSearch className="ml-auto hidden w-full max-w-sm md:block" />

            <div className="ml-auto flex shrink-0 items-center gap-1 md:ml-0">
              <LangSwitcher />
              <CurrencySwitcher className="hidden md:flex" />
              <Button asChild variant="ghost" size="icon" className="relative" aria-label={t("header.cart", { count })}>
                <Link to="/cart">
                  <ShoppingCart className="size-5" />
                  <CartBadge count={count} />
                </Link>
              </Button>
            </div>
          </div>
          {/* На телефоне в верхней строке нет места: валюта стоит рядом с поиском */}
          <div className="flex items-center gap-2 px-3 pb-3 sm:px-4 md:hidden">
            <HeaderSearch className="min-w-0 flex-1" />
            <CurrencySwitcher />
          </div>
        </header>

        <main key={location.pathname} className="page-fade mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
          {hasPrices && <RateNote />}
          <Outlet />
        </main>

        <footer className="mt-8 bg-sidebar">
          <Separator />
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 pt-8 pb-20 text-sm text-muted-foreground sm:px-6">
            <div>
              <p>{t("footer.note")}</p>
              <p>{t("footer.version")}</p>
              <p data-company-slogan="">{COMPANY_SLOGAN}</p>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <Link
                to="/about"
                className="inline-flex items-center gap-1.5 rounded-lg font-medium text-primary underline-offset-4 hover:underline"
              >
                <Info className="size-5" aria-hidden="true" />
                {t("nav.about")}
              </Link>
              <Link
                to="/credits"
                className="inline-flex items-center gap-1.5 rounded-lg font-medium text-primary underline-offset-4 hover:underline"
              >
                <Images className="size-5" aria-hidden="true" />
                {t("credits.title")}
              </Link>
              <a
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg font-medium text-primary underline-offset-4 hover:underline"
              >
                {t("footer.repo")}
                <ExternalLink className="size-5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </footer>
      </div>
      <Consultant />
    </TooltipProvider>
  );
}
