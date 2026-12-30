import { useId } from "react";
import { useI18n } from "@/i18n";
import { getVariants } from "@/data/variants";
import type { VariantSource } from "@/data/variant-lookup";
import { useCurrency } from "@/lib/currency";
import { cn } from "@/lib/utils";

/**
 * Выбор варианта товара (0.45): крупные кнопки-переключатели (настоящие `input type="radio"`: стрелки и Tab работают без кода),
 * на каждой подпись и цена варианта; ниже строка «Выбрано: подпись, цена» (aria-live). Цену выбранного видно сразу.
 */
export function VariantPicker({
  product,
  value,
  onChange,
  large = false,
}: {
  product: VariantSource;
  value: string;
  onChange: (variantId: string) => void;
  large?: boolean;
}) {
  const { t, lang } = useI18n();
  const { price } = useCurrency();
  const name = useId();
  const variants = getVariants(product);
  const selected = variants.find((variant) => variant.variantId === value) ?? variants[0];
  return (
    <fieldset data-variant-picker="" className="w-full min-w-0 space-y-2">
      <legend className={cn("font-medium", large ? "text-base" : "text-sm")}>{t("product.variantChoose")}</legend>
      <div className="flex flex-wrap gap-2">
        {variants.map((variant) => (
          <label
            key={variant.variantId}
            data-variant-option={variant.variantId}
            className={cn(
              "flex min-h-12 min-w-24 flex-1 cursor-pointer flex-col justify-center rounded-lg border-2 border-border bg-background px-3 py-2 text-foreground",
              "has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground",
              "has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
              large ? "text-lg" : "text-base",
            )}
          >
            <input
              type="radio"
              name={name}
              value={variant.variantId}
              checked={variant.variantId === selected.variantId}
              onChange={() => onChange(variant.variantId)}
              className="sr-only"
            />
            <span className="font-semibold">{variant.label?.[lang] ?? variant.variantId}</span>
            <span className="text-sm">{price(variant.price)}</span>
          </label>
        ))}
      </div>
      <p data-variant-selected="" aria-live="polite" className={cn("font-semibold", large ? "text-lg" : "text-base")}>
        {t("product.variantSelected", { label: selected.label?.[lang] ?? selected.variantId, price: price(selected.price) })}
      </p>
    </fieldset>
  );
}
