import { Link, useParams } from "react-router";
import { getCategory, getProduct } from "../data/products";
import { formatPrice } from "../lib/format";
import { useCart } from "../lib/cart";
import { ProductImage } from "../components/ProductImage";

export function ProductPage() {
  const { id } = useParams();
  const { add } = useCart();
  const product = id ? getProduct(id) : undefined;

  if (!product) {
    return (
      <>
        <h1>Товар не найден</h1>
        <Link to="/catalog">Вернуться в каталог</Link>
      </>
    );
  }

  const category = getCategory(product.categoryId);

  return (
    <div className="product-page">
      <ProductImage product={product} />
      <div>
        <p className="card-category">{category?.name}</p>
        <h1>{product.name}</h1>
        <p>{product.description}</p>
        <p className="card-price">{formatPrice(product.price)}</p>
        <button type="button" className="btn" onClick={() => add(product.id)}>
          В корзину
        </button>
        <p>
          <Link to="/catalog">← Назад в каталог</Link>
        </p>
      </div>
    </div>
  );
}
