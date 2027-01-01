// Проверки 0.51: тексты без слов о демо и окно входа «Да» / «Нет».
//   node scripts/check-texts-gate-0-51.mjs [корень проекта]
import { check, finish, load, read } from "./check-lib.mjs";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { ROOT } from "./check-lib.mjs";

const { ru } = await load("src/i18n/ru.ts");
const { kk } = await load("src/i18n/kk.ts");
const { en } = await load("src/i18n/en.ts");
const dicts = { ru, kk, en };
const { products } = await load("src/data/products.ts");
const { firms } = await load("src/data/firms.ts");
const company = await load("src/data/company.ts");
const { categories } = await load("src/data/products.ts");

// Слова о демо: ru, kk, en
const DEMO_RX = /демо|demo|демонстрац|учебн|вымышл|educational|fictional|demonstrat|оқу|ойдан/i;

// а) Словари: слова о демо только в ключах окна входа, страницы /left, product.demoOnly, consult.demoRules
const ALLOWED_KEYS = new Set(["gate.text", "gate.details", "left.text", "product.demoOnly", "consult.demoRules"]);
for (const [lang, d] of Object.entries(dicts)) {
  const hits = Object.entries(d).filter(([, v]) => DEMO_RX.test(JSON.stringify(v))).map(([k]) => k);
  check(`${lang}: слова о демо только в разрешённых ключах`, hits.every((k) => ALLOWED_KEYS.has(k)), hits.filter((k) => !ALLOWED_KEYS.has(k)).join(", "));
  for (const key of ["footer.note", "firm.demo", "about.companyDemo", "about.nooNote", "about.firmsNote", "notice.label", "notice.text", "notice.ok"]) {
    check(`${lang}: ключа ${key} нет`, !(key in d));
  }
  for (const key of ["meta.description", "footer.version", "home.eventsNote", "about.intro", "request.description", "request.consent", "request.done", "request.error.daily_limit"]) {
    check(`${lang}: ${key} без слов о демо`, typeof d[key] === "string" && !DEMO_RX.test(d[key]));
  }
  check(`${lang}: версия 0.51 в подвале`, /0\.5[12] \(/.test(d["footer.version"]));
  check(`${lang}: product.demoOnly и consult.demoRules на месте`, typeof d["product.demoOnly"] === "string" && typeof d["consult.demoRules"] === "string");
}
check("ru: footer.version = «Версия 0.51 (бета)»", /^Версия 0\.5[12] \(бета\)$/.test(ru["footer.version"]));
check("ru: request.consent без слов о демо, смысл тот же", ru["request.consent"] === "Я согласен(на), что мои данные будут сохранены для обработки этого запроса");
check("ru: request.done", ru["request.done"] === "Запрос принят и сохранён. Сотрудники увидят его в кабинете.");
check("ru: request.error.daily_limit", ru["request.error.daily_limit"] === "Сегодня принято максимальное число запросов. Повторите позже.");
check("ru: home.eventsNote", ru["home.eventsNote"] === "Акции пока не действуют.");
check("ru: request.description", ru["request.description"] === "Оставьте контакт: запрос сохранится в базе, сотрудники увидят его в кабинете.");
// тексты окна входа в словарях: одной строкой, без переносов
for (const [lang, d] of Object.entries(dicts)) {
  for (const key of ["gate.title", "gate.text", "gate.more", "gate.less", "gate.details", "gate.yes", "gate.no", "left.title", "left.text", "left.back", "left.leave", "left.otherTitle", "left.otherLink"]) {
    check(`${lang}: ${key} задан одной строкой`, typeof d[key] === "string" && d[key].length > 1 && !d[key].includes("\n"));
  }
}
check("ru: тексты окна входа дословно (черновик tester)",
  ru["gate.title"] === "Вход на сайт" &&
  ru["gate.text"] === "Это демонстрационный сайт: он находится в реконструкции, на нём идут работы. Нажимая «Да», вы подтверждаете, что заходите на демонстрационный сайт." &&
  ru["gate.more"] === "Подробнее" &&
  ru["gate.details"] === "KazMed — учебный проект. Каталог, цены, фирмы и описания вымышлены и показаны для демонстрации, заказы не выполняются. Если вы оставите заявку, введённые вами имя и контакт сохраняются в базе, сотрудники проекта видят их в кабинете только для обработки этой заявки. Корзина и настройки хранятся в вашем браузере." &&
  ru["gate.yes"] === "Да" && ru["gate.no"] === "Нет");
check("ru: тексты страницы /left",
  ru["left.title"] === "Вход закрыт" && ru["left.text"] === "Вы не подтвердили вход на демонстрационный сайт." && ru["left.back"] === "Вернуться" && ru["left.leave"] === "Уйти" && ru["left.otherTitle"] === "Другие проекты автора");
const indexHtml = read("index.html");
check("index.html: описание сайта без слов о демо", !DEMO_RX.test(indexHtml.match(/name="description"\s+content="([^"]*)"/)?.[1] ?? "демо"));

// б) Данные: значения текстов без слов о демо, кроме трёх карточек demoOnly (и названия «Дефибриллятор учебный» — вид товара)
const DEMO_ONLY = {"saline-bottle":{"name":{"ru":"Физраствор (бутылка)","kk":"Физиологиялық ерітінді (бөтелке)","en":"Saline solution (bottle)"},"description":{"ru":"Бутылка с физиологическим раствором.","kk":"Физиологиялық ерітінді құйылған бөтелке.","en":"Bottle of saline solution."}},"vitamins-aquamed-vita":{"name":{"ru":"Витамины Aquamed Vita (банка)","kk":"Aquamed Vita дәрумендері (банка)","en":"Aquamed Vita vitamins (jar)"},"description":{"ru":"Банка витаминов Aquamed Vita.","kk":"Aquamed Vita дәрумендері банкасы.","en":"Jar of Aquamed Vita vitamins."}},"ringer-400":{"name":{"ru":"Раствор Рингера 400 мл (демо)","kk":"Рингер ерітіндісі 400 мл (демо)","en":"Ringer's solution 400 ml (demo)"},"description":{"ru":"Демонстрационная карточка каталога: цена и условия отпуска указаны выше, остальные характеристики уточняются у продавца.","kk":"Каталогтың демонстрациялық карточкасы: баға мен босату шарттары жоғарыда көрсетілген, қалған сипаттамалар сатушыда нақтыланады.","en":"Demo catalog card: the price and ordering terms are shown above; other specifications are confirmed with the seller."}}};
const TRAINER = { id: "defib-trainer", name: { ru: "Дефибриллятор учебный", kk: "Оқу дефибрилляторы" } };
const dataHits = [];
function walk(value, where) {
  if (typeof value === "string") {
    if (DEMO_RX.test(value)) dataHits.push(`${where}: ${value.slice(0, 60)}`);
  } else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${where}[${i}]`));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v, `${where}.${k}`);
}
for (const p of products) {
  if (DEMO_ONLY[p.id]) continue;
  if (p.id === TRAINER.id) {
    const { name, ...rest } = p;
    check("defib-trainer: название — вид товара (учебный тренажёр), как в 0.50", name.ru === TRAINER.name.ru && name.kk === TRAINER.name.kk);
    walk(rest, p.id);
    continue;
  }
  walk(p, p.id);
}
for (const f of firms) walk(f, `firm ${f.id}`);
walk(company.COMPANY_LEGEND, "company.legend");
walk(company.COMPANY_SLOGAN, "company.slogan");
walk(categories, "categories");
check("в значениях текстов данных (товары, фирмы, легенда, категории) слов о демо нет", dataHits.length === 0, dataHits.slice(0, 3).join(" | "));
for (const [id, want] of Object.entries(DEMO_ONLY)) {
  const p = products.find((x) => x.id === id);
  check(`${id}: demoOnly, название и описание как в 0.50`, p?.demoOnly === true && JSON.stringify(p.name) === JSON.stringify(want.name) && JSON.stringify(p.description) === JSON.stringify(want.description));
}
check("ровно три карточки demoOnly", products.filter((p) => p.demoOnly).length === 3);
check("описание типовой карточки: «Цена и условия отпуска указаны выше, …» (ru/kk/en)", (() => {
  const p = products.find((x) => x.id === "iv-set");
  return p?.description.ru === "Цена и условия отпуска указаны выше, остальные характеристики уточняются у продавца." && /^Баға мен босату/.test(p.description.kk) && /^The price and ordering terms/.test(p.description.en);
})());
check("старая карточка: «Шина.» без слов о демо", products.find((p) => p.id === "splint-rescuex-roll")?.description.ru === "Шина.");

// в) Пометка demo и дверь не менялись
check("200 товаров, все с demo: true", products.length === 200 && products.every((p) => p.demo === true), String(products.length));
check("17 фирм, все с demo: true", firms.length === 17 && firms.every((f) => f.demo === true), String(firms.length));
// 0.52 добавил в конец access.ts одну функцию dataMode() (с комментарием); без этого блока файл побайтно как в 0.50
const accessText = read("src/data/access.ts").replace(/\r\n/g, "\n");
const accessBase = accessText.split("\n// 0.52: режим данных")[0].replace(/\n+$/, "\n");
const accessHash = createHash("sha256").update(accessBase).digest("hex");
check("src/data/access.ts (дверь и фильтр) не менялся с 0.50, кроме функции dataMode() в конце (0.52)", accessHash === "f4be68b39b096577cb46501e407398e99f60eb871a9b706297f5fbb61a8358c8", accessHash);
const mode = read("src/config/mode.ts");
check("mode.ts: SHOW_DEMO = true, SHOW_DEMO_NOTICE = true, функции на месте", /export const SHOW_DEMO = true;/.test(mode) && /export const SHOW_DEMO_NOTICE = true;/.test(mode) && mode.includes("export function showDemo()") && mode.includes("export function showDemoNotice()"));
check("pricing-rules.ts и CONSULTANT_DEMO_DISCOUNTS не трогались: скидки выключены", /CONSULTANT_DEMO_DISCOUNTS\s*=\s*false/.test(readAll("worker")));

function readAll(dir) {
  const out = [];
  const go = (d) => {
    for (const name of readdirSync(join(ROOT, d))) {
      const rel = join(d, name);
      if (statSync(join(ROOT, rel)).isDirectory()) go(rel);
      else if (/\.(ts|tsx)$/.test(name)) out.push(readFileSync(join(ROOT, rel), "utf8"));
    }
  };
  go(dir);
  return out.join("\n");
}

// г) Тексты окна входа не в worker/*; модель слов о демо не получает
const workerCode = readAll("worker");
const gateTexts = Object.entries(dicts).flatMap(([, d]) => ["gate.text", "gate.details", "left.text", "gate.title", "left.title"].map((k) => d[k]));
check("тексты окна входа и /left не встречаются в worker/*", gateTexts.every((text) => !workerCode.includes(text)));
check("ключи gate.* и left.* не встречаются в worker/*", !/["'`](gate|left)\./.test(workerCode));
const { toolDefinitions: defs } = await load("worker/tools.ts");
check("описания инструментов без слов о демо", !DEMO_RX.test(JSON.stringify(defs)));
const systemPrompt = read("worker/index.ts").split("const SYSTEM_PROMPT")[1]?.split("].join")[0] ?? "";
check("SYSTEM_PROMPT найден и без слов о демо", systemPrompt.length > 500 && !DEMO_RX.test(systemPrompt));

// д) Окно входа и страница /left
const gate = read("src/components/EntryGate.tsx");
const store = read("src/lib/entry-gate.ts");
check("окно: showDemoNotice() и «Да» / «Нет»", gate.includes("showDemoNotice()") && gate.includes('t("gate.yes")') && gate.includes('t("gate.no")'));
check('окно: role="dialog", aria-modal, Esc и щелчок по фону не закрывают', gate.includes('role="dialog"') && gate.includes('aria-modal="true"') && /onEscapeKeyDown=\{\(event\) => event\.preventDefault\(\)\}/.test(gate) && gate.includes("onPointerDownOutside") && gate.includes("onInteractOutside") && /<DialogPrimitive\.Root open modal>/.test(gate));
check("окно: кнопка «Подробнее» (aria-expanded) и абзац про данные", gate.includes("aria-expanded") && gate.includes('t("gate.more")') && gate.includes('t("gate.details")'));
check("окно: кнопки крупные (h-14, text-xl), цвета через переменные темы (без #rrggbb)", /h-14/.test(gate) && /text-xl/.test(gate) && /bg-background/.test(gate) && !/#[0-9a-fA-F]{3,6}/.test(gate));
check("подтверждение: sessionStorage только в try/catch (lib/entry-gate.ts)", /try\s*\{[\s\S]*sessionStorage\.getItem[\s\S]*catch/.test(store) && /try\s*\{[\s\S]*sessionStorage\.setItem[\s\S]*catch/.test(store) && /try\s*\{[\s\S]*sessionStorage\.removeItem[\s\S]*catch/.test(store) && !/localStorage/.test(store + gate));
check("«Да» пишет подтверждение и закрывает окно; «Нет» ведёт на /left", /saveEntryConfirmed\(\);[\s\S]*setConfirmed\(true\)/.test(gate) && gate.includes('navigate("/left")'));
check("окно стоит в Layout, в /staff и на /left его нет", read("src/components/Layout.tsx").includes("<EntryGate />") && !read("src/pages/Staff.tsx").includes("EntryGate") && !read("src/pages/Left.tsx").includes("EntryGate"));
const app = read("src/App.tsx");
const leftAt = app.indexOf('path="left"');
const layoutAt = app.indexOf("<Route element={<Layout />}>");
check("маршрут /left есть и стоит вне Layout", leftAt > 0 && layoutAt > 0 && leftAt < layoutAt && app.includes('element={<Left />}'));
const left = read("src/pages/Left.tsx");
check("/left: без Layout и консультанта", !/Layout|Consultant/.test(left.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "")));
check("/left: «Вернуться» сбрасывает подтверждение и ведёт на /, «Уйти» = about:blank", /clearEntryConfirmed\(\);\s*navigate\("\/"\)/.test(left) && left.includes('window.location.replace("about:blank")'));
check("/left: noindex", /meta\.content = "noindex"/.test(left));
const { AUTHOR_SITE_URL } = await load("src/config/mode.ts");
check('AUTHOR_SITE_URL есть и пока пустая строка', AUTHOR_SITE_URL === "");
check("/left: блок «Другие проекты автора» выводится только при непустом AUTHOR_SITE_URL", /AUTHOR_SITE_URL !== ""\s*&&/.test(left) && left.indexOf('t("left.otherTitle")') > left.indexOf('AUTHOR_SITE_URL !== ""'));
check("AUTHOR_SITE_URL читается только в mode.ts и Left.tsx", (() => {
  const files = [];
  const go = (d) => { for (const n of readdirSync(join(ROOT, d))) { const rel = join(d, n); if (statSync(join(ROOT, rel)).isDirectory()) go(rel); else if (/\.(ts|tsx)$/.test(n) && /AUTHOR_SITE_URL/.test(readFileSync(join(ROOT, rel), "utf8"))) files.push(relative(ROOT, rel).replaceAll("\\", "/")); } };
  go("src"); go("worker");
  return files.sort().join(",") === "src/config/mode.ts,src/pages/Left.tsx";
})());
check("README: строка про 0.51", /Версия 0\.51 \(бета\)/.test(read("README.md")));

finish("check-texts-gate-0-51");
