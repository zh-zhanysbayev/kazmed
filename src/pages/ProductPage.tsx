import { Link, useParams } from "react-router";
import { ArrowLeft, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { orderRuleLabel, packLabel, unitPriceLine } from "@/data/order-rules";
import { getCategory, getProduct } from "@/data/products";
import { getCategoryStyle } from "@/lib/category-style";
import { useCurrency } from "@/lib/currency";
import { cn } from "@/lib/utils";
import { useCart } from "@/lib/cart";
import { ProductGallery } from "@/components/ProductGallery";
import { DemoBadge, DisabledCartButton } from "@/components/DemoOnly";

export function ProductPage() {
  const { id } = useParams();
  const { add } = useCart();
  const { t, l, lang } = useI18n();
  const { price } = useCurrency();
  const product = id ? getProduct(id) : undefined;

  if (!product) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl">{t("product.notFound")}</h1>
        <Button asChild variant="outline">
          <Link to="/catalog">
            <ArrowLeft />
            {t("product.returnToCatalog")}
          </Link>
        </Button>
      </div>
    );
  }

  const category = getCategory(product.categoryId);
  const style = getCategoryStyle(product.categoryId);
  const Icon = style.icon;

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link to="/catalog">
          <ArrowLeft />
          {t("product.back")}
        </Link>
      </Button>
      <div className="grid gap-8 md:grid-cols-2">
        <ProductGallery key={product.id} product={product} />
        <div className="flex flex-col items-start gap-4">
          {category && (
            <span className={cn("inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-sm leading-tight font-medium", style.chip)}>
              <Icon className="size-5 shrink-0" aria-hidden="true" />
              {l(category.name)}
            </span>
          )}
          <h1 className="text-3xl">{l(product.name)}</h1>
          <p className="text-base text-muted-foreground">{l(product.description)}</p>
          <p className="text-3xl font-bold">{unitPriceLine(product.id, lang, price) ?? price(product.price)}</p>
          {packLabel(product.id, lang) && (
            <p data-pack-info="" className="text-base text-muted-foreground">
              {packLabel(product.id, lang)}
            </p>
          )}
          {!product.demoOnly && orderRuleLabel(product.id, lang) && (
            <p data-order-rule="" className="text-base text-muted-foreground">
              {orderRuleLabel(product.id, lang)}
            </p>
          )}
          {product.demoOnly ? (
            <>
              <DemoBadge id={`demo-${product.id}`} />
              <DisabledCartButton noteId={`demo-${product.id}`} size="lg" />
            </>
          ) : (
            <Button type="button" size="lg" onClick={() => add(product.id)}>
              <ShoppingCart />
              {t("product.addToCart")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
