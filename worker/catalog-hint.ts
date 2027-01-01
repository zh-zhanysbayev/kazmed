/**
 * Подсказка «названия каталога» для system prompt (проход 6.1в, эксперимент).
 * Список строится кодом из src/data/products.ts: id и название на языке запроса, без цен и без демо-карточек.
 * Нужен только для подбора слова поиска, когда find_products вернула пусто; о наличии и ценах
 * модель по нему не отвечает. Включается флагом CATALOG_HINT_ENABLED.
 */

import { listProducts } from "../src/data/access";
import type { Lang } from "../src/i18n/lang";

/** Флаг эксперимента: false — system prompt остаётся прежним, код блока не используется. Выключен после живого прогона 6.1в: на двух вопросах из шести модель перестала вызывать find_products (см. лог 6.1в) */
export const CATALOG_HINT_ENABLED = false;

/** Верхняя граница добавки к запросу, токенов (оценка по символам, см. estimateTokens) */
export const CATALOG_HINT_MAX_TOKENS = 1_000;

/** Грубая оценка с запасом: 3 символа на токен (кириллица и казахский дороже латиницы) */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3);
}

/** Название без скобок («(100 pcs)»): для подбора слова поиска достаточно основы */
function shortName(name: string): string {
  return name.replace(/\s*\([^)]*\)/g, "").trim();
}

function list(lang: Lang): string {
  return listProducts()
    .filter((product) => !product.demoOnly)
    .map((product) => `${product.id}: ${shortName(product.name[lang])}`)
    .join("\n");
}

/** Блок для system prompt. Если вышел длиннее предела, список идёт на английском (он короче всех) */
export function catalogNamesBlock(lang: Lang): string {
  const head =
    "Названия каталога (id: название) нужны только чтобы подобрать слово для find_products, когда поиск пуст: " +
    "по смыслу вопроса выбери подходящее название и повтори поиск словом из него. " +
    "О наличии, ценах и карточках отвечай только по результату find_products, а не по этому списку.";
  const block = (language: Lang) => `${head}\n${list(language)}`;
  const first = block(lang);
  return estimateTokens(first) <= CATALOG_HINT_MAX_TOKENS ? first : block("en");
}

/** system prompt целиком: базовый текст и, если флаг включён, блок названий */
export function buildSystemPrompt(base: string, lang: Lang, enabled: boolean = CATALOG_HINT_ENABLED): string {
  return enabled ? `${base}\n\n${catalogNamesBlock(lang)}` : base;
}
