import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Check, Calculator, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { minimumQuantity, orderRuleLabel, packLabel, questionUnit, unitPriceLine } from "@/data/order-rules";
import type { Product } from "@/data/products";
import { useI18n } from "@/i18n";
import { useCart } from "@/lib/cart";
import { canCalculate, MAX_CALC_QUANTITY, parseQuantity } from "@/lib/consult-steps";
import { useCurrency } from "@/lib/currency";

/** Подписи с длинным текстом переносятся, а не обрезаются */
const wrapping = "h-auto min-h-8 max-w-full py-1.5 text-left whitespace-normal";

/** Карточка товара из ответа: «Положить в список запроса» (по 1 шт.) и «Посчитать» */
function CardRow({
  product,
  disabled,
  onCalculate,
  onNavigate,
}: {
  product: Product;
  disabled: boolean;
  onCalculate: (question: string) => void;
  onNavigate: () => void;
}) {
  const { t, l, lang } = useI18n();
  const { price } = useCurrency();
  const { add } = useCart();
  const [added, setAdded] = useState(false);
  const [calculating, setCalculating] = useState(false);
  // Стартовое количество — минимальный отпуск товара (для товаров вне таблицы 1)
  const [quantity, setQuantity] = useState(String(minimumQuantity(product.id)));
  const [invalid, setInvalid] = useState(false);
  const name = l(product.name);
  const rule = product.demoOnly ? undefined : orderRuleLabel(product.id, lang);
  const priceText = unitPriceLine(product.id, lang, price) ?? price(product.price);
  const pack = packLabel(product.id, lang);
  const inputId = `consult-qty-${product.id}`;

  function submit(event: FormEvent) {
    event.preventDefault();
    const count = parseQuantity(quantity);
    if (count === null) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setCalculating(false);
    onCalculate(t("consult.calcQuestion", { n: count, unit: questionUnit(product.id, lang), name: product.name[lang] }));
  }

  return (
    <li data-card={product.id} className="space-y-2 rounded-lg border px-3 py-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <Link to={`/product/${product.id}`} onClick={onNavigate} className="font-medium break-words hover:text-primary">
          {name}
        </Link>
        <span className="text-sm text-muted-foreground tabular-nums">{priceText}</span>
      </div>
      {pack && (
        <p data-pack-info="" className="text-xs text-muted-foreground">
          {pack}
        </p>
      )}
      {rule && (
        <p data-order-rule="" className="text-xs text-muted-foreground">
          {rule}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {!product.demoOnly && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={wrapping}
            aria-label={t("consult.addToListFor", { name })}
            onClick={() => {
              add(product.id);
              setAdded(true);
            }}
          >
            <ShoppingCart aria-hidden="true" />
            {t("consult.addToList")}
          </Button>
        )}
        {canCalculate(product) && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={wrapping}
            aria-label={t("consult.calcFor", { name })}
            aria-expanded={calculating}
            aria-controls={inputId}
            disabled={disabled}
            onClick={() => setCalculating((open) => !open)}
          >
            <Calculator aria-hidden="true" />
            {t("consult.calc")}
          </Button>
        )}
        <span role="status" className="inline-flex items-center gap-1 text-xs text-primary">
          {added && (
            <>
              <Check className="size-4" aria-hidden="true" />
              {t("consult.added")}
            </>
          )}
        </span>
      </div>
      {calculating && canCalculate(product) && (
        <form onSubmit={submit} className="flex flex-wrap items-start gap-2">
          <div className="space-y-1">
            <Input
              id={inputId}
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_CALC_QUANTITY}
              step={1}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              aria-label={t("cart.quantityFor", { name })}
              aria-invalid={invalid}
              aria-describedby={invalid ? `${inputId}-error` : undefined}
              className="h-8 w-28"
              autoFocus
            />
            {invalid && (
              <p id={`${inputId}-error`} role="alert" className="text-xs text-destructive">
                {t("consult.calcInvalid")}
              </p>
            )}
          </div>
          <Button type="submit" size="sm" disabled={disabled}>
            {t("consult.calcGo")}
          </Button>
        </form>
      )}
    </li>
  );
}

/**
 * Следующие шаги под ответом: карточки товаров и ряд «Вопрос по теме» / «Другой вопрос».
 * Показывается только если в ответе есть карточки.
 */
export function NextSteps({
  products,
  disabled,
  onCalculate,
  onFollowUp,
  onAnother,
  onNavigate,
}: {
  products: Product[];
  disabled: boolean;
  onCalculate: (question: string) => void;
  onFollowUp: () => void;
  onAnother: () => void;
  onNavigate: () => void;
}) {
  const { t } = useI18n();
  if (products.length === 0) return null;
  return (
    <div data-next-steps="" className="space-y-2">
      <ul aria-label={t("consult.cards")} className="space-y-2">
        {products.map((product) => (
          <CardRow
            key={product.id}
            product={product}
            disabled={disabled}
            onCalculate={onCalculate}
            onNavigate={onNavigate}
          />
        ))}
      </ul>
      <div role="group" aria-label={t("consult.nextSteps")} className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" size="sm" className={wrapping} onClick={onFollowUp}>
          {t("consult.followUp")}
        </Button>
        <Button type="button" variant="secondary" size="sm" className={wrapping} disabled={disabled} onClick={onAnother}>
          {t("consult.another")}
        </Button>
      </div>
    </div>
  );
}
