/** Форматирует сумму в тенге: 18900 -> «18 900 ₸» */
export function formatPrice(value: number): string {
  return `${new Intl.NumberFormat("ru-RU").format(value)} ₸`;
}

/** Сумма в другой валюте, всегда 2 знака: 10161.3 -> «10 161,30 RUB» */
export function formatForeign(value: number, code: string): string {
  return `${new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} ${code}`;
}
