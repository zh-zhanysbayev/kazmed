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
import { useI18n } from "@/i18n";
import { categories, products } from "@/data/products";
import { pendingProducts } from "@/data/pending-products";
import { PendingCard } from "@/components/PendingCard";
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
  const { t, l } = useI18n();
  return (
    <div className="flex flex-col gap-5">
      <div className="space-y-2">
        <label htmlFor={`${idPrefix}-q`} className="text-sm font-medium">
          {t("catalog.search")}
        </label>
        <Input
          id={`${idPrefix}-q`}
          type="search"
          placeholder={t("catalog.searchPlaceholder")}
          value={query}
          onChange={(e) => onChange("q", e.target.value)}
          className="h-10"
        />
      </div>
      <div className="space-y-2">
        <label htmlFor={`${idPrefix}-category`} className="text-sm font-medium">
          {t("catalog.category")}
        </label>
        <Select
          value={category === "" ? ALL : category}
          onValueChange={(v) => onChange("category", v === ALL ? "" : v)}
        >
          <SelectTrigger id={`${idPrefix}-category`} className="w-full text-left whitespace-normal data-[size=default]:h-auto data-[size=default]:min-h-10 *:data-[slot=select-value]:line-clamp-none">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("catalog.all")}</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {l(c.name)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button type="button" variant="outline" onClick={onReset}>
        {t("catalog.reset")}
      </Button>
    </div>
  );
}

export function Catalog() {
  const { lang, t, l } = useI18n();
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
  // Поиск идёт по названиям, описаниям и псевдонимам (aliases, 0.44) на всех трёх языках, порядок — по названию на текущем
  // Карточки «данные уточняются» (0.41) идут в том же списке; у них поиск только по названию (описание у всех одинаковое)
  const filtered = [...products, ...pendingProducts]
    .filter(
      (p) =>
        (category === "" || p.categoryId === category) &&
        (needle === "" ||
          ("pending" in p ? Object.values(p.name) : [...Object.values(p.name), ...Object.values(p.description), ...(p.aliases ?? [])]).some((s) => s.toLowerCase().includes(needle))),
    )
    .sort((a, b) => l(a.name).localeCompare(l(b.name), lang, { ignorePunctuation: true }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="min-w-0 text-3xl">{t("nav.catalog")}</h1>
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline" className="lg:hidden">
              <SlidersHorizontal />
              {t("catalog.filters")}
            </Button>
          </SheetTrigger>
          <SheetContent side="left">
            <SheetHeader>
              <SheetTitle>{t("catalog.filters")}</SheetTitle>
              <SheetDescription>{t("catalog.filtersDescription")}</SheetDescription>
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

        <div className="@container">
          {filtered.length === 0 ? (
            <p className="text-muted-foreground">{t("catalog.empty")}</p>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 @max-[27rem]:grid-cols-1 xl:grid-cols-3 2xl:grid-cols-4">
              {filtered.map((p, i) => (
                <Reveal key={p.id} index={i} className="h-full">
                  {"pending" in p ? <PendingCard product={p} /> : <ProductCard product={p} />}
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
