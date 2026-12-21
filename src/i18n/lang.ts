/**
 * Язык сайта: тип, выбор по умолчанию и помощник для многоязычных полей данных.
 * Единственное место с логикой выбора языка. Дубль есть только в инлайн-скрипте index.html
 * (нужен, чтобы <html lang> был верным с первого кадра) — держать в синхроне.
 */
export type Lang = "kk" | "ru" | "en";

export const LANGS: { id: Lang; code: string; name: string }[] = [
  { id: "kk", code: "KK", name: "Қазақша" },
  { id: "ru", code: "RU", name: "Русский" },
  { id: "en", code: "EN", name: "English" },
];

export const LANG_STORAGE_KEY = "kazmed-lang";

/** Пользовательский текст в данных каталога. */
export type Localized = Record<Lang, string>;

/** Формы множественного числа по правилам Intl.PluralRules. */
export interface PluralForms {
  one?: string;
  few?: string;
  many?: string;
  other: string;
}

/** Значение поля на нужном языке; запасной язык — русский. */
export function localize(value: Localized, lang: Lang): string {
  return value[lang] || value.ru;
}

function isLang(value: unknown): value is Lang {
  return value === "kk" || value === "ru" || value === "en";
}

/** kk* → kk, ru* → ru, en* → en, любой другой → ru. */
function detectLang(browserLanguage: string): Lang {
  const prefix = browserLanguage.toLowerCase().slice(0, 2);
  return isLang(prefix) ? prefix : "ru";
}

/** Явный выбор из localStorage, иначе язык браузера (он не сохраняется). */
export function readLang(): Lang {
  try {
    const raw = localStorage.getItem(LANG_STORAGE_KEY);
    if (isLang(raw)) return raw;
  } catch {
    // localStorage недоступен
  }
  return detectLang(navigator.language ?? "");
}
