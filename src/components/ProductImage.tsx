import { useI18n } from "@/i18n";
import type { Product } from "@/data/products";
import { getCategoryStyle } from "@/lib/category-style";
import { useProductImage } from "@/lib/product-photos";
import { cn } from "@/lib/utils";

export function ProductImage({
  product,
  className,
  src,
}: {
  product: Pick<Product, "id" | "image" | "categoryId" | "name">;
  className?: string;
  /** Другое фото этого товара (миниатюры на странице товара); по умолчанию главное */
  src?: string | null;
}) {
  const { t, l } = useI18n();
  const mainImage = useProductImage(product);
  if (mainImage === null) {
    const style = getCategoryStyle(product.categoryId);
    const Icon = style.icon;
    return (
      <div
        role="img"
        aria-label={t("product.photoSoon")}
        style={{ backgroundColor: "var(--card)" }}
        className={cn(
          "inv-keep relative flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 overflow-hidden bg-muted text-sm font-medium text-foreground",
          style.gradient,
          className,
        )}
      >
        <span className={cn("flex size-14 items-center justify-center rounded-lg", style.chip)}>
          <Icon className="size-6" aria-hidden="true" />
        </span>
        {t("product.photoSoon")}
      </div>
    );
  }
  return (
    <img
      src={src ?? mainImage}
      alt={l(product.name)}
      width={1200}
      height={900}
      loading="lazy"
      decoding="async"
      className={cn("inv-keep aspect-[4/3] w-full object-cover", className)}
    />
  );
}
