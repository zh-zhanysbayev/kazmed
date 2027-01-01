// Проверки 0.47 (слой «шприцы одной карточкой»): карточка `syringe` с вариантами, три прежние карточки слиты. С 0.47.1: шесть вариантов, «Ветеринария» и увеличенный шприц `enlarged-syringe` вернулись (см. check-data-0-47-1.mjs).
//   node scripts/check-data-0-47.mjs [корень проекта]
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { ROOT, check, exists, finish, load, read, runOld } from "./check-lib.mjs";

const { products, categories, getProduct } = await load("src/data/products.ts");
const { firms } = await load("src/data/firms.ts");
const { photoCredits } = await load("src/data/photo-credits.ts");
const { categoryStyles } = await load("src/lib/category-style.ts");
const { pricingRules } = await load("worker/pricing-rules.ts");
const { addLine, setLineQuantity } = await load("src/data/lines.ts");
const { lineSum, normalizeCartQuantity, ORDER_RULES } = await load("src/data/order-rules.ts");
const { defaultVariantId, getFromPrice } = await load("src/data/variants.ts");
const { ru } = await load("src/i18n/ru.ts");
const { kk } = await load("src/i18n/kk.ts");
const { en } = await load("src/i18n/en.ts");

// Прежние id собираются из частей: в самом файле проверки их быть не должно (поиск ниже обходит и scripts/)
const OLD = [["syringe", "5ml"], ["syringe", "insulin", "1ml"], ["syringe", "animal"]].map((p) => p.join("-"));
const VET = ["veter", "inary"].join("");

// 1. Категории
check("категорий 19 (с 0.47.1; в 0.47 было 18)", categories.length === 19, String(categories.length));
check("категория «Ветеринария» на месте (данные, стили, тип скидки; с 0.47.1)", categories.some((c) => c.id === VET) && VET in categoryStyles && VET in pricingRules.categoryType);
check("у каждой категории есть карточки, у каждой карточки существующая категория", categories.every((c) => products.some((p) => p.categoryId === c.id)) && products.every((p) => categories.some((c) => c.id === p.categoryId)));
check("число карточек 200 (с 0.47.1; в 0.47 было 199)", products.length === 200, String(products.length));

// 2. Карточка syringe
const syringe = getProduct("syringe");
const v = syringe?.variants ?? [];
check("syringe есть, категория consumables, фирма lu-xen-sterile", syringe?.categoryId === "consumables" && syringe?.firmId === "lu-xen-sterile");
check("название ru «Шприцы одноразовые», kk и en заданы", syringe?.name.ru === "Шприцы одноразовые" && syringe.name.kk.length > 0 && syringe.name.en.length > 0);
check("price карточки 37 (самый дешёвый вариант)", syringe?.price === 37 && getFromPrice(syringe) === 37);
check("изображение /products/syringe.webp, файл есть", syringe?.image === "/products/syringe.webp" && exists("public/products/syringe.webp"));
check("в описании нет цен", [syringe.description.ru, syringe.description.kk, syringe.description.en].every((d) => !/₸|тенге|KZT/.test(d) && !/\d{2}/.test(d)));
const TABLE = [
  ["insulin-syringe-1ml", "Инсулиновый 1 мл", 68, true],
  ["regular-syringe-1ml", "Обычный 1 мл", 37, true],
  ["regular-syringe-2ml", "Обычный 2 мл", 41, true],
  ["regular-syringe-5ml", "Обычный 5 мл", 45, true],
  ["regular-syringe-10ml", "Обычный 10 мл", 48, true],
  ["regular-syringe-20ml", "Обычный 20 мл", 53, true],
];
check("шесть вариантов в порядке таблицы (с 0.47.1; в 0.47 было восемь) (sortOrder по возрастанию)", JSON.stringify(v.map((x) => x.variantId)) === JSON.stringify(TABLE.map((t) => t[0])) && v.every((x, i) => i === 0 || x.sortOrder > v[i - 1].sortOrder));
// Цены прежних карточек в голове: 5 мл 4 500 и инсулиновый 6 800 были заданы за 100 шт. (priceBasis 100) = 45 и 68 ₸ за штуку (решение автора 30.12)
const PREV_PER_100 = { "regular-syringe-5ml": 4500, "insulin-syringe-1ml": 6800 };
const OLD_RULE = { minQty: 5000, step: 5000, inPack: { qty: 100, unit: "pcs" }, inBox: { qty: 5000, unit: "pcs" }, unit: "pcs" };
for (const [id, ru_label, price, boxed] of TABLE) {
  const x = v.find((y) => y.variantId === id);
  check(`${id}: цена ${price} ₸/шт.`, x?.price === price, String(x?.price));
  check(`${id}: подпись «${ru_label}» (ru), kk и en заданы`, x?.label.ru === ru_label && x.label.kk.length > 0 && x.label.en.length > 0);
  if (boxed) {
    const r = x?.rules;
    check(`${id}: правило прежней карточки (коробка 5000 шт., в упаковке 100), цена за штуку`, r?.priceBasis === 1 && r.unit === OLD_RULE.unit && r.minQty === OLD_RULE.minQty && r.step === OLD_RULE.step && JSON.stringify(r.inPack) === JSON.stringify(OLD_RULE.inPack) && JSON.stringify(r.inBox) === JSON.stringify(OLD_RULE.inBox));
  } else check(`${id}: правил нет (штучно)`, x?.rules === undefined);
}
for (const [id, per100] of Object.entries(PREV_PER_100)) check(`${id}: цена = прежняя цена за 100 шт. ÷ 100`, v.find((x) => x.variantId === id)?.price === per100 / 100);
check("по умолчанию выбран самый дешёвый (обычный 1 мл)", defaultVariantId(syringe) === "regular-syringe-1ml");
check("общего правила отпуска у карточки нет", ORDER_RULES.syringe === undefined);
check("alias-ы нейтральные, без брендов", (syringe.aliases ?? []).length > 0 && (syringe.aliases ?? []).every((a) => !/[a-z]/i.test(a) || /шприц/i.test(a)));

