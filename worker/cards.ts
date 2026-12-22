/**
 * Карточки товаров в ответе консультанта (проход 6.1). Какие товары показать под ответом, решает код:
 * модель карточек не создаёт, она только пишет текст. Вызовы функций и ответ воркер уже знает.
 */

import { getProduct } from "../src/data/products";
import type { Lang } from "../src/i18n/lang";

/** Не больше карточек под одним ответом (столько же отдаёт find_products) */
export const MAX_CARDS = 8;
/** Если ни одно название в тексте ответа не узнано, показывается столько первых найденных */
export const FALLBACK_CARDS = 4;

/** Инструкция модели, когда find_products ничего не нашла, а она ответила без повторного поиска. Один раз на запрос. */
export const DEEPEN_INSTRUCTION =
  "Ничего не найдено. Перечитай вопрос клиента и свой ответ, переформулируй поиск " +
  "(синонимы, перевод, ближайшее по названию) и вызови find_products ещё раз. " +
  "В итоговом ответе не упоминай ни этот повтор, ни прежний поиск.";

/** Честный ответ, если и повторный поиск пуст. Без обещаний передать запрос персоналу. */
export const NOT_FOUND_ANSWER: Record<Lang, string> = {
  ru: "В каталоге ничего подходящего не нашлось. Уточните, пожалуйста, вопрос: название товара, категорию или для чего он нужен.",
  kk: "Каталогтан сәйкес ештеңе табылмады. Сұрағыңызды нақтылаңыз: тауардың атауын, санатын немесе не үшін қажет екенін жазыңыз.",
  en: "Nothing suitable was found in the catalog. Please clarify your question: the product name, its category or what it is for.",
};

function normalize(text: string): string {
  return text.toLowerCase().replaceAll("ё", "е").replace(/\s+/g, " ").trim();
}

/** Названия на всех языках, целиком и без скобок: модель отвечает на языке вопроса, а не сайта */
function nameForms(id: string): string[] {
  const product = getProduct(id);
  if (!product) return [];
  return Object.values(product.name).flatMap((name) => {
    const short = name.replace(/\([^)]*\)/g, " ");
    return [normalize(name), normalize(short)].filter((form) => form.length >= 3);
  });
}

/**
 * Карточки под ответом. Кандидаты: товары, которые вернула find_products или которые вошли в расчёт.
 * Остаются те, чьё название встречается в тексте ответа; если таких нет, первые найденные.
 * Пустой список — карточек и кнопок следующего шага нет.
 */
export function pickCards(candidates: string[], answer: string): string[] {
  const unique = [...new Set(candidates)].filter((id) => getProduct(id) !== undefined);
  if (unique.length === 0) return [];
  const text = normalize(answer);
  const mentioned = unique.filter((id) => nameForms(id).some((form) => text.includes(form)));
  return (mentioned.length > 0 ? mentioned : unique.slice(0, FALLBACK_CARDS)).slice(0, MAX_CARDS);
}
