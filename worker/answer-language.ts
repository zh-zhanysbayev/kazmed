/**
 * Язык ответа консультанта (проход 6.1д). Язык `lang` приходит в запросе, и код сам напоминает его модели:
 * system prompt, правила и результаты функций написаны по-русски, и без напоминания модель после результата
 * функции продолжает по-русски, даже на английский или казахский вопрос. Названия товаров на нужном языке
 * в результаты уже кладёт код (find_products, calculate_total берут name[lang]).
 */

import type { Lang } from "../src/i18n/lang";

/** Короткое указание на самом языке ответа: так оно сильнее, чем фраза по-русски */
export const REPLY_LANGUAGE_NOTE: Record<Lang, string> = {
  ru: "Ответь клиенту только по-русски.",
  kk: "Клиентке тек қазақ тілінде жауап бер.",
  en: "Reply to the customer in English only.",
};

const LANGUAGE_NAME: Record<Lang, string> = {
  ru: "русский",
  kk: "казахский",
  en: "английский",
};

/** Последняя строка system prompt: правило языка стоит после всех остальных правил */
export function languageRule(lang: Lang): string {
  return (
    `Язык ответа клиенту: ${LANGUAGE_NAME[lang]} (${lang}). Весь текст ответа пиши только на этом языке, ` +
    "даже если эти правила, аргументы и результаты функций на русском; названия товаров бери из результатов функций как есть: " +
    `в них они уже на этом языке. ${REPLY_LANGUAGE_NOTE[lang]}`
  );
}

/** System prompt с правилом языка последней строкой */
export function withLanguageRule(prompt: string, lang: Lang): string {
  return `${prompt}\n\n${languageRule(lang)}`;
}

/** Результат функции для модели: к объекту добавлены язык ответа и указание. Результат для журнала и карточек не меняется. */
export function withReplyLanguage(result: unknown, lang: Lang): unknown {
  if (typeof result !== "object" || result === null || Array.isArray(result)) return result;
  return { ...result, reply_language: lang, reply_language_note: REPLY_LANGUAGE_NOTE[lang] };
}