// 3. Прежних id нет нигде, раздела нет
const SKIP = new Set(["node_modules", "dist", ".git", ".wrangler"]);
const hitsOld = [];
const hitsVet = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) { walk(full); continue; }
    if (!/\.(ts|tsx|mjs|json|css|html|jsonc|webmanifest|txt|webp)$/.test(name) && !/^syringe-/.test(name)) continue;
    const rel = full.slice(ROOT.length + 1).replaceAll("\\", "/");
    if (!/^(src|worker|scripts|public)\//.test(rel)) continue;
    const text = /\.webp$/.test(name) ? "" : readFileSync(full, "utf8");
    if (OLD.some((id) => new RegExp(`(?<![\\w-])${id}(?![\\w-])`).test(text) || name.replace(/\.[^.]+$/, "") === id)) hitsOld.push(rel);
    // id категории (в кавычках, ключ объекта или в имени записи); имя файла Wikimedia у exam-couch («veterinary clinic») не в счёт
    if (new RegExp(`["'\`]${VET}["'\`]|\\b${VET}\\s*:`).test(text)) hitsVet.push(rel);
  }
})(ROOT);
check("прежних трёх id нет в src, worker, scripts, public", hitsOld.length === 0, hitsOld.join(", "));
check("прежних карточек нет в products", OLD.every((id) => getProduct(id) === undefined));
check("связи related не ведут на несуществующие карточки", products.every((p) => (p.related ?? []).every((l) => getProduct(l.id) !== undefined)));
check("related: syringe без дублей", products.every((p) => new Set((p.related ?? []).map((l) => l.id)).size === (p.related ?? []).length));
check("старые файлы фото убраны, syringe.webp на месте", OLD.every((id) => !exists(`public/products/${id}.webp`)) && exists("public/products/syringe.webp"));
check("photo-credits: запись syringe есть, прежних нет", photoCredits.some((c) => c.productId === "syringe") && photoCredits.every((c) => !OLD.includes(c.productId)));
check("фирма VetaPro на месте (с 0.47.1), фирм 17", firms.some((f) => f.id === "vetapro") && firms.length === 17 && firms.every((f) => products.some((p) => p.firmId === f.id)));

// 4. Цены остальных карточек как в голове 3eb6d08 (без трёх прежних шприцов, без syringe и без enlarged-syringe)
const others = products.filter((p) => p.id !== "syringe" && p.id !== "enlarged-syringe").map((p) => `${p.id}:${p.price}`).sort().join(",");
check("набор id → цена у остальных 198 карточек как в голове 3eb6d08", createHash("sha256").update(others).digest("hex") === "623ccdcff0c9830c55e431a5751235ab80f6a27dbde1b74d67b14c975ceb0acb");

// 5. Расчёт (до скидок)
let cart = addLine([], "enlarged-syringe", "enlarged-syringe-200ml");
cart = setLineQuantity(cart, "enlarged-syringe", 2, "enlarged-syringe-200ml");
cart = addLine(cart, "enlarged-syringe", "enlarged-syringe-300ml");
const total = cart.reduce((s, l) => s + lineSum(l.productId, l.quantity, l.variantId), 0);
check("2 × 200 мл + 1 × 300 мл = 25 000 ₸, две строки", total === 25000 && cart.length === 2, String(total));
const regular1 = addLine([], "syringe", "regular-syringe-1ml")[0];
check("обычный 1 мл: сразу минимум 5 000 шт. = 185 000 ₸", regular1.quantity === 5000 && lineSum("syringe", regular1.quantity, "regular-syringe-1ml") === 185000, String(regular1.quantity));
check("обычный 5 мл: сразу 5 000 шт. = 225 000 ₸ (как прежние 50 уп. × 4 500)", addLine([], "syringe", "regular-syringe-5ml")[0].quantity === 5000 && lineSum("syringe", 5000, "regular-syringe-5ml") === 225000);
check("инсулиновый: 5 000 шт. = 340 000 ₸ (6 800 за 100 шт. × 50)", addLine([], "syringe", "insulin-syringe-1ml")[0].quantity === 5000 && lineSum("syringe", 5000, "insulin-syringe-1ml") === 340000);
check("набранное количество обычного: 3 → 5 000, 12 000 → 10 000", normalizeCartQuantity("syringe", 3, "regular-syringe-2ml") === 5000 && normalizeCartQuantity("syringe", 12000, "regular-syringe-2ml") === 10000);
check("увеличенный 300 мл: сразу 1 шт. = 9 400 ₸, количество любое целое", addLine([], "enlarged-syringe", "enlarged-syringe-300ml")[0].quantity === 1 && lineSum("enlarged-syringe", 1, "enlarged-syringe-300ml") === 9400 && normalizeCartQuantity("enlarged-syringe", 3, "enlarged-syringe-300ml") === 3);

// 6. Подвал и пересчёт старых проверок
check("версия в подвале 0.47 (ru/kk/en)", [ru, kk, en].every((d) => /0\.(4[78]|5[012])/.test(d["footer.version"])));
runOld("check-data-0-40.mjs", 169);
runOld("check-data-0-41.mjs", 1309);
runOld("check-data-0-44.mjs", 1033);
runOld("check-data-0-45.mjs", 37);
runOld("check-data-0-46.mjs", 105);
runOld("check-i18n.mjs");

finish("check-data-0-47");
