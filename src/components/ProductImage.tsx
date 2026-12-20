import type { Product } from "@/data/products";
import { getCategoryStyle } from "@/lib/category-style";
import { cn } from "@/lib/utils";

export function ProductImage({ product, className }: { product: Product; className?: string }) {
  if (product.image === null) {
    const style = getCategoryStyle(product.categoryId);
    const Icon = style.icon;
    return (
      <div
        role="img"
        aria-label="Фото готовится"
        className={cn(
          "relative flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 overflow-hidden bg-muted text-sm font-medium text-foreground",
          style.gradient,
          className,
        )}
      >
        <span className={cn("flex size-20 items-center justify-center rounded-3xl", style.chip)}>
          <Icon className="size-11" aria-hidden="true" />
        </span>
        Фото готовится
      </div>
    );
  }
  return (
    <img
      src={product.image}
      alt={product.name}
      className={cn("aspect-[4/3] w-full object-cover", className)}
    />
  );
}
