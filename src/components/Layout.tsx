import { useEffect, useState, type FormEvent } from "react";
import { Link, Outlet, useLocation, useNavigate, useSearchParams } from "react-router";
import { ExternalLink, Menu, Search, ShoppingCart } from "lucide-react";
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
import { useCart } from "@/lib/cart";
import { cn } from "@/lib/utils";
import { DesktopSidebar, SidebarBody } from "./AppSidebar";
import { Logo } from "./Logo";

const REPO_URL = "https://github.com/zh-zhanysbayev/kazmed";

function HeaderSearch({ className }: { className?: string }) {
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
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Поиск по каталогу"
        aria-label="Поиск по каталогу"
        className="h-10 rounded-lg pl-9"
      />
    </form>
  );
}

/** На телефоне и планшете (< 1024 px) панель открывается как Sheet слева; закрепления там нет. */
function MobileNav() {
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
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Открыть меню и настройки">
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="data-[side=left]:w-72">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Logo className="size-7" />
            KazMed
          </SheetTitle>
          <SheetDescription className="sr-only">Навигация, категории и настройки сайта</SheetDescription>
        </SheetHeader>
        <SidebarBody expanded settingsId="sheet-settings" onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}

export function Layout() {
  const { count } = useCart();

  return (
    <>
      <DesktopSidebar />
      <div className="app-shell flex min-h-screen flex-col">
        <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
          <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
            <MobileNav />

            <Link to="/" className="flex items-center gap-2 rounded-lg" aria-label="KazMed — на главную">
              <Logo className="size-8" />
              <span className="text-xl font-bold tracking-tight">KazMed</span>
            </Link>

            <HeaderSearch className="ml-auto hidden w-full max-w-sm md:block" />

            {/* Здесь будет переключатель языка (задача 0.4); пока место пустое */}
            <div className="ml-auto flex items-center gap-1 md:ml-0">
              <Button asChild variant="ghost" size="icon" className="relative" aria-label={`Корзина, товаров: ${count}`}>
                <Link to="/cart">
                  <ShoppingCart className="size-5" />
                  {count > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-semibold text-primary-foreground">
                      {count}
                    </span>
                  )}
                </Link>
              </Button>
            </div>
          </div>
          <div className="px-4 pb-3 md:hidden">
            <HeaderSearch />
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
          <Outlet />
        </main>

        <footer className="mt-8 bg-sidebar">
          <Separator />
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-8 text-sm text-muted-foreground sm:px-6">
            <div>
              <p>KazMed — учебный проект. Товары и цены демонстрационные.</p>
              <p>Демо-каталог. Версия 0.3 (бета)</p>
            </div>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg font-medium text-primary underline-offset-4 hover:underline"
            >
              Репозиторий на GitHub
              <ExternalLink className="size-4" aria-hidden="true" />
            </a>
          </div>
        </footer>
      </div>
    </>
  );
}
