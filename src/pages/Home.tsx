import { Link } from "react-router";
import { ArrowRight, Boxes, LayoutGrid, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useI18n, type MessageKey } from "@/i18n";
import { categories, listProducts } from "@/data/access";
import { categoryStyles } from "@/lib/category-style";
import { useCurrency } from "@/lib/currency";
import { useCountUp, useInView } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { HeroArt } from "@/components/HeroArt";
import { ProductCard } from "@/components/ProductCard";
import { Reveal } from "@/components/Reveal";
import { UpcomingEvents } from "@/components/UpcomingEvents";

interface Stat {
  label: MessageKey;
  /** Число из данных каталога; по окончании счёта показывается ровно format(value) */
  value: number;
  format: (n: number) => string;
  icon: LucideIcon;
  chip: string;
}

/** Числа считаются кодом из данных каталога, вручную не вписываются. */
function getStats(price: (tenge: number) => string): Stat[] {
  const products = listProducts();
  const prices = products.map((p) => p.price);
  return [
    { label: "home.statProducts", value: products.length, format: String, icon: Boxes, chip: categoryStyles.diagnostics.chip },
    { label: "home.statCategories", value: categories.length, format: String, icon: LayoutGrid, chip: categoryStyles.laboratory.chip },
    { label: "home.statMin", value: Math.min(...prices), format: price, icon: TrendingDown, chip: categoryStyles.rehab.chip },
    { label: "home.statMax", value: Math.max(...prices), format: price, icon: TrendingUp, chip: categoryStyles.consumables.chip },
  ];
}

/** Плитка с числом: счёт от 0 до значения один раз при первом показе */
function StatTile({ stat }: { stat: Stat }) {
  const { label, value, format, icon: Icon, chip } = stat;
  const { t } = useI18n();
  const [ref, seen] = useInView<HTMLDivElement>();
  const shown = useCountUp(value, seen);
  return (
    <Card ref={ref} className="@container gap-3 p-5">
      <span className={cn("flex size-10 items-center justify-center rounded-lg", chip)}>
        <Icon className="size-5" aria-hidden="true" />
      </span>
      {/* Сумма в другой валюте длиннее: кегль уменьшается по длине строки, чтобы она не выходила из плитки */}
      <p
        className="leading-none font-bold whitespace-nowrap tabular-nums"
        style={{ fontSize: `clamp(0.625rem, min(13cqi, ${170 / format(value).length}cqi), 1.5rem)` }}
      >
        <span className="sr-only">{format(value)}</span>
        <span aria-hidden="true">{format(shown)}</span>
      </p>
      <p className="text-sm break-words text-muted-foreground">{t(label)}</p>
    </Card>
  );
}

export function Home() {
  const { t, l } = useI18n();
  const { price } = useCurrency();
  const stats = getStats(price);

  return (
    <div className="space-y-12">
      <section className="hero-bg relative overflow-hidden rounded-2xl border p-6 shadow-soft-lg sm:p-10 lg:p-12">
        <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-[1.15fr_1fr]">
          <div className="relative min-w-0 space-y-5">
            <h1 className="text-4xl leading-tight break-words hyphens-auto max-[19.5rem]:text-3xl sm:text-5xl">
              {t("home.title")}
            </h1>
            <p className="text-lg text-foreground/80">
              {t("home.subtitle")}
            </p>
            <Button asChild size="lg" className="h-auto min-h-12 max-w-full py-2 text-left whitespace-normal">
              <Link to="/catalog">
                {t("home.toCatalog")}
                <ArrowRight />
              </Link>
            </Button>
          </div>
          <HeroArt className="mx-auto w-full max-w-md" />
        </div>
      </section>

      <section aria-label={t("home.statsLabel")} className="grid grid-cols-1 gap-5 min-[19.5rem]:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <StatTile key={stat.label} stat={stat} />
        ))}
      </section>

      <UpcomingEvents />

      <section className="space-y-5">
        <h2 className="text-2xl">{t("nav.categories")}</h2>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {categories.map((c, i) => {
            const style = categoryStyles[c.id];
            const Icon = style.icon;
            return (
              <Reveal key={c.id} index={i} className="h-full">
                <Link to={`/catalog?category=${c.id}`} className="group block h-full rounded-2xl">
                  <Card className={cn("inv h-full gap-3 p-5 xl:px-4", style.hover)}>
                    <span
                      className={cn(
                        "flex size-12 items-center justify-center rounded-lg motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:-translate-y-0.5",
                        style.chip,
                      )}
                    >
                      <Icon className="size-6" aria-hidden="true" />
                    </span>
                    <h3 className="text-base font-semibold">{l(c.name)}</h3>
                    <p className="text-sm text-muted-foreground">{l(c.description)}</p>
                  </Card>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="text-2xl">{t("home.popular")}</h2>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {listProducts().slice(0, 4).map((p, i) => (
            <Reveal key={p.id} index={i} className="h-full">
              <ProductCard product={p} />
            </Reveal>
          ))}
        </div>
      </section>
    </div>
  );
}
