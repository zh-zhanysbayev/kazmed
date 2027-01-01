// Проверки 0.50 (слой 0–1: режим демо и «дверь к данным»).
//   node scripts/check-data-door-0-50.mjs [корень проекта]
// Предупреждения (не ошибки) печатаются строками «ПРЕДУПРЕЖДЕНИЕ:».
import { check, finish, load, read, runOld } from "./check-lib.mjs";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { ROOT } from "./check-lib.mjs";

const { createRecordDoor, listProducts, getProduct, listFirms, getFirm, listPending, listProductsForOwner, getProductForOwner, listFirmsForOwner, categories } = await load("src/data/access.ts");
const { SHOW_DEMO, SHOW_DEMO_NOTICE, showDemo, showDemoNotice, modeWarnings } = await load("src/config/mode.ts");
const { products: rawProducts } = await load("src/data/products.ts");
const { firms: rawFirms } = await load("src/data/firms.ts");
const { toolDefinitions, runTool } = await load("worker/tools.ts");
const { minimumQuantity } = await load("src/data/order-rules.ts");

// 0. Настройки и предупреждение
check("SHOW_DEMO и SHOW_DEMO_NOTICE по умолчанию true, функции читают константы", SHOW_DEMO === true && SHOW_DEMO_NOTICE === true && showDemo() === true && showDemoNotice() === true);
check("предупреждение только для SHOW_DEMO = true при SHOW_DEMO_NOTICE = false", modeWarnings(true, false).length === 1 && modeWarnings(true, true).length === 0 && modeWarnings(false, false).length === 0 && modeWarnings(false, true).length === 0);
for (const w of modeWarnings()) console.log(`ПРЕДУПРЕЖДЕНИЕ: ${w}`);
if (modeWarnings(true, false).length) console.log("Справка: сочетание SHOW_DEMO = true и SHOW_DEMO_NOTICE = false даёт демо без надписи; вопрос автору, допустимо ли.");

// а) Дверь на синтетических данных: 2 демо + 1 реальная
const synth = [
  { id: "d1", name: "демо-1", demo: true },
  { id: "d2", name: "демо-2", demo: true },
  { id: "r1", name: "реальная" },
];
let flag = true;
const door = createRecordDoor(synth, () => flag);
flag = true;
check("SHOW_DEMO = true: дверь отдаёт 3 записи", door.list().length === 3);
check("SHOW_DEMO = true: get отдаёт и демо, и реальную", door.get("d1")?.name === "демо-1" && door.get("r1")?.name === "реальная");
flag = false;
check("SHOW_DEMO = false: дверь отдаёт 1 запись (реальную)", door.list().length === 1 && door.list()[0].id === "r1");
check("SHOW_DEMO = false: демо-id как неизвестный, реальная видна", door.get("d1") === undefined && door.get("d2") === undefined && door.get("r1") !== undefined);
flag = true;
check("поле demo не присутствует в выходе для клиента и консультанта", door.list().every((r) => !("demo" in r)) && !("demo" in door.get("d1")));
check("поле demo присутствует в выходе для кабинета; кабинет видит все записи при любом режиме", door.listForOwner().length === 3 && door.getForOwner("d1").demo === true);
flag = false;
check("кабинет видит все 3 записи и при SHOW_DEMO = false, demo сохранено", door.listForOwner().length === 3 && door.listForOwner().filter((r) => r.demo === true).length === 2 && door.getForOwner("d2").demo === true);
check("исходные записи не изменены выходом двери", synth.filter((r) => r.demo === true).length === 2);
const realOnly = createRecordDoor([{ id: "x", name: "реальная" }], () => false);
check("запись без пометки видна всегда (и при SHOW_DEMO = false)", realOnly.list().length === 1 && realOnly.get("x") !== undefined);

// б) Реальные данные при SHOW_DEMO = true: поведение сайта не изменилось
check("товаров 200 на выходе двери, как в сырых данных", listProducts().length === 200 && rawProducts.length === 200);
check("фирм 17 на выходе двери", listFirms().length === 17 && rawFirms.length === 17);
check("карточек «данные уточняются» 0, категорий 19", listPending().length === 0 && categories.length === 19);
check("каждый товар на выходе совпадает с сырым, кроме удалённого поля demo", rawProducts.every((p, i) => {
  const out = listProducts()[i];
  const { demo: _d, ...rest } = p;
  return out.id === p.id && JSON.stringify(out) === JSON.stringify(rest);
}));
check("getProduct / getFirm отдают запись без demo, неизвестный id даёт undefined", getProduct("syringe") !== undefined && !("demo" in getProduct("syringe")) && getFirm("biopulse") !== undefined && !("demo" in getFirm("biopulse")) && getProduct("нет-такого") === undefined && getFirm(undefined) === undefined);
check("у всех записей на выходе для клиента нет поля demo", listProducts().every((p) => !("demo" in p)) && listFirms().every((f) => !("demo" in f)));
check("кабинет: 200 товаров и 17 фирм с demo, getProductForOwner отдаёт demo", listProductsForOwner().length === 200 && listFirmsForOwner().length === 17 && getProductForOwner("syringe").demo === true && listProductsForOwner().every((p) => p.demo === true));
check("demoOnly (прежнее поле) не тронут: три карточки", rawProducts.filter((p) => p.demoOnly === true).length === 3 && listProducts().filter((p) => p.demoOnly === true).length === 3);

