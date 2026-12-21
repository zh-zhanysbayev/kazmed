// Русский — основной словарь: его ключи задают тип для kk и en, он же запасной.
import type { PluralForms } from "./lang";

export const ru = {
  "meta.title": "KazMed — медицинские товары и оборудование",
  "meta.description":
    "KazMed — учебный демо-каталог медицинских товаров и оборудования для Казахстана. Цены в тенге.",
  "lang.label": "Язык сайта",

  "nav.home": "Главная",
  "nav.catalog": "Каталог",
  "nav.cart": "Список запроса",
  "nav.about": "О нас",
  "nav.main": "Основная навигация",
  "nav.categories": "Категории",

  "sidebar.label": "Боковая панель",
  "sidebar.collapse": "Свернуть панель",
  "sidebar.open": "Открыть панель",
  "sidebar.menu": "Меню",
  "sidebar.pin": "Закрепить панель",
  "sidebar.unpin": "Открепить панель",

  "settings.button": "Настройки",
  "settings.title": "Настройки сайта",
  "settings.theme": "Тема",
  "settings.themeOption": "Тема: {name}",
  "settings.palette": "Цветовая схема",
  "settings.paletteOption": "Цветовая схема: {name}",
  "settings.mouse": "Мышь",
  "settings.cursor": "Цветной курсор",
  "settings.invert": "Инверсия при наведении",
  "theme.light": "Светлая",
  "theme.contrast": "Контрастная",
  "theme.dark": "Тёмная",
  "palette.clinic": "Клиника",
  "palette.ocean": "Океан",
  "palette.lilac": "Сирень",
  "palette.sunset": "Закат",

  "header.home": "KazMed — на главную",
  "header.search": "Поиск по каталогу",
  "header.cart": {
    one: "Список запроса: {count} товар",
    few: "Список запроса: {count} товара",
    many: "Список запроса: {count} товаров",
    other: "Список запроса: {count} товара",
  },
  "header.menu": "Открыть меню и настройки",
  "header.menuDescription": "Навигация, категории и настройки сайта",
  "common.close": "Закрыть",

  "footer.note": "KazMed — учебный проект. Товары и цены демонстрационные.",
  "footer.version": "Демо-каталог. Версия 0.6 (бета)",
  "footer.repo": "Репозиторий на GitHub",

  "home.title": "Медицинские товары и оборудование для Казахстана",
  "home.subtitle": "От шприцов и тонометров до КТ и МРТ — всё для клиник и частной практики.",
  "home.toCatalog": "Перейти в каталог",
  "home.statsLabel": "Каталог в цифрах",
  "home.statProducts": "Товаров в каталоге",
  "home.statCategories": "Категорий",
  "home.statMin": "Минимальная цена",
  "home.statMax": "Максимальная цена",
  "home.popular": "Популярное",

  "product.addToCart": "В список запроса",
  "product.photoSoon": "Фото готовится",
  "product.notFound": "Товар не найден",
  "product.returnToCatalog": "Вернуться в каталог",
  "product.back": "Назад в каталог",
  "product.demoOnly": "Демо-карточка: товар не продаётся",

  "catalog.filters": "Фильтры",
  "catalog.filtersDescription": "Поиск по названию и категория.",
  "catalog.search": "Поиск",
  "catalog.searchPlaceholder": "Поиск по названию",
  "catalog.category": "Категория",
  "catalog.all": "Все категории",
  "catalog.reset": "Сбросить",
  "catalog.empty": "Ничего не найдено.",

  "cart.empty": "Список запроса пуст.",
  "cart.toCatalog": "В каталог",
  "cart.product": "Товар",
  "cart.price": "Цена",
  "cart.quantity": "Кол-во",
  "cart.sum": "Сумма",
  "cart.quantityFor": "Количество: {name}",
  "cart.remove": "Удалить",
  "cart.removeFor": "Удалить: {name}",
  "cart.clear": "Очистить список запроса",
  "cart.total": "Итого: {total}",

  "credits.title": "Источники фото",
  "credits.note":
    "Фотографии товаров временные, из Wikimedia Commons: они показаны для примера и соответствуют товарам лишь частично. Каждый файл изменён: обрезка до 4:3 и сжатие. Файлы распространяются на условиях своих лицензий.",
  "credits.file": "Файл",
  "credits.author": "Автор",
  "credits.license": "Лицензия",
  "credits.source": "Источник",
  "credits.sourceLink": "Страница файла",

  "notFound.text": "Страница не найдена.",

  "about.intro":
    "KazMed — учебный демо-проект каталога медицинских товаров и оборудования для Казахстана. Это не магазин: товары, описания и цены демонстрационные, купить здесь ничего нельзя.",
  "about.featuresTitle": "Что делает сайт",
  "about.featureCatalog": "Товары по категориям с карточками и ценами в тенге.",
  "about.featureSearch": "Поиск по названию и описанию, фильтр по категории.",
  "about.featureCart": "Количество и итог считаются кодом; список запроса хранится в браузере.",
  "about.deployTitle": "Как это выкладывается",
  "about.deployText":
    "Код лежит на GitHub; каждый push в ветку main собирается и выкладывается на Cloudflare автоматически.",
  "about.contactsTitle": "Контакты",
  "about.contactsNote": "Пока доступен только GitHub; остальные каналы появятся позже.",
  "about.soon": "скоро",
} satisfies Record<string, string | PluralForms>;

export type MessageKey = keyof typeof ru;

/** Тип остальных словарей: пропущенный или лишний ключ ломает сборку. */
export type Dictionary = {
  [K in MessageKey]: (typeof ru)[K] extends string ? string : PluralForms;
};
