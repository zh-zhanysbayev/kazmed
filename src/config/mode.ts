// Слой 0 (проход 0.50): режим демонстрационных данных. Общий файл для сайта и воркера, без импортов.
// Значения читаются ТОЛЬКО через функции ниже: позже их можно будет брать из настройки владельца (/staff),
// не переделывая читателей. Сейчас это константы кода, меняются деплоем (git push), только автором.

/** Показывать ли записи с пометкой `demo: true` (товары и фирмы-заглушки). true: сайт как раньше. */
export const SHOW_DEMO = true;

/** Показывать ли при входе на сайт окно «Вход на сайт» с кнопками «Да» / «Нет» (0.51; в 0.50 была плашка) */
export const SHOW_DEMO_NOTICE = true;

/** Меняется деплоем; позже может читаться из настройки владельца */
export function showDemo(): boolean {
  return SHOW_DEMO;
}

/**
 * Адрес сайта-визитки автора для страницы /left (блок «Другие проекты автора», 0.51).
 * Пустая строка: блок не выводится совсем. Автор даст адрес, константа меняется деплоем.
 */
export const AUTHOR_SITE_URL = "";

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
