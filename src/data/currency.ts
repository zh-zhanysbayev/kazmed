/**
 * Валюты показа и правило пересчёта: общий код сайта и Worker. Цены хранятся в тенге.
 */

export const CURRENCIES = ["KZT", "RUB", "BYN", "CNY", "USD", "TRY"] as const;
export type Currency = (typeof CURRENCIES)[number];
export type ForeignCurrency = Exclude<Currency, "KZT">;

export function isCurrency(value: unknown): value is Currency {
  return CURRENCIES.includes(value as Currency);
}

export interface Quote {
  /** Тенге за quant единиц валюты */
  rate: number;
  quant: number;
}

/**
 * Правило округления: каждая сумма пересчитывается отдельно из тенге (сумма × quant / rate)
 * и округляется один раз, в конце, до 2 знаков; половина — от нуля (скидки симметричны суммам).
 * Тенге остаются целыми. Курс переводится в целые десятитысячные, чтобы половина не терялась.
 */
export function convert(tenge: number, { rate, quant }: Quote): number {
  const cents = Math.round((Math.abs(tenge) * quant * 1_000_000) / Math.round(rate * 10_000));
  return cents === 0 ? 0 : (Math.sign(tenge) * cents) / 100;
}

/** Ответ GET /api/rates: тенге за одну единицу каждой валюты */
export interface SiteRates {
  /** ДД.ММ.ГГГГ, как в источнике */
  date: string;
  source: string;
  rates: Partial<Record<ForeignCurrency, number>>;
}
