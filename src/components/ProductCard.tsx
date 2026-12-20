import { Link } from "react-router";
import { getCategory, type Product } from "../data/products";
import { formatPrice } from "../lib/format";
import { useCart } from "../lib/cart";
import { ProductImage } from "./ProductImage";

export function ProductCard({ product }: { product: Product }) {
  const { add } = useCart();
  const category = getCategory(product.categoryId);

  return (
    <article className="card">
      <Link to={`/product/${product.id}`} className="card-link">
        <ProductImage product={product} />
        <p className="card-category">{category?.name}</p>
        <h3 className="card-title">{product.name}</h3>
      </Link>
      <p className="card-price">{formatPrice(product.price)}</p>
      <button type="button" className="btn" onClick={() => add(product.id)}>
        В корзину
      </button>
    </article>
  );
}