// в) Слова «демо» и поля demo нет в том, что видит модель
const DEMO_RX = /демо|demo/i;
const systemPrompt = read("worker/index.ts").split("const SYSTEM_PROMPT")[1]?.split("].join")[0] ?? "";
check("SYSTEM_PROMPT найден и не пуст", systemPrompt.length > 500);
check("в SYSTEM_PROMPT нет слов «демо» и demo", !DEMO_RX.test(systemPrompt));
check("в описаниях инструментов (toolDefinitions) нет слов «демо» и demo", !DEMO_RX.test(JSON.stringify(toolDefinitions)));
check("в подсказке каталога (catalog-hint) и карточках (cards) нет слов «демо» и demo в строках для модели", !DEMO_RX.test(read("worker/catalog-hint.ts").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "").replace(/demoOnly/g, "")));
// Названия товаров — содержимое данных: у ringer-400 в названии «(демо)» (вопрос автору); из проверки убраны и поле name, и это название в текстах
const RINGER_NAMES = Object.values(rawProducts.find((p) => p.id === "ringer-400").name);
const namesNoDemo = (value) => RINGER_NAMES.reduce((text, n) => text.split(n).join("<название>"), JSON.stringify(value, (key, v) => (key === "name" ? undefined : v)));
const outputs = [];
for (const c of categories) outputs.push((await runTool("find_products", { category: c.id }, "ru")).result);
for (const lang of ["ru", "kk", "en"]) outputs.push((await runTool("find_products", { query: "шприц" }, lang)).result);
const ringerCalc = await runTool("calculate_total", { items: [{ product_id: "ringer-400", quantity: 1 }] }, "ru");
const ringerPrep = await runTool("prepare_request", { items: [{ id: "ringer-400", quantity: 1 }] }, "ru");
const okQty = minimumQuantity("gauze-wipes-sterile");
const okCalc = await runTool("calculate_total", { items: [{ product_id: "gauze-wipes-sterile", quantity: okQty }] }, "ru");
const okPrep = await runTool("prepare_request", { items: [{ id: "gauze-wipes-sterile", quantity: okQty }] }, "ru");
const hours = await runTool("get_working_hours", {}, "ru");
for (const o of [ringerCalc, ringerPrep, okCalc, okPrep, hours]) outputs.push(o.result, o.summary);
check("результаты инструментов получены (отказ по карточке demoOnly, расчёт и черновик проходят)", outputs.length > 20 && ringerPrep.ok === false && okCalc.ok === true && okPrep.ok === true);
check("в результатах find_products, calculate_total, prepare_request, get_working_hours нет demo и «демо» (названия товаров отдельно)", !DEMO_RX.test(namesNoDemo(outputs)), DEMO_RX.exec(namesNoDemo(outputs))?.[0]);
check("в строках расчёта для карточки demoOnly нет поля demo (прежняя утечка убрана)", ringerCalc.ok === true && ringerCalc.result.lines.every((l) => !("demo" in l)));
check("причина отказа для карточки demoOnly нейтральная (без слова «демонстрационная»)", !DEMO_RX.test(JSON.stringify(ringerPrep)));
const namesWithDemo = rawProducts.filter((p) => Object.values(p.name).some((n) => DEMO_RX.test(n))).map((p) => p.id);
check("названия товаров с «демо»: только ringer-400 (известное, вопрос автору)", JSON.stringify(namesWithDemo) === '["ringer-400"]', namesWithDemo.join(","));

// г) Пометки: товары и фирмы помечены явно, остальное нет
check("все 200 товаров помечены demo: true явно в данных", rawProducts.every((p) => p.demo === true));
check("все 17 фирм помечены demo: true явно в данных", rawFirms.every((f) => f.demo === true));
check("категории не помечены", categories.every((c) => !("demo" in c)));
const company = await load("src/data/company.ts");
const contacts = await load("src/data/contacts.ts");
check("company.ts и contacts.ts без пометки demo", !JSON.stringify(company).includes('"demo"') && !JSON.stringify(contacts, (k, v) => (typeof v === "function" ? undefined : v)).includes('"demo"') && !/\bdemo\s*[:?]/.test(read("src/data/company.ts") + read("src/data/contacts.ts")));

