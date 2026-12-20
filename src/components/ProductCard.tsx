import { Link } from "react-router";
import { ShoppingCart } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { getCategory, type Product } from "@/data/products";
import { formatPrice } from "@/lib/format";
import { useCart } from "@/lib/cart";
import { ProductImage } from "./ProductImage";

export function ProductCard({ product }: { product: Product }) {
  const { add } = useCart();
  const category = getCategory(product.categoryId);

  return (
    <Card className="h-full gap-0 py-0 transition-shadow hover:shadow-soft-lg">
      <Link to={`/product/${product.id}`} className="block">
        <ProductImage product={product} />
      </Link>
      <CardContent className="flex flex-1 flex-col items-start gap-2 p-4">
        {category && <Badge variant="secondary">{category.name}</Badge>}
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
