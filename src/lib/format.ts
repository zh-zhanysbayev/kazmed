/** Форматирует сумму в тенге: 18900 -> «18 900 ₸» */
export function formatPrice(value: number): string {
  return `${new Intl.NumberFormat("ru-RU").format(value)} ₸`;
}