// д) Нет кода «нет поля = демо»; читатели ходят только через дверь
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}
const stripComments = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const code = [...walk(join(ROOT, "src")), ...walk(join(ROOT, "worker"))].map((p) => ({ path: relative(ROOT, p).replaceAll("\\", "/"), text: stripComments(readFileSync(p, "utf8")) }));
const BAD = /\bdemo\s*\?\?\s*true|\bdemo\s*\|\|\s*true|\bdemo\s*===?\s*(undefined|null)|\bdemo\s*==\s*null|\bdemo\s*!==?\s*(undefined|null)|"demo"\s+in\b[^;]*\?\s*false\s*:\s*true/;
check("нет кода вида «нет поля demo = считать демо»", code.every((f) => !BAD.test(f.text)), code.filter((f) => BAD.test(f.text)).map((f) => f.path).join(","));
const assignsDemo = code.filter((f) => /\bdemo:\s*true\b/.test(f.text) && !/^src\/data\/(products|products-new|products-priced|firms)\.ts$/.test(f.path)).map((f) => f.path);
check("demo: true ставится только в файлах данных (и в правилах цен для скидок, они не записи)", assignsDemo.every((p) => p === "worker/pricing-rules.ts"), assignsDemo.join(","));
const RAW_IMPORT = /import\s*\{([^}]*)\}\s*from\s*["'][^"']*\/(products|firms|pending-products)["']/g;
const bypass = [];
for (const f of code) {
  if (f.path === "src/data/access.ts") continue;
  for (const m of f.text.matchAll(RAW_IMPORT)) {
    const names = m[1].split(",").map((s) => s.trim()).filter((s) => s && !s.startsWith("type "));
    // сырые списки и поиск записей запрещены; справочные значения (константы правил вариантов и связей) разрешены
    const bad = names.filter((n) => ["products", "getProduct", "firms", "getFirm", "pendingProducts", "getPending", "getCategory", "categories"].includes(n));
    if (bad.length) bypass.push(`${f.path}: ${bad.join(",")}`);
  }
}
check("ни один читатель не обходит дверь (products/getProduct/firms/getFirm/pendingProducts/getPending только через access.ts)", bypass.length === 0, bypass.join("; "));
const filterPlaces = code.filter((f) => /\bSHOW_DEMO\b|\bshowDemo\b/.test(f.text)).map((f) => f.path).sort();
check("SHOW_DEMO и showDemo читаются только в файле настроек и двери (фильтр в одном месте)", JSON.stringify(filterPlaces) === JSON.stringify(["src/config/mode.ts", "src/data/access.ts"]), filterPlaces.join(","));
check("SHOW_DEMO_NOTICE читается только через showDemoNotice() в плашке", code.filter((f) => /SHOW_DEMO_NOTICE/.test(f.text)).map((f) => f.path).join(",") === "src/config/mode.ts");

// Окно входа (0.51 вместо плашки 0.50; подробные проверки в check-texts-gate-0-51.mjs)
const notice = read("src/components/EntryGate.tsx");
check("окно входа: showDemoNotice(), sessionStorage в try/catch (0.51: EntryGate + lib/entry-gate), «Да» и «Нет», крупный шрифт, цвета темы", notice.includes("showDemoNotice()") && /try\s*\{[\s\S]*sessionStorage[\s\S]*catch/.test(read("src/lib/entry-gate.ts")) && notice.includes('t("gate.yes")') && notice.includes('t("gate.no")') && /text-xl/.test(notice) && /bg-background/.test(notice) && !/#[0-9a-fA-F]{3,6}/.test(notice));
check("окно входа стоит в Layout, а не в /staff", read("src/components/Layout.tsx").includes("<EntryGate />") && !read("src/pages/Staff.tsx").includes("EntryGate"));
for (const lang of ["ru", "kk", "en"]) {
  const d = (await load(`src/i18n/${lang}.ts`))[lang];
  check(`${lang}: тексты окна входа заданы`, ["gate.title", "gate.text", "gate.yes", "gate.no", "gate.more", "gate.details"].every((k) => typeof d[k] === "string" && d[k].length > 1));
}
check("ru: текст окна входа (черновик tester)", (await load("src/i18n/ru.ts")).ru["gate.text"] === "Это демонстрационный сайт: он находится в реконструкции, на нём идут работы. Нажимая «Да», вы подтверждаете, что заходите на демонстрационный сайт.");
check("значков «демо» у записей для клиента нет: FirmInfo и ProductCard без firm.demo", !read("src/components/FirmInfo.tsx").includes("firm.demo"));
check("кабинет: подпись «демо» у товара только в PhotoManager (раздел владельца)", read("src/components/staff/PhotoManager.tsx").includes("T.demoMark") && read("src/lib/staff-texts.ts").includes('demoMark: "демо"'));

// Прежние проверки
runOld("check-data-0-47-1.mjs", 32);
runOld("check-consultant-0-48.mjs", 90);

finish("check-data-door-0-50");
