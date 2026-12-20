import { Link } from "react-router";
import { ShoppingCart, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getProduct } from "@/data/products";
import { formatPrice } from "@/lib/format";
import { calculateCartTotal, useCart } from "@/lib/cart";

export function Cart() {
  const { items, setQuantity, remove, clear } = useCart();

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-start gap-4">
        <h1 className="text-3xl">Корзина</h1>
        <p className="text-muted-foreground">Корзина пуста.</p>
        <Button asChild>
          <Link to="/catalog">
            <ShoppingCart />В каталог
          </Link>
        </Button>
      </div>
    );
  }

  const rows = items.flatMap((item) => {
    const product = getProduct(item.productId);
    return product ? [{ item, product }] : [];
  });

  const quantityInput = (productId: string, name: string, quantity: number) => (
    <Input
      type="number"
      min={1}
      value={quantity}
      aria-label={`Количество: ${name}`}
      onChange={(e) => setQuantity(productId, Math.floor(Number(e.target.value)) || 1)}
      className="h-10 w-20"
    />
  );

  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Корзина</h1>

      <Card className="hidden gap-0 p-0 md:flex">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-muted/50 text-muted-foreground">
            <tr>
              <th className="px-5 py-3 font-medium">Товар</th>
              <th className="px-5 py-3 font-medium">Цена</th>
              <th className="px-5 py-3 font-medium">Кол-во</th>
              <th className="px-5 py-3 font-medium">Сумма</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ item, product }) => (
              <tr key={product.id} className="border-b last:border-0">
                <td className="px-5 py-4 font-medium">
                  <Link to={`/product/${product.id}`} className="hover:text-primary">
                    {product.name}
                  </Link>
                </td>
                <td className="px-5 py-4">{formatPrice(product.price)}</td>
                <td className="px-5 py-4">{quantityInput(product.id, product.name, item.quantity)}</td>
                <td className="px-5 py-4 font-semibold">
                  {formatPrice(product.price * item.quantity)}
                </td>
                <td className="px-5 py-4 text-right">
                  <Button type="button" variant="ghost" size="sm" onClick={() => remove(product.id)}>
                    <Trash2 />
                    Удалить
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <div className="space-y-3 md:hidden">
        {rows.map(({ item, product }) => (
          <Card key={product.id} className="gap-3 p-5">
            <Link to={`/product/${product.id}`} className="font-semibold hover:text-primary">
              {product.name}
            </Link>
            <p className="text-sm text-muted-foreground">{formatPrice(product.price)}</p>
            <div className="flex items-center justify-between gap-3">
              {quantityInput(product.id, product.name, item.quantity)}
              <span className="font-semibold">{formatPrice(product.price * item.quantity)}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Удалить: ${product.name}`}
                onClick={() => remove(product.id)}
              >
                <Trash2 />
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <Button type="button" variant="outline" onClick={clear}>
          Очистить корзину
        </Button>
        <p className="text-2xl font-bold">Итого: {formatPrice(calculateCartTotal(items))}</p>
      </div>
    </div>
  );
}
