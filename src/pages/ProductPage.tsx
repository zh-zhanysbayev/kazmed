import { Link, useParams } from "react-router";
import { ArrowLeft, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getCategory, getProduct } from "@/data/products";
import { getCategoryStyle } from "@/lib/category-style";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCart } from "@/lib/cart";
import { ProductImage } from "@/components/ProductImage";

export function ProductPage() {
  const { id } = useParams();
  const { add } = useCart();
  const product = id ? getProduct(id) : undefined;

  if (!product) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl">Товар не найден</h1>
        <Button asChild variant="outline">
          <Link to="/catalog">
            <ArrowLeft />
            Вернуться в каталог
          </Link>
        </Button>
      </div>
    );
  }

  const category = getCategory(product.categoryId);
  const style = getCategoryStyle(product.categoryId);
  const Icon = style.icon;

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link to="/catalog">
          <ArrowLeft />
          Назад в каталог
        </Link>
      </Button>
      <div className="grid gap-8 md:grid-cols-2">
        <Card className="gap-0 py-0">
          <ProductImage product={product} />
        </Card>
        <div className="flex flex-col items-start gap-4">
          {category && (
            <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium", style.chip)}>
              <Icon className="size-4" aria-hidden="true" />
              {category.name}
            </span>
          )}
          <h1 className="text-3xl">{product.name}</h1>
          <p className="text-base text-muted-foreground">{product.description}</p>
          <p className="text-3xl font-bold">{formatPrice(product.price)}</p>
          <Button type="button" size="lg" onClick={() => add(product.id)}>
            <ShoppingCart />В корзину
          </Button>
        </div>
      </div>
    </div>
  );
}
