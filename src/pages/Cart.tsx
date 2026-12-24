import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ShoppingCart, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import { cartUnitNote } from "@/data/order-rules";
import { getProduct } from "@/data/products";
import { useCurrency } from "@/lib/currency";
import { calculateCartTotal, useCart } from "@/lib/cart";
import { StaffRequestForm } from "@/components/StaffRequestForm";
import { clearDraftAfterSubmit } from "@/lib/draft-storage";
import { createCartClearAfterSuccess } from "@/lib/cart-clear";

export function Cart() {
  const { items, setQuantity, remove, clear } = useCart();
  const { t, l, lang } = useI18n();
  const { price } = useCurrency();
  // 0.25: после успешной отправки корзина очищается, но не сразу (пустая корзина размонтирует форму и окно с номером):
  // при закрытии окна успеха или при уходе со страницы
  const [clearAfterSuccess] = useState(() => createCartClearAfterSuccess(clear));
  useEffect(() => () => void clearAfterSuccess.flush(), [clearAfterSuccess]);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-start gap-4">
        <h1 className="text-3xl">{t("nav.cart")}</h1>
        <p className="text-muted-foreground">{t("cart.empty")}</p>
        <Button asChild>
          <Link to="/catalog">
            <ShoppingCart />
            {t("cart.toCatalog")}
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
      aria-label={t("cart.quantityFor", { name })}
      onChange={(e) => setQuantity(productId, Math.floor(Number(e.target.value)) || 1)}
      className="h-10 w-20"
    />
  );

  return (
    <div className="space-y-6">
      <h1 className="text-3xl">{t("nav.cart")}</h1>

      <Card className="hidden gap-0 p-0 md:flex">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-muted/50 text-muted-foreground">
            <tr>
              <th className="px-5 py-3 font-medium">{t("cart.product")}</th>
              <th className="px-5 py-3 font-medium">{t("cart.price")}</th>
              <th className="px-5 py-3 font-medium">{t("cart.quantity")}</th>
              <th className="px-5 py-3 font-medium">{t("cart.sum")}</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ item, product }) => (
              <tr key={product.id} className="border-b last:border-0">
                <td className="px-5 py-4 font-medium">
                  <Link to={`/product/${product.id}`} className="hover:text-primary">
                    {l(product.name)}
                  </Link>
                  {cartUnitNote(product.id, lang) && (
                    <p data-cart-note="" className="mt-1 text-sm font-normal text-muted-foreground">
                      {cartUnitNote(product.id, lang)}
                    </p>
                  )}
                </td>
                <td className="px-5 py-4">{price(product.price)}</td>
                <td className="px-5 py-4">{quantityInput(product.id, l(product.name), item.quantity)}</td>
                <td className="px-5 py-4 font-semibold">
                  {price(product.price * item.quantity)}
                </td>
                <td className="px-5 py-4 text-right">
                  <Button type="button" variant="ghost" size="sm" onClick={() => remove(product.id)}>
                    <Trash2 />
                    {t("cart.remove")}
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
              {l(product.name)}
            </Link>
            <p className="text-sm text-muted-foreground">{price(product.price)}</p>
            {cartUnitNote(product.id, lang) && (
              <p data-cart-note="" className="text-sm text-muted-foreground">
                {cartUnitNote(product.id, lang)}
              </p>
            )}
            <div className="flex items-center justify-between gap-3">
              {quantityInput(product.id, l(product.name), item.quantity)}
              <span className="font-semibold">{price(product.price * item.quantity)}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t("cart.removeFor", { name: l(product.name) })}
                onClick={() => remove(product.id)}
              >
                <Trash2 />
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <StaffRequestForm
            source="request_list"
            items={items.map((item) => ({ productId: item.productId, qty: item.quantity }))}
            className="h-10 px-4"
            onSubmitted={({ items: sent }) => {
              // Сначала запоминаем успех (очистка корзины при закрытии окна), потом черновик: сбой хранилища успех не отменяет
              clearAfterSuccess.markSent();
              clearDraftAfterSubmit(sent, false);
            }}
            onSuccessClosed={() => clearAfterSuccess.flush()}
          />
          <Button type="button" variant="outline" onClick={clear}>
            {t("cart.clear")}
          </Button>
        </div>
        <p className="text-2xl font-bold">{t("cart.total", { total: price(calculateCartTotal(items)) })}</p>
      </div>
    </div>
  );
}
