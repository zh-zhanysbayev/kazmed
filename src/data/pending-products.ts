// ДЕМО-ДАННЫЕ. Механизм «данные уточняются» (карточка без цены, плашка «Цена и условия уточняются»). С прохода 0.43 массив пуст:
// все 76 карточек, что были здесь в 0.41, получили цену, фирму и правило отпуска и живут в products-priced.ts.
// Механизм оставлен: чтобы добавить карточку «данные уточняются», добавьте объект в массив (описание на трёх языках, image: null).

import type { CategoryId } from "./products";
import type { Localized } from "../i18n/lang";

export interface PendingProduct {
  id: string;
  name: Localized;
  categoryId: CategoryId;
  /** Данные уточняются: нет цены, единицы, упаковки и правила отпуска */
  pending: true;
  description: Localized;
  /** ★ необходимое, ○ желательное (пометка из расширенного каталога) или null */
  priority: "★" | "○" | null;
  /** Фото пока нет */
  image: null;
  /** Пометка «запись-заглушка» (слой 1, 0.50): ставится явно; нет поля = реальная запись */
  demo?: true;
}

export const pendingProducts: PendingProduct[] = [];

export function getPending(id: string): PendingProduct | undefined {
  return pendingProducts.find((p) => p.id === id);
}
