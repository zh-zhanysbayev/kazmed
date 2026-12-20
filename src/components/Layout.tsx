import { useEffect, useState, type FormEvent } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router";
import { Menu, Search, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useCart } from "@/lib/cart";
import { cn } from "@/lib/utils";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

const navItems = [
  { to: "/", label: "Главная", end: true },
  { to: "/catalog", label: "Каталог", end: false },
  { to: "/cart", label: "Корзина", end: false },
];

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

export function Layout() {
  const { count } = useCart();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden" aria-label="Меню">
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left">
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  <Logo className="size-7" />
                  KazMed
                </SheetTitle>
              </SheetHeader>
              <nav className="flex flex-col gap-1 px-4">
                {navItems.map((item) => (
                  <SheetClose asChild key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) =>
                        cn(
                          "rounded-lg px-3 py-3 text-base font-medium transition-colors hover:bg-muted",
                          isActive && "bg-accent text-primary",
                        )
                      }
                    >
                      {item.label}
                    </NavLink>
                  </SheetClose>
                ))}
              </nav>
            </SheetContent>
          </Sheet>

          <Link to="/" className="flex items-center gap-2 rounded-lg" aria-label="KazMed — на главную">
            <Logo className="size-8" />
            <span className="text-xl font-bold tracking-tight">KazMed</span>
          </Link>

          <nav className="ml-4 hidden items-center gap-1 md:flex">
            {navItems
              .filter((i) => i.to !== "/cart")
              .map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      "rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
                      isActive && "text-primary",
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
          </nav>

          <HeaderSearch className="ml-auto hidden w-full max-w-sm md:block" />

          <div className="ml-auto flex items-center gap-1 md:ml-0">
            <ThemeToggle />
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

      <footer className="mt-8">
        <Separator />
        <div className="mx-auto max-w-7xl px-4 py-8 text-sm text-muted-foreground sm:px-6">
          <p>KazMed — учебный проект. Товары и цены демонстрационные.</p>
          <p>Демо-каталог. Версия 0.2 (бета)</p>
        </div>
      </footer>
    </div>
  );
}
