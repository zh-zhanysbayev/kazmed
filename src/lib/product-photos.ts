/**
 * Замена главного фото товара (проход 0.36). Список версий запрашивается один раз при открытии сайта (GET /api/photos).
 * Пока список не пришёл, при ошибке и при медленном ответе (дольше 3 секунд) показывается прежний файл из public/products/:
 * сайт не ломается. src/data/products.ts не меняется.
 */
import { useSyncExternalStore } from "react";
import type { Product } from "@/data/products";

export type PhotoVersions = Readonly<Record<string, number>>;

const NONE: PhotoVersions = {};
const LOAD_TIMEOUT_MS = 3000;
let versions: PhotoVersions = NONE;
let started = false;
const listeners = new Set<() => void>();

/** Оставляет только записи «id товара → целая версия от 1» */
export function sanitizeVersions(data: unknown): PhotoVersions {
  const result: Record<string, number> = {};
  if (typeof data === "object" && data !== null && !Array.isArray(data)) {
    for (const [id, n] of Object.entries(data)) {
      if (typeof n === "number" && Number.isInteger(n) && n >= 1) result[id] = n;
    }
  }
  return result;
}

/** Один запрос за всё время жизни страницы */
export function loadProductPhotos(): void {
  if (started) return;
  started = true;
  void (async () => {
    try {
      const response = await fetch("/api/photos", { signal: AbortSignal.timeout(LOAD_TIMEOUT_MS) });
      if (!response.ok) return;
      const next = sanitizeVersions(await response.json());
      if (Object.keys(next).length === 0) return;
      versions = next;
      listeners.forEach((listener) => listener());
    } catch {
      // Ошибка или медленный ответ: остаётся прежний файл
    }
  })();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePhotoVersions(): PhotoVersions {
  return useSyncExternalStore(subscribe, () => versions, () => NONE);
}

/** Единая функция адреса главного фото: с заменой /api/photo/<id>?v=<n>, иначе прежний product.image */
export function productImageUrl(product: Pick<Product, "id" | "image">, all: PhotoVersions): string | null {
  const n = all[product.id];
  return n === undefined ? product.image : `/api/photo/${encodeURIComponent(product.id)}?v=${n}`;
}

export function useProductImage(product: Pick<Product, "id" | "image">): string | null {
  return productImageUrl(product, usePhotoVersions());
}
