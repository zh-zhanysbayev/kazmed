import { useState } from "react";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/i18n";
import type { Product } from "@/data/products";
import { useProductImage } from "@/lib/product-photos";
import { cn } from "@/lib/utils";
import { ProductImage } from "./ProductImage";

/** Главное фото и, если у товара есть дополнительные, ряд миниатюр под ним (кнопки: мышь и клавиатура). */
export function ProductGallery({ product }: { product: Product }) {
  const { t, l } = useI18n();
  const [index, setIndex] = useState(0);
  const mainImage = useProductImage(product);
  const photos = mainImage === null ? [] : [mainImage, ...(product.images ?? [])];
  const current = photos[index] ?? mainImage;

  return (
    <div className="space-y-3">
      <Card className="gap-0 py-0">
        <ProductImage product={product} src={current} />
      </Card>
      {photos.length > 1 && (
        <ul role="group" aria-label={t("product.gallery")} className="flex flex-wrap gap-3">
          {photos.map((photo, i) => (
            <li key={photo}>
              <button
                type="button"
                aria-pressed={i === index}
                aria-label={t("product.photoN", { n: i + 1, total: photos.length })}
                data-gallery-thumb={i}
                onClick={() => setIndex(i)}
                className={cn(
                  "block w-24 overflow-hidden rounded-lg border-2 border-transparent outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
                  i === index && "border-primary",
                )}
              >
                <img
                  src={photo}
                  alt=""
                  width={1200}
                  height={900}
                  loading="lazy"
                  decoding="async"
                  className="inv-keep aspect-[4/3] w-full object-cover"
                />
                <span className="sr-only">{l(product.name)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
