import { useSearchParams } from "react-router";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { categories, products } from "@/data/products";
import { ProductCard } from "@/components/ProductCard";
import { Reveal } from "@/components/Reveal";

const ALL = "all";

interface FiltersProps {
  idPrefix: string;
  query: string;
  category: string;
  onChange: (key: "q" | "category", value: string) => void;
  onReset: () => void;
}

function Filters({ idPrefix, query, category, onChange, onReset }: FiltersProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="space-y-2">
        <label htmlFor={`${idPrefix}-q`} className="text-sm font-medium">
          Поиск
        </label>
        <Input
          id={`${idPrefix}-q`}
          type="search"
          placeholder="Поиск по названию"
          value={query}
          onChange={(e) => onChange("q", e.target.value)}
          className="h-10"
        />
      </div>
      <div className="space-y-2">
        <label htmlFor={`${idPrefix}-category`} className="text-sm font-medium">
          Категория
        </label>
        <Select
          value={category === "" ? ALL : category}
          onValueChange={(v) => onChange("category", v === ALL ? "" : v)}
        >
          <SelectTrigger id={`${idPrefix}-category`} className="h-10 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Все категории</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button type="button" variant="outline" onClick={onReset}>
        Сбросить
      </Button>
    </div>
  );
}

export function Catalog() {
  const [params, setParams] = useSearchParams();
  const category = params.get("category") ?? "";
  const query = params.get("q") ?? "";

  function update(key: "q" | "category", value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  function reset() {
    setParams(new URLSearchParams(), { replace: true });
  }

  const needle = query.trim().toLowerCase();
  const filtered = products.filter(
    (p) =>
      (category === "" || p.categoryId === category) &&
      (needle === "" ||
        p.name.toLowerCase().includes(needle) ||
        p.description.toLowerCase().includes(needle)),
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl">Каталог</h1>
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline" className="lg:hidden">
              <SlidersHorizontal />
              Фильтры
            </Button>
          </SheetTrigger>
          <SheetContent side="left">
            <SheetHeader>
              <SheetTitle>Фильтры</SheetTitle>
              <SheetDescription>Поиск по названию и категория.</SheetDescription>
            </SheetHeader>
            <div className="px-4">
              <Filters
                idPrefix="sheet"
                query={query}
                category={category}
                onChange={update}
                onReset={reset}
              />
            </div>
          </SheetContent>
        </Sheet>
      </div>

      <div className="grid gap-8 lg:grid-cols-[16rem_1fr]">
        <aside className="hidden lg:block">
          <div className="sticky top-28 rounded-2xl border bg-card p-5 shadow-soft">
            <Filters
              idPrefix="side"
              query={query}
              category={category}
              onChange={update}
              onReset={reset}
            />
          </div>
        </aside>

        <div>
          {filtered.length === 0 ? (
            <p className="text-muted-foreground">Ничего не найдено.</p>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {filtered.map((p, i) => (
                <Reveal key={p.id} index={i} className="h-full">
                  <ProductCard product={p} />
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
