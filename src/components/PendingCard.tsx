import { Link } from "react-router";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "@/i18n";
import { getCategory } from "@/data/products";
import type { PendingProduct } from "@/data/pending-products";
import { getCategoryStyle } from "@/lib/category-style";
import { cn } from "@/lib/utils";
import { ProductImage } from "./ProductImage";

/** Плашка «Цена и условия уточняются» (карточка «данные уточняются»: цены, единицы и правил отпуска нет) */
export function PendingBadge({ className }: { className?: string }) {
  const { t } = useI18n();
  return (
    <span
      data-pending-badge=""
      className={cn("inline-flex w-fit items-center rounded-full border bg-muted px-3 py-1 text-sm font-medium text-foreground", className)}
    >
      {t("product.pending")}
    </span>
  );
}

/** Карточка «данные уточняются» в каталоге: название, категория и плашка; без цены, единицы, упаковки и кнопки заказа */
export function PendingCard({ product }: { product: PendingProduct }) {
  const { l } = useI18n();
  const category = getCategory(product.categoryId);
  const style = getCategoryStyle(product.categoryId);
  const Icon = style.icon;
  return (
    <Card className={cn("inv h-full gap-0 py-0", style.hover)} data-pending-card="">
      <Link to={`/product/${product.id}`} className="block">
        <ProductImage product={product} />
      </Link>
      <CardContent className="flex flex-1 flex-col items-start gap-3 p-5">
        {category && (
          <span className={cn("inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-sm leading-tight font-medium", style.chip)}>
            <Icon className="size-5 shrink-0" aria-hidden="true" />
            {l(category.name)}
          </span>
        )}
        <h3 className="text-base leading-snug font-semibold">
          <Link to={`/product/${product.id}`} className="hover:text-primary">
            {l(product.name)}
          </Link>
        </h3>
        <PendingBadge className="mt-auto" />
      </CardContent>
    </Card>
  );
}
