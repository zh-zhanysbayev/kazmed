import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { badgeUnits, catalogPrice } from "../data/order-rules";
import { DEFAULT_VARIANT_ID } from "../data/variant-lookup";
import { addLine, mergeLines, migrateCartV1toV2, normalizeLines, dropVariantRequired, removeLine, setLineQuantity, type CartLine } from "../data/lines";

/** Строка корзины: товар + вариант (V2а, 0.28). Без варианта в данных = `default`. */
export type CartItem = CartLine;

/** Корзина v2: строки с вариантом. Прежний ключ `kazmed-cart` не удаляется, при первом чтении переносится, копия лежит рядом. */
export const CART_KEY = "kazmed-cart-v2";
export const CART_KEY_V1 = "kazmed-cart";
export const CART_BACKUP_KEY = "kazmed-cart-v1-backup";

/** Читает корзину. Нет v2: перенос прежней корзины (копия в CART_BACKUP_KEY, один раз), иначе пусто. Сбой хранилища даёт пустую корзину. */
export function loadCart(): CartItem[] {
  try {
    const stored = localStorage.getItem(CART_KEY);
    if (stored !== null) {
      const parsed: unknown = JSON.parse(stored);
      return dropVariantRequired(mergeLines(normalizeLines(parsed, "cart").lines));
    }
    const old = localStorage.getItem(CART_KEY_V1);
    if (old === null) return [];
    const { lines } = migrateCartV1toV2(old);
    if (localStorage.getItem(CART_BACKUP_KEY) === null) localStorage.setItem(CART_BACKUP_KEY, old);
    return dropVariantRequired(lines);
  } catch {
    return [];
  }
}

/** Сумма корзины в тенге — считается из цен товаров и вариантов, а не хранится текстом. Строка с исчезнувшим вариантом в сумму не входит. */
export function calculateCartTotal(items: CartItem[]): number {
  return items.reduce((sum, item) => {
    const price = catalogPrice(item.productId, item.variantId);
    return price === undefined ? sum : sum + price * item.quantity;
  }, 0);
}

/** Число для значка корзины: у любой строки с коробкой по правилу отпуска коробки, у остальных штуки (см. badgeUnits) */
export function calculateCartCount(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + badgeUnits(item.productId, item.quantity, item.variantId), 0);
}

interface CartContextValue {
  items: CartItem[];
  total: number;
  count: number;
  add: (productId: string, variantId?: string) => void;
  setQuantity: (productId: string, quantity: number, variantId?: string) => void;
  remove: (productId: string, variantId?: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(loadCart);

  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(items));
    } catch {
      // localStorage недоступен — корзина живёт только в памяти
    }
  }, [items]);

  const add = useCallback((productId: string, variantId: string = DEFAULT_VARIANT_ID) => {
    setItems((prev) => addLine(prev, productId, variantId));
  }, []);

  const setQuantity = useCallback((productId: string, quantity: number, variantId: string = DEFAULT_VARIANT_ID) => {
    setItems((prev) => setLineQuantity(prev, productId, quantity, variantId));
  }, []);

  const remove = useCallback((productId: string, variantId: string = DEFAULT_VARIANT_ID) => {
    setItems((prev) => removeLine(prev, productId, variantId));
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      total: calculateCartTotal(items),
      count: calculateCartCount(items),
      add,
      setQuantity,
      remove,
      clear,
    }),
    [items, add, setQuantity, remove, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
