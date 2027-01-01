import { useState } from "react";
import { Link } from "react-router";
import { ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { useI18n } from "@/i18n";
import { orderRuleLabel, packLabel, unitPriceLine } from "@/data/order-rules";
import { getCategory } from "@/data/access";
import type { Product } from "@/data/products";
import { defaultVariantId, getFromPrice, hasExplicitVariants, hasPriceSpread } from "@/data/variants";
import { getCategoryStyle } from "@/lib/category-style";
import { useCurrency } from "@/lib/currency";
import { useCart } from "@/lib/cart";
import { cn } from "@/lib/utils";
import { ProductImage } from "./ProductImage";
import { DemoBadge, DisabledCartButton } from "./DemoOnly";
import { FirmInfo } from "./FirmInfo";
import { VariantPicker } from "./VariantPicker";

export function ProductCard({ product }: { product: Product }) {
  const { add } = useCart();
  const { t, l, lang } = useI18n();
  const { price } = useCurrency();
  const category = getCategory(product.categoryId);
  const style = getCategoryStyle(product.categoryId);
  const Icon = style.icon;
  // Товар с вариантами (V1): «от X ₸», если цены вариантов разные, иначе точная; упаковка и отпуск показаны в таблице вариантов на странице товара
  const withVariants = hasExplicitVariants(product);
  const [variantId, setVariantId] = useState(() => defaultVariantId(product));
  const rule = product.demoOnly || withVariants ? undefined : orderRuleLabel(product.id, lang);
  // Цена за единицу продажи и упаковка: только у товаров с данными (проход 6.5г), у остальных цена каталога как раньше
  const priceText = withVariants
    ? hasPriceSpread(product)
      ? t("product.priceFrom", { price: price(getFromPrice(product)) })
      : price(getFromPrice(product))
    : (unitPriceLine(product.id, lang, price) ?? price(product.price));
  const pack = withVariants ? undefined : packLabel(product.id, lang);

  return (
    <Card className={cn("inv h-full gap-0 py-0", style.hover)}>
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
        {product.demoOnly && <DemoBadge id={`demo-${product.id}`} />}
        <FirmInfo firmId={product.firmId} />
        <div className="mt-auto pt-1">
          <p className="text-lg font-bold">{priceText}</p>
          {product.priceApprox && (
            <p data-price-approx="" className="text-sm text-muted-foreground">
              {t("product.priceApprox")}
            </p>
          )}
          {pack && (
            <p data-pack-info="" className="text-sm text-muted-foreground">
              {pack}
            </p>
          )}
          {rule && (
            <p data-order-rule="" className="text-sm text-muted-foreground">
              {rule}
            </p>
          )}
        </div>
        {withVariants && !product.demoOnly && <VariantPicker product={product} value={variantId} onChange={setVariantId} />}
      </CardContent>
      <CardFooter className="border-0 bg-transparent p-5 pt-0">
        {product.demoOnly ? (
          <DisabledCartButton noteId={`demo-${product.id}`} className="w-full" />
        ) : (
          <Button type="button" className="w-full" onClick={() => (withVariants ? add(product.id, variantId) : add(product.id))}>
            <ShoppingCart />
            {t("product.addToCart")}
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
