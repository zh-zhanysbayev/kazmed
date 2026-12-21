/**
 * Показ итога в другой валюте. Цены витрины в тенге, пересчитывает только код.
 *
 * Единственный источник: Национальный банк РК, веб-сервис «курсы валют на определённую дату».
 * Адрес опубликован на странице https://nationalbank.kz/ru/page/rss (проверено 2026-12-21):
 *   https://nationalbank.kz/rss/get_rates.cfm?fdate=ДД.ММ.ГГГГ
 * XML: <date> — дата, на которую действует курс; в каждом <item> <title> — код валюты,
 * <description> — курс в тенге, <quant> — за сколько единиц (1, 10, 100). На дату, для которой
 * курса нет, вместо списка приходит <info>. Курс на следующий рабочий день устанавливается по
 * торгам на 15:30 по времени Астаны; на выходной сервис отдаёт действующий курс под запрошенной датой.
 */

import { convert, CURRENCIES, type ForeignCurrency, type Quote, type SiteRates } from "../src/data/currency";

export { convert, CURRENCIES, type Currency, type ForeignCurrency } from "../src/data/currency";

const RATES_URL = "https://nationalbank.kz/rss/get_rates.cfm?fdate=";
const RATE_SOURCE = "Национальный банк РК, nationalbank.kz";
const RATE_TIMEOUT_MS = 3_000;
const STALE_AFTER_DAYS = 2;

export interface Rate extends Quote {
  /** ДД.ММ.ГГГГ, как в источнике */
  date: string;
}

interface RatesDay {
  date: string;
  quotes: Map<string, Quote>;
}

/**
 * Кэш в памяти изолята, ключ — сегодняшняя дата в Казахстане: один ответ источника содержит все валюты,
 * курс на дату не меняется. Не Cache API: ему нужен свой ключ-URL и разбор XML на каждом вызове,
 * а на адресах *.workers.dev он не действует. Новый изолят делает один запрос заново. Сбои не кэшируются.
 */
let cached: { day: string; rates: RatesDay } | undefined;

/** Сегодня по времени Казахстана, ДД.ММ.ГГГГ */
export function todayInKazakhstan(now: Date): string {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Asia/Almaty",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(now);
}

export function parseRates(xml: string): RatesDay | null {
  const date = /<date>\s*(\d{2}\.\d{2}\.\d{4})\s*<\/date>/.exec(xml)?.[1];
  if (!date) return null;
  const quotes = new Map<string, Quote>();
  for (const [, item] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const field = (name: string) => new RegExp(`<${name}>\\s*([^<]*?)\\s*</${name}>`).exec(item)?.[1];
    const code = field("title");
    const rate = Number(field("description"));
    const quant = Number(field("quant"));
    if (code && Number.isFinite(rate) && rate > 0 && Number.isInteger(quant) && quant > 0) {
      quotes.set(code, { rate, quant });
    }
  }
  return quotes.size > 0 ? { date, quotes } : null;
}

/** null: курсы недоступны. Один запрос не дольше 3 с, без повторов; выдуманного или запасного курса нет. */
async function loadRates(now: Date): Promise<RatesDay | null> {
  const day = todayInKazakhstan(now);
  let rates = cached?.day === day ? cached.rates : null;
  if (!rates) {
    try {
      const response = await fetch(RATES_URL + day, { signal: AbortSignal.timeout(RATE_TIMEOUT_MS) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      rates = parseRates(await response.text());
      if (!rates) throw new Error("в ответе нет курсов");
      // Неполный список не запоминается: следующий вызов спросит источник заново
      const { quotes } = rates;
      if (CURRENCIES.every((code) => code === "KZT" || quotes.has(code))) cached = { day, rates };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      console.log(JSON.stringify({ event: "rate_unavailable", day, error: reason.slice(0, 120) }));
      return null;
    }
  }
  return rates;
}

export async function getRate(currency: ForeignCurrency, now: Date): Promise<Rate | null> {
  const rates = await loadRates(now);
  const quote = rates?.quotes.get(currency);
  return rates && quote ? { ...quote, date: rates.date } : null;
}

/** Тенге за одну единицу валюты */
const unitRate = ({ rate, quant }: Quote) => Number((rate / quant).toPrecision(12));

/** Курсы всех валют показа для сайта; валюты без курса в ответ не попадают. null: нет ни одной. */
export async function getSiteRates(now: Date): Promise<SiteRates | null> {
  const day = await loadRates(now);
  if (!day) return null;
  const rates: SiteRates["rates"] = {};
  for (const code of CURRENCIES) {
    if (code === "KZT") continue;
    const quote = day.quotes.get(code);
    if (quote) rates[code] = unitRate(quote);
  }
  return Object.keys(rates).length > 0 ? { date: day.date, source: RATE_SOURCE, rates } : null;
}

const dayNumber = (date: string) => {
  const [day, month, year] = date.split(".").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
};

/** Курс старше двух суток относительно сегодняшней даты в Казахстане */
export function isStaleRate(rateDate: string, now: Date): boolean {
  return dayNumber(todayInKazakhstan(now)) - dayNumber(rateDate) > STALE_AFTER_DAYS;
}

interface TengeAmounts {
  lines: { product_id: string; price: number; sum: number }[];
  subtotal: number;
  adjustments: { ruleId: string; amount: number }[];
  total: number;
}

/** Все денежные величины результата в выбранной валюте; модель берёт их отсюда и сама не считает. */
export function toDisplay(currency: ForeignCurrency, rate: Rate, amounts: TengeAmounts) {
  const money = (tenge: number) => convert(tenge, rate);
  return {
    currency,
    total: money(amounts.total),
    /** Тенге за одну единицу валюты */
    rate: unitRate(rate),
    rate_date: rate.date,
    source: RATE_SOURCE,
    approximate: true as const,
    subtotal: money(amounts.subtotal),
    adjustments: amounts.adjustments.map(({ ruleId, amount }) => ({ ruleId, amount: money(amount) })),
    lines: amounts.lines.map(({ product_id, price, sum }) => ({ product_id, price: money(price), sum: money(sum) })),
  };
}
