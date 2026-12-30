import { useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { FirmInfo } from "@/components/FirmInfo";
import { PendingBadge } from "@/components/PendingCard";
import { ProductImage } from "@/components/ProductImage";
import { getPending, type PendingProduct } from "@/data/pending-products";
import { orderRuleLabel, packLabel, unitPriceLine } from "@/data/order-rules";
import { getCategory, getProduct } from "@/data/products";
import { defaultVariantId, getFromPrice, hasExplicitVariants, hasPriceSpread, variantRows } from "@/data/variants";
import { getCategoryStyle } from "@/lib/category-style";
import { useCurrency } from "@/lib/currency";
import { cn } from "@/lib/utils";
import { useCart } from "@/lib/cart";
import { ProductGallery } from "@/components/ProductGallery";
import { VariantPicker } from "@/components/VariantPicker";
import { DemoBadge, DisabledCartButton } from "@/components/DemoOnly";

/** Страница карточки «данные уточняются»: название, категория, плашка; без цены, единицы, правил отпуска и кнопки заказа */
function PendingPage({ product }: { product: PendingProduct }) {
  const { t, l } = useI18n();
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
        <ProductImage product={product} className="rounded-2xl" />
        <div className="flex flex-col items-start gap-4" data-pending-page="">
          {category && (
            <span className={cn("inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-sm leading-tight font-medium", style.chip)}>
              <Icon className="size-5 shrink-0" aria-hidden="true" />
              {l(category.name)}
            </span>
          )}
          <h1 className="text-3xl">{l(product.name)}</h1>
          <PendingBadge />
          <p className="text-base text-muted-foreground">{l(product.description)}</p>
        </div>
      </div>
    </div>
  );
}

export function ProductPage() {
  const { id } = useParams();
  const { add } = useCart();
  const { t, l, lang } = useI18n();
  const { price } = useCurrency();
  const product = id ? getProduct(id) : undefined;
  const pending = !product && id ? getPending(id) : undefined;
  // Выбранный вариант помнится вместе с id товара: при переходе на другую карточку выбор сбрасывается на самый дешёвый
  const [chosen, setChosen] = useState<{ productId: string; variantId: string } | null>(null);

  if (pending) return <PendingPage product={pending} />;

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
  // Товар с вариантами (V1): таблица вариантов с точной ценой и правилом отпуска каждого; без вариантов страница как раньше
  const withVariants = hasExplicitVariants(product);
  const variantId = chosen?.productId === product.id ? chosen.variantId : defaultVariantId(product);
  const rows = withVariants ? variantRows(product, lang, price) : [];
  const single = rows.length === 1 ? rows[0] : undefined;
  const headlinePrice = !withVariants
    ? (unitPriceLine(product.id, lang, price) ?? price(product.price))
    : single
      ? single.priceLine
      : hasPriceSpread(product)
        ? t("product.priceFrom", { price: price(getFromPrice(product)) })
        : price(getFromPrice(product));
  const packText = withVariants ? single?.pack : packLabel(product.id, lang);
  const ruleText = product.demoOnly ? undefined : withVariants ? single?.rule : orderRuleLabel(product.id, lang);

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
          <FirmInfo firmId={product.firmId} className="text-base" />
          <p className="text-3xl font-bold">{headlinePrice}</p>
          {product.priceApprox && (
            <p data-price-approx="" className="text-base text-muted-foreground">
              {t("product.priceApprox")}
            </p>
          )}
          {packText && (
            <p data-pack-info="" className="text-base text-muted-foreground">
              {packText}
            </p>
          )}
          {ruleText && (
            <p data-order-rule="" className="text-base text-muted-foreground">
              {ruleText}
            </p>
          )}
          {rows.some((row) => row.rule || row.pack) && rows.length > 1 && (
            <div data-variants="" className="w-full overflow-x-auto rounded-lg border">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">{t("product.variantsCaption")}</caption>
                <thead className="border-b bg-muted/50 text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">{t("product.variantName")}</th>
                    <th scope="col" className="px-4 py-3 font-medium">{t("product.variantPrice")}</th>
                    <th scope="col" className="px-4 py-3 font-medium">{t("product.variantRule")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.variantId} data-variant={row.variantId} className="border-b last:border-0">
                      <th scope="row" className="px-4 py-3 font-medium">{row.label}</th>
                      <td className="px-4 py-3">{row.priceLine}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {row.rule}
                        {row.pack && <span className="block">{row.pack}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {withVariants && !product.demoOnly && <VariantPicker product={product} value={variantId} onChange={(next) => setChosen({ productId: product.id, variantId: next })} large />}
          {product.demoOnly ? (
            <>
              <DemoBadge id={`demo-${product.id}`} />
              <DisabledCartButton noteId={`demo-${product.id}`} size="lg" />
            </>
          ) : (
            <Button type="button" size="lg" onClick={() => (withVariants ? add(product.id, variantId) : add(product.id))}>
              <ShoppingCart />
              {t("product.addToCart")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
