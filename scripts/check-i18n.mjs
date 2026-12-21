// Проверка словарей и многоязычных данных. Только Node (22.18+: сам читает .ts).
//   node scripts/check-i18n.mjs            — проверка, при нарушении код выхода 1
//   node scripts/check-i18n.mjs --review   — проверка и docs/i18n-review-kk.md для вычитки
import { writeFileSync } from "node:fs";
import { en } from "../src/i18n/en.ts";
import { kk } from "../src/i18n/kk.ts";
import { ru } from "../src/i18n/ru.ts";
import { categories, products } from "../src/data/products.ts";

const errors = [];
const forms = (value) => (typeof value === "string" ? [value] : Object.values(value ?? {}));
const placeholders = (text) => [...new Set(text.match(/\{[^}]*\}/g) ?? [])].sort().join(",");

function check(where, values) {
  const expected = placeholders(forms(values.ru).join(" "));
  for (const [lang, value] of Object.entries(values)) {
    if (value === undefined) {
      errors.push(`${where}: нет значения ${lang}`);
      continue;
    }
    if (forms(value).length === 0) errors.push(`${where}: пустое значение ${lang}`);
    for (const text of forms(value)) {
      if (typeof text !== "string" || text.trim() === "") errors.push(`${where}: пустое значение ${lang}`);
      else {
        if (placeholders(text) !== expected) errors.push(`${where}: подстановки ${lang} не совпадают с ru (${expected})`);
        if (lang === "en" && /\p{Script=Cyrillic}/u.test(text)) errors.push(`${where}: кириллица в en`);
      }
    }
  }
}

const keys = new Set([...Object.keys(ru), ...Object.keys(kk), ...Object.keys(en)]);
for (const key of keys) check(key, { ru: ru[key], kk: kk[key], en: en[key] });

const entries = [...categories, ...products];
for (const item of entries) {
  for (const field of ["name", "description"]) check(`data ${item.id}.${field}`, item[field]);
}

if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`check:i18n: ${keys.size} ключей и ${entries.length} записей данных на ru, kk, en — нарушений нет`);

if (process.argv.includes("--review")) {
  const cell = (value) =>
    (typeof value === "string" ? value : Object.entries(value).map(([form, t]) => `${form}: ${t}`).join("; "))
      .replaceAll("|", "\\|");
  const lines = [
    "# Вычитка казахского перевода",
    "",
    "Файл сформирован скриптом: `node scripts/check-i18n.mjs --review`. Правки вносятся в `src/i18n/kk.ts` и `src/data/products.ts`, а не сюда.",
    "",
    "## Сомнительные места",
    "",
    "### Новые позиции (каталог 62)",
    "",
    "- «Жүргіш тірек» (ходунки): есть варианты «ходунки», «жүру тірегі».",
    "- «Ойылуға қарсы матрас» (противопролежневый): возможен «төсек жарасына қарсы матрас».",
    "- «Балдақтар» (костыли), «Медициналық қалқа (ширма)» (ширма).",
    "- «Эсмарх жгуты», «Тактикалық турникет», «бұрап тартатын тетігі» (затяжной вороток).",
    "- «Жеке таңу пакеті», «таңу материалы», «таңу құралдары» (перевязочные).",
    "- «Дәрі қобдишасы» (аптечка), «қалташа» (подсумок), «Сым шина» (проволочная шина).",
    "- «Құтқару термокөрпесі» (термоодеяло), «Операциялық шам / шырақ» (лампа операционная).",
    "- «Спиртті майлықтар» (спиртовые салфетки), «Резеңке баулы» (на резинках), «дәке бинт».",
    "- «Көз түбі» (глазное дно), «Бой өлшегіші бар таразы» (весы с ростомером).",
    "- «Көлемі өзгермелі дозатор», «Алынатын көлемі реттелетін қол пипеткасы».",
    "- «Сутегі асқын тотығы» (перекись водорода), «сұйылтуға арналған» (для разведения), «Дәрі-дәрмектер жиынтығы».",
    "- «Дәрумендер банкасы»: вместо «банка» возможно «құты». «Демо-карточка: тауар сатылмайды».",
    "- Порядок слов в названиях с брендом («CALOK-B гемостатигі», «Salewa First Aid Kit дәрі қобдишасы»): проверить, естественно ли.",
    "",
    "### Интерфейс и прежние позиции",
    "",
    "- Названия цветовых схем: «Сирень» оставлено заимствованием «Сирень», «Закат» переведён как «Күн батуы», «Океан» как «Мұхит».",
    "- «Тақырып» для темы оформления: так переводят в интерфейсах, но слово значит и «заголовок».",
    "- «Үстіне апарғанда инверсия» (инверсия при наведении) и «Тінтуір» (мышь).",
    "- «Бүйірлік тақта», «Тақтаны бекіту / босату / жию» (боковая панель, закрепить, открепить, свернуть).",
    "- «Нұсқа» (версия) и «демонстрациялық / көрсетілім үшін берілген» (демонстрационный).",
    "- «64 кесінділі компьютерлік томограф» (64 среза): возможны «64 қималы», «64 кесікті».",
    "- «Кресло-арба» (кресло-коляска) и «кушетка»: взяты бытующие формы, есть варианты «мүгедектер арбасы», «төсек-орындық».",
    "- «УДЗ аппараты» (УЗИ), «МРТ / КТ» оставлены как в русской практике.",
    "- «Нитрилді қарау қолғаптары», «ұнтақсыз» (неопудренные), «Жанаспайтын» (бесконтактный).",
    "- «Иыққа тағылатын манжета» (манжета на плечо).",
    "- Вежливые формы: кнопки и подписи названы отглагольными именами («Өту», «Оралу», «Тазарту»), а не повелительным «өтіңіз»; проверить, устраивает ли.",
    "- «Себетке» (кнопка «В корзину») и «Каталогқа» без глагола.",
    "",
    "## Интерфейс",
    "",
    "Перевод на казахский выполнен ИИ, носителем языка не вычитан.",
    "",
    "| ключ | русский | казахский |",
    "| --- | --- | --- |",
    ...Object.keys(ru).map((key) => `| ${key} | ${cell(ru[key])} | ${cell(kk[key])} |`),
    "",
    "## Товары и категории",
    "",
    "| id | ru | kk |",
    "| --- | --- | --- |",
    ...entries.flatMap((item) => [
      `| ${item.id} (название) | ${cell(item.name.ru)} | ${cell(item.name.kk)} |`,
      `| ${item.id} (описание) | ${cell(item.description.ru)} | ${cell(item.description.kk)} |`,
    ]),
    "",
  ];
  writeFileSync(new URL("../docs/i18n-review-kk.md", import.meta.url), lines.join("\n"));
  console.log("docs/i18n-review-kk.md записан");
}
