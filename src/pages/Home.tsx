import { Link } from "react-router";
import { Accessibility, ArrowRight, FlaskConical, ScanLine, Stethoscope, Syringe, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { categories, products, type CategoryId } from "@/data/products";
import { ProductCard } from "@/components/ProductCard";

const categoryIcons: Record<CategoryId, LucideIcon> = {
  consumables: Syringe,
  diagnostics: Stethoscope,
  laboratory: FlaskConical,
  imaging: ScanLine,
  rehab: Accessibility,
};

export function Home() {
  return (
    <div className="space-y-14">
      <section className="max-w-3xl space-y-5 pt-2 sm:pt-6">
        <h1 className="text-4xl leading-tight sm:text-5xl">
          Медицинские товары и оборудование для Казахстана
        </h1>
        <p className="text-lg text-muted-foreground">
          От шприцов и тонометров до КТ и МРТ — всё для клиник и частной практики.
        </p>
        <Button asChild size="lg">
          <Link to="/catalog">
            Перейти в каталог
            <ArrowRight />
          </Link>
        </Button>
      </section>

      <section className="space-y-5">
        <h2 className="text-2xl">Категории</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {categories.map((c) => {
            const Icon = categoryIcons[c.id];
            return (
              <Link key={c.id} to={`/catalog?category=${c.id}`} className="group block rounded-2xl">
                <Card className="h-full gap-3 p-5 transition-all group-hover:-translate-y-0.5 group-hover:shadow-soft-lg">
                  <span className="flex size-11 items-center justify-center rounded-xl bg-accent text-primary">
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
