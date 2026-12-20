import type { Product } from "../data/products";

export function ProductImage({ product }: { product: Product }) {
  if (product.image === null) {
    return (
      <div className="image-placeholder" role="img" aria-label="Фото готовится">
        Фото готовится
      </div>
    );
  }
  return <img className="product-image" src={product.image} alt={product.name} />;
}
