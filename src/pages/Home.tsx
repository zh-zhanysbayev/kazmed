import { Link } from "react-router";
import { ArrowRight, Boxes, LayoutGrid, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { categories, products } from "@/data/products";
import { categoryStyles } from "@/lib/category-style";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { HeroArt } from "@/components/HeroArt";
import { ProductCard } from "@/components/ProductCard";

interface Stat {
  label: string;
  value: string;
  icon: LucideIcon;
  chip: string;
}

/** Числа считаются кодом из данных каталога, вручную не вписываются. */
function getStats(): Stat[] {
  const prices = products.map((p) => p.price);
  return [
    { label: "Товаров в каталоге", value: String(products.length), icon: Boxes, chip: categoryStyles.diagnostics.chip },
    { label: "Категорий", value: String(categories.length), icon: LayoutGrid, chip: categoryStyles.laboratory.chip },
    { label: "Минимальная цена", value: formatPrice(Math.min(...prices)), icon: TrendingDown, chip: categoryStyles.rehab.chip },
    { label: "Максимальная цена", value: formatPrice(Math.max(...prices)), icon: TrendingUp, chip: categoryStyles.consumables.chip },
  ];
}

export function Home() {
  const stats = getStats();

  return (
    <div className="space-y-12">
      <section className="hero-bg relative overflow-hidden rounded-3xl border p-6 shadow-soft-lg sm:p-10 lg:p-12">
        <div className="grid items-center gap-8 md:grid-cols-[1.15fr_1fr]">
          <div className="relative space-y-5">
            <h1 className="text-4xl leading-tight sm:text-5xl">
              Медицинские товары и оборудование для Казахстана
            </h1>
            <p className="text-lg text-foreground/80">
              От шприцов и тонометров до КТ и МРТ — всё для клиник и частной практики.
            </p>
            <Button asChild size="lg">
              <Link to="/catalog">
                Перейти в каталог
                <ArrowRight />
              </Link>
            </Button>
          </div>
          <HeroArt className="mx-auto w-full max-w-md" />
        </div>
      </section>

      <section aria-label="Каталог в цифрах" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, chip }) => (
          <Card key={label} className="gap-3 p-4 sm:p-5">
            <span className={cn("flex size-10 items-center justify-center rounded-xl", chip)}>
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <p className="text-lg leading-none font-bold whitespace-nowrap sm:text-2xl">{value}</p>
            <p className="text-sm text-muted-foreground">{label}</p>
          </Card>
        ))}
      </section>

      <section className="space-y-5">
        <h2 className="text-2xl">Категории</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {categories.map((c) => {
            const style = categoryStyles[c.id];
            const Icon = style.icon;
            return (
              <Link key={c.id} to={`/catalog?category=${c.id}`} className="group block rounded-2xl">
                <Card className={cn("h-full gap-3 p-5", style.hover)}>
                  <span className={cn("flex size-12 items-center justify-center rounded-xl", style.chip)}>
                    <Icon className="size-6" aria-hidden="true" />
                  </span>
                  <h3 className="text-base font-semibold">{c.name}</h3>
                  <p className="text-sm text-muted-foreground">{c.description}</p>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="text-2xl">Популярное</h2>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {products.slice(0, 4).map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>
    </div>
  );
}
