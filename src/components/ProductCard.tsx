import { Link } from "react-router";
import { ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { getCategory, type Product } from "@/data/products";
import { getCategoryStyle } from "@/lib/category-style";
import { formatPrice } from "@/lib/format";
import { useCart } from "@/lib/cart";
import { cn } from "@/lib/utils";
import { ProductImage } from "./ProductImage";

export function ProductCard({ product }: { product: Product }) {
  const { add } = useCart();
  const category = getCategory(product.categoryId);
  const style = getCategoryStyle(product.categoryId);
  const Icon = style.icon;

  return (
    <Card className={cn("h-full gap-0 py-0", style.hover)}>
      <Link to={`/product/${product.id}`} className="block">
        <ProductImage product={product} />
      </Link>
      <CardContent className="flex flex-1 flex-col items-start gap-2 p-4">
        {category && (
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", style.chip)}>
            <Icon className="size-3.5" aria-hidden="true" />
            {category.name}
          </span>
        )}
        <h3 className="text-base leading-snug font-semibold">
          <Link to={`/product/${product.id}`} className="hover:text-primary">
            {product.name}
          </Link>
        </h3>
        <p className="mt-auto pt-1 text-lg font-bold">{formatPrice(product.price)}</p>
      </CardContent>
      <CardFooter className="border-0 bg-transparent p-4 pt-0">
        <Button type="button" className="w-full" onClick={() => add(product.id)}>
          <ShoppingCart />В корзину
        </Button>
      </CardFooter>
    </Card>
  );
}
