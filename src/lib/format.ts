import type { Currency } from "../data/currency";
import type { Lang } from "../i18n/lang";

// Для kk взят ru-RU: правила записи чисел те же, а данных kk-KZ в части браузеров нет (получается английский формат)
const NUMBER_LOCALES: Record<Lang, string> = { ru: "ru-RU", kk: "ru-RU", en: "en-US" };

/** Единое форматирование цен сайта: язык интерфейса задаёт формат чисел; тенге целые, остальные с 2 знаками. */
export function formatMoney(value: number, currency: Currency, lang: Lang): string {
  const digits = currency === "KZT" ? 0 : 2;
  return new Intl.NumberFormat(NUMBER_LOCALES[lang], {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

/** Для строки журнала на сервере. Форматирует сумму в тенге: 18900 -> «18 900 ₸» */
export function formatPrice(value: number): string {
  return `${new Intl.NumberFormat("ru-RU").format(value)} ₸`;
}

/** Для строки журнала на сервере. Сумма в другой валюте, всегда 2 знака: 10161.3 -> «10 161,30 RUB» */
export function formatForeign(value: number, code: string): string {
  return `${new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} ${code}`;
}
