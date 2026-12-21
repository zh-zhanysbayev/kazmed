// Воркер импортирует src/i18n/lang.ts (типы и данные каталога). Там есть функция для браузера,
// обращающаяся к localStorage; в воркере она не вызывается, это объявление только для проверки типов.
declare const localStorage: { getItem(key: string): string | null };
