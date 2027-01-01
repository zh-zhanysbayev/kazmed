// Слой 0 (проход 0.50): режим демонстрационных данных. Общий файл для сайта и воркера, без импортов.
// Значения читаются ТОЛЬКО через функции ниже: позже их можно будет брать из настройки владельца (/staff),
// не переделывая читателей. Сейчас это константы кода, меняются деплоем (git push), только автором.

/** Показывать ли записи с пометкой `demo: true` (товары и фирмы-заглушки). true: сайт как раньше. */
export const SHOW_DEMO = true;

/** Показывать ли при открытии сайта плашку «Сайт в разработке. Часть данных демонстрационная.» */
export const SHOW_DEMO_NOTICE = true;

/** Меняется деплоем; позже может читаться из настройки владельца */
export function showDemo(): boolean {
  return SHOW_DEMO;
}

/** Меняется деплоем; позже может читаться из настройки владельца */
export function showDemoNotice(): boolean {
  return SHOW_DEMO_NOTICE;
}

/** Предупреждения о сомнительном сочетании настроек (не ошибки; их печатает scripts/check-data-door-0-50.mjs) */
export function modeWarnings(show: boolean = showDemo(), notice: boolean = showDemoNotice()): string[] {
  const warnings: string[] = [];
  if (show && !notice) warnings.push("SHOW_DEMO = true при SHOW_DEMO_NOTICE = false: демо-записи показываются без надписи о демо");
  return warnings;
}
