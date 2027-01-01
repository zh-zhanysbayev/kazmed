/**
 * Следующие шаги под ответом консультанта (проход 6.1): какие товары показать карточками,
 * можно ли их считать и список «Вас интересовали эти товары» в браузере посетителя.
 * Кнопки рисует код сайта по содержимому ответа, модель их не создаёт.
 */
import { getProduct } from "@/data/access";
import type { Product } from "@/data/products";

export const SEEN_KEY = "kazmed-consult-seen";
export const MAX_SEEN = 12;
/** Предел количества в расчёте: как в функции calculate_total на сервере */
export const MAX_CALC_QUANTITY = 10_000;

/** Карточки под ответом: только существующие товары; пустой список — кнопок следующего шага нет */
export function cardProducts(ids: unknown): Product[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const found: Product[] = [];
  for (const id of ids) {
    if (typeof id !== "string" || seen.has(id)) continue;
    seen.add(id);
    const product = getProduct(id);
    if (product) found.push(product);
  }
  return found;
}

/** «Посчитать» доступно, только если у товара есть цена и он продаётся (не демо-карточка) */
export function canCalculate(product: Product): boolean {
  return !product.demoOnly && Number.isFinite(product.price) && product.price > 0;
}

/** Количество для расчёта: целое от 1 до предела, иначе null */
export function parseQuantity(text: string): number | null {
  if (!/^\d{1,5}$/.test(text.trim())) return null;
  const value = Number(text);
  return value >= 1 && value <= MAX_CALC_QUANTITY ? value : null;
}

/** Прочитанный список id: хранилище недоступно или испорчено — пустой список */
export function loadSeen(): string[] {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return normalizeSeen(parsed);
  } catch {
    return [];
  }
}

function normalizeSeen(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids = value.filter((id): id is string => typeof id === "string" && getProduct(id) !== undefined);
  return [...new Set(ids)].slice(0, MAX_SEEN);
}

/** Новые id идут вперёд, повторы убираются, не больше MAX_SEEN. Чистая функция: хранилище не трогает. */
export function mergeSeen(current: string[], added: string[]): string[] {
  return normalizeSeen([...added, ...current]);
}

/** Сохраняет список; без хранилища (приватный режим, запрет) молча остаётся в памяти */
export function saveSeen(ids: string[]): void {
  try {
    if (ids.length === 0) localStorage.removeItem(SEEN_KEY);
    else localStorage.setItem(SEEN_KEY, JSON.stringify(ids.slice(0, MAX_SEEN)));
  } catch {
    // localStorage недоступен: список живёт до закрытия окна
  }
}
