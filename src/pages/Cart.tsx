import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ShoppingCart, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import { cartUnitNote, catalogPrice, normalizeCartQuantity } from "@/data/order-rules";
import { getProduct } from "@/data/products";
import { getVariant } from "@/data/variant-lookup";
import { partitionUnconfirmed, wireVariantId, type ConfirmReason } from "@/data/lines";
import { useCurrency } from "@/lib/currency";
import { calculateCartTotal, useCart } from "@/lib/cart";
import { StaffRequestForm } from "@/components/StaffRequestForm";
import { clearDraftAfterSubmit } from "@/lib/draft-storage";
import { createCartClearAfterSuccess } from "@/lib/cart-clear";

/**
 * Поле количества (0.44): пока поле редактируется, текст может быть пустым или неполным, сумма не меняется;
 * допустимое значение (минимум и шаг правила отпуска) записывается при уходе из поля и по Enter.
 * Значение, которое сразу допустимо, записывается без ожидания.
 */
function QuantityField({
  productId,
  variantId,
  quantity,
  label,
  onCommit,
}: {
  productId: string;
  variantId: string;
  quantity: number;
  label: string;
  onCommit: (quantity: number) => void;
}) {
  const [text, setText] = useState(String(quantity));
  useEffect(() => setText(String(quantity)), [quantity]);

  function commit(raw: string) {
    const normalized = normalizeCartQuantity(productId, raw.trim() === "" ? NaN : Number(raw), variantId);
    setText(String(normalized));
    if (normalized !== quantity) onCommit(normalized);
  }

  return (
    <Input
      type="number"
      min={1}
      value={text}
      aria-label={label}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        const n = Number(raw);
        if (raw.trim() !== "" && Number.isInteger(n) && n >= 1 && normalizeCartQuantity(productId, n, variantId) === n && n !== quantity) onCommit(n);
      }}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit(e.currentTarget.value);
      }}
      className="h-10 w-20"
    />
  );
}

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

  // V2а: строка с исчезнувшим вариантом не удаляется молча: она помечена, не входит в итог и блокирует отправку заявки
  const { unconfirmed } = partitionUnconfirmed(items);
  const reasons = new Map<(typeof items)[number], ConfirmReason>(unconfirmed.map(({ line, reason }) => [line, reason]));
  const rows = items.flatMap((item) => {
    const product = getProduct(item.productId);
    if (!product) return [];
    const variant = getVariant(product, item.variantId);
    // Подпись варианта только у варианта, отличного от default: строка default выглядит как раньше
    const variantLabel = variant?.label ? l(variant.label) : null;
    const reason = reasons.get(item);
    return [{ item, product, variantLabel, reason, key: `${item.productId}::${item.variantId}` }];
  });
  const lineNotice = (name: string, item: (typeof items)[number], reason: ConfirmReason | undefined) =>
    reason && (
      <p data-variant-unconfirmed={reason} className="mt-1 text-sm font-normal text-destructive">
        {t(reason === "variant_removed" ? "variant.removed" : "variant.required", { name, variant: item.variantId })}
      </p>
    );

  const quantityInput = (productId: string, name: string, quantity: number, variantId: string) => (
    <QuantityField
      productId={productId}
      variantId={variantId}
      quantity={quantity}
      label={t("cart.quantityFor", { name })}
      onCommit={(q) => setQuantity(productId, q, variantId)}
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
            {rows.map(({ item, product, variantLabel, reason, key }) => (
              <tr key={key} className="border-b last:border-0">
                <td className="px-5 py-4 font-medium">
                  <Link to={`/product/${product.id}`} className="hover:text-primary">
                    {l(product.name)}
                  </Link>
                  {variantLabel && (
                    <p data-cart-variant="" className="mt-1 text-sm font-normal text-muted-foreground">
                      {variantLabel}
                    </p>
                  )}
                  {cartUnitNote(product.id, lang, item.variantId) && (
                    <p data-cart-note="" className="mt-1 text-sm font-normal text-muted-foreground">
                      {cartUnitNote(product.id, lang, item.variantId)}
                    </p>
                  )}
                  {lineNotice(l(product.name), item, reason)}
                </td>
                <td className="px-5 py-4">{reason ? "—" : price(catalogPrice(item.productId, item.variantId) ?? product.price)}</td>
                <td className="px-5 py-4">{quantityInput(product.id, variantLabel ? `${l(product.name)}, ${variantLabel}` : l(product.name), item.quantity, item.variantId)}</td>
                <td className="px-5 py-4 font-semibold">
                  {reason ? "—" : price((catalogPrice(item.productId, item.variantId) ?? product.price) * item.quantity)}
                </td>
                <td className="px-5 py-4 text-right">
                  <Button type="button" variant="ghost" size="sm" onClick={() => remove(product.id, item.variantId)}>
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
        {rows.map(({ item, product, variantLabel, reason, key }) => (
          <Card key={key} className="gap-3 p-5">
            <Link to={`/product/${product.id}`} className="font-semibold hover:text-primary">
              {l(product.name)}
            </Link>
            {variantLabel && (
              <p data-cart-variant="" className="text-sm text-muted-foreground">
                {variantLabel}
              </p>
            )}
            <p className="text-sm text-muted-foreground">{reason ? "—" : price(catalogPrice(item.productId, item.variantId) ?? product.price)}</p>
            {cartUnitNote(product.id, lang, item.variantId) && (
              <p data-cart-note="" className="text-sm text-muted-foreground">
                {cartUnitNote(product.id, lang, item.variantId)}
              </p>
            )}
            {lineNotice(l(product.name), item, reason)}
            <div className="flex items-center justify-between gap-3">
              {quantityInput(product.id, variantLabel ? `${l(product.name)}, ${variantLabel}` : l(product.name), item.quantity, item.variantId)}
              <span className="font-semibold">
                {reason ? "—" : price((catalogPrice(item.productId, item.variantId) ?? product.price) * item.quantity)}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t("cart.removeFor", { name: l(product.name) })}
                onClick={() => remove(product.id, item.variantId)}
              >
                <Trash2 />
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {unconfirmed.length > 0 ? (
            <div data-request-blocked="" className="space-y-2">
              <Button type="button" variant="secondary" size="sm" disabled aria-disabled="true" className="h-10 px-4">
                {t("request.button")}
              </Button>
              <p className="text-sm text-destructive">{t("variant.blocked")}</p>
            </div>
          ) : (
          <StaffRequestForm
            source="request_list"
            items={items.map((item) => ({ productId: item.productId, qty: item.quantity, ...wireVariantId(item.productId, item.variantId) }))}
            className="h-10 px-4"
            onSubmitted={({ items: sent }) => {
              // Сначала запоминаем успех (очистка корзины при закрытии окна), потом черновик: сбой хранилища успех не отменяет
              clearAfterSuccess.markSent();
              clearDraftAfterSubmit(sent, false);
            }}
            onSuccessClosed={() => clearAfterSuccess.flush()}
          />
          )}
          <Button type="button" variant="outline" onClick={clear}>
            {t("cart.clear")}
          </Button>
        </div>
        <p className="text-2xl font-bold">{t("cart.total", { total: price(calculateCartTotal(items)) })}</p>
      </div>
    </div>
  );
}
