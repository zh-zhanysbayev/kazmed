import { Link } from "react-router";
import { getProduct } from "../data/products";
import { formatPrice } from "../lib/format";
import { useCart } from "../lib/cart";

export function Cart() {
  const { items, total, setQuantity, remove, clear } = useCart();

  if (items.length === 0) {
    return (
      <>
        <h1>Корзина</h1>
        <p>Корзина пуста.</p>
        <Link to="/catalog" className="btn">
          В каталог
        </Link>
      </>
    );
  }

  return (
    <>
      <h1>Корзина</h1>
      <table className="cart-table">
        <thead>
          <tr>
            <th>Товар</th>
            <th>Цена</th>
            <th>Кол-во</th>
            <th>Сумма</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const product = getProduct(item.productId);
            if (!product) return null;
            return (
              <tr key={item.productId}>
                <td>
                  <Link to={`/product/${product.id}`}>{product.name}</Link>
                </td>
                <td>{formatPrice(product.price)}</td>
                <td>
                  <input
                    type="number"
                    min={1}
                    value={item.quantity}
                    aria-label={`Количество: ${product.name}`}
                    onChange={(e) =>
                      setQuantity(item.productId, Math.floor(Number(e.target.value)) || 1)
                    }
                  />
                </td>
                <td>{formatPrice(product.price * item.quantity)}</td>
                <td>
                  <button type="button" className="btn btn-link" onClick={() => remove(item.productId)}>
                    Удалить
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="cart-total">Итого: {formatPrice(total)}</p>
      <button type="button" className="btn btn-link" onClick={clear}>
        Очистить корзину
      </button>
    </>
  );
}
