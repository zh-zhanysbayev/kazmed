import { ImageOff } from "lucide-react";
import type { Product } from "@/data/products";
import { cn } from "@/lib/utils";

export function ProductImage({ product, className }: { product: Product; className?: string }) {
  if (product.image === null) {
    return (
      <div
        role="img"
        aria-label="Фото готовится"
        className={cn(
          "flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-muted text-sm text-muted-foreground",
          className,
        )}
      >
        <ImageOff className="size-7" aria-hidden="true" />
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
