// Слой 1 (проход 0.50): «дверь к данным». Единственное место, через которое сайт и воркер читают записи
// (товары, фирмы, карточки «данные уточняются»). Здесь стоит фильтр по SHOW_DEMO (src/config/mode.ts) и здесь
// убирается пометка `demo` с записей, уходящих клиенту и консультанту. Читатели фильтр не копируют.
//
// Интерфейс не знает, откуда данные: сейчас это файлы src/data/*.ts, позже может быть база D1; формы записей
// от этого не меняются. Пометка `demo: true` ставится ЯВНО на конкретные записи: записи без пометки реальные,
// логики «нет поля = демо» нет и быть не должно.
//
// Выходы двери:
//   list*/get*          клиент и консультант: без записей demo при SHOW_DEMO = false, поле `demo` убрано
//   list*ForOwner/get*ForOwner   кабинет владельца (/staff): все записи, поле `demo` сохранено

import { showDemo } from "../config/mode";
import { categories, getCategory, products as sourceProducts, type Product } from "./products";
import { firms as sourceFirms, firmMonogram, type Firm } from "./firms";
import { pendingProducts as sourcePending, type PendingProduct } from "./pending-products";

interface Marked {
  id: string;
  demo?: true;
}

/** Запись так, как её видят клиент и консультант: без поля `demo` */
export type Clean<T> = Omit<T, "demo">;
export type PublicProduct = Clean<Product>;
export type PublicFirm = Clean<Firm>;
export type PublicPending = Clean<PendingProduct>;

function withoutMark<T extends Marked>(record: T): Clean<T> {
  if (!("demo" in record)) return record;
  const { demo: _demo, ...rest } = record;
  return rest;
}

/** Дверь к одному виду записей; `show` читается при каждом обращении (позже может быть настройкой владельца) */
export function createRecordDoor<T extends Marked>(records: readonly T[], show: () => boolean) {
  const byId = new Map<string, T>();
  for (const record of records) if (!byId.has(record.id)) byId.set(record.id, record);
  const cleaned = new Map<T, Clean<T>>();
  const clean = (record: T): Clean<T> => {
    let value = cleaned.get(record);
    if (value === undefined) {
      value = withoutMark(record);
      cleaned.set(record, value);
    }
    return value;
  };
  // Единственный фильтр: запись показывается, если пометки demo нет или демо разрешено
  const visible = (record: T) => record.demo !== true || show();
  return {
    list: (): Clean<T>[] => records.filter(visible).map(clean),
    get: (id: string): Clean<T> | undefined => {
      const record = byId.get(id);
      return record !== undefined && visible(record) ? clean(record) : undefined;
    },
    listForOwner: (): T[] => records.slice(),
    getForOwner: (id: string): T | undefined => byId.get(id),
  };
}

const productDoor = createRecordDoor<Product>(sourceProducts, showDemo);
const firmDoor = createRecordDoor<Firm>(sourceFirms, showDemo);
const pendingDoor = createRecordDoor<PendingProduct>(sourcePending, showDemo);

// Клиент и консультант
export const listProducts = productDoor.list;
export const getProduct = productDoor.get;
export const listFirms = firmDoor.list;
export const getFirm = (id: string | undefined): PublicFirm | undefined => (id === undefined ? undefined : firmDoor.get(id));
export const listPending = pendingDoor.list;
export const getPending = pendingDoor.get;

// Кабинет владельца (/staff): записи с полем `demo`
export const listProductsForOwner = productDoor.listForOwner;
export const getProductForOwner = productDoor.getForOwner;
export const listFirmsForOwner = firmDoor.listForOwner;
export const getFirmForOwner = (id: string | undefined): Firm | undefined => (id === undefined ? undefined : firmDoor.getForOwner(id));

// Категории: не демо-записи, пометки нет; идут через дверь, чтобы читатель знал одно место
export { categories, getCategory, firmMonogram };

// 0.52: режим данных для серверного журнала консультанта (worker/consult-log.ts); единственное, что дверь отдаёт сверх записей.
// Воркер вызывает эту функцию, а не showDemo(): SHOW_DEMO и showDemo читаются только в mode.ts и здесь.
export function dataMode(): "demo_visible" | "real_only" {
  return showDemo() ? "demo_visible" : "real_only";
}
