import { Link, useParams } from "react-router";
import { ArrowLeft, ShoppingCart } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getCategory, getProduct } from "@/data/products";
import { formatPrice } from "@/lib/format";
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
          {category && <Badge variant="secondary">{category.name}</Badge>}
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
