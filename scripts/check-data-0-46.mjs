// Проверки 0.46 (слой «перераспределение категорий»): 19 категорий (поделена «Офтальмология и ЛОР»), 38 карточек сменили раздел,
// id и цены как в голове 63e68df (0.45), старого id ent-ophthalmology нигде нет
//   node scripts/check-data-0-46.mjs [корень проекта]
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { check, finish, load, read, runOld, ROOT } from "./check-lib.mjs";

const { products, categories } = await load("src/data/products.ts");
const { categoryStyles } = await load("src/lib/category-style.ts");
const { pricingRules } = await load("worker/pricing-rules.ts");
const { ru } = await load("src/i18n/ru.ts");
const { kk } = await load("src/i18n/kk.ts");
const { en } = await load("src/i18n/en.ts");

// 1. Категории
const ids = categories.map((c) => c.id);
check("категорий 19 (с 0.47.1 «Ветеринария» снова; в 0.47 было 18)", categories.length === 19, String(categories.length));
check("ent-ophthalmology в списке категорий нет", !ids.includes("ent-ophthalmology"));
check("есть ent и ophthalmology рядом, на месте прежней (после orthopedics, перед dentistry)", ids.slice(ids.indexOf("orthopedics") + 1, ids.indexOf("dentistry")).join() === "ent,ophthalmology");
check("порядок остальных категорий прежний", ids.filter((i) => i !== "ent" && i !== "ophthalmology").join() === "consumables,diagnostics,laboratory,imaging,rehab,first-aid,surgery,solutions,sterilization,cardiology,orthopedics,dentistry,pediatrics,ppe,patient-care,anesthesiology,veterinary");
const byId = new Map(categories.map((c) => [c.id, c]));
check("названия: ЛОР / ENT, Офтальмология / Ophthalmology", byId.get("ent")?.name.ru === "ЛОР" && byId.get("ent")?.name.en === "ENT" && byId.get("ophthalmology")?.name.ru === "Офтальмология" && byId.get("ophthalmology")?.name.en === "Ophthalmology");
for (const id of ["ent", "ophthalmology"]) {
  const c = byId.get(id);
  check(`${id}: название и описание на ru, kk, en`, ["ru", "kk", "en"].every((l) => c.name[l]?.length > 0 && c.description[l]?.length > 0));
  check(`${id}: есть стиль и иконка`, categoryStyles[id]?.icon !== undefined);
  check(`${id}: тип скидки В (как у прежней)`, pricingRules.categoryType[id] === "В");
}
check("в categoryStyles и categoryType ровно 19 записей (с 0.47.1; в 0.47 было 18), без ent-ophthalmology", Object.keys(categoryStyles).length === 19 && Object.keys(pricingRules.categoryType).length === 19 && !("ent-ophthalmology" in categoryStyles) && !("ent-ophthalmology" in pricingRules.categoryType));
for (const c of categories) check(`${c.id}: в категории есть карточки`, products.some((p) => p.categoryId === c.id));
check("у каждой карточки существующая категория", products.every((p) => ids.includes(p.categoryId)));

// 2. Переезды
const TABLE = {
  sterilization: ["autoclave-benchtop", "sterilization-indicators", "sterilization-pouches", "surface-disinfectant", "peroxide-3", "peroxide-concentrate", "antiseptic-skin", "hand-gel"],
  cardiology: ["ecg-portable", "ecg-home", "ecg-electrodes", "ecg-gel", "ecg-paper", "tonometer-auto", "tonometer-cuff"],
  orthopedics: ["crutches", "walker", "crutch-tips", "splint-wire", "splint-rescuex-roll"],
  dentistry: ["xray-dental"],
  ppe: ["mask-3layer", "respirator-ffp2", "shoe-covers", "gloves-nitrile", "gloves-surgical-sterile", "surgical-gown-sterile"],
  "patient-care": ["mattress-antidecubitus", "pillow-antidecubitus", "bed-functional"],
  anesthesiology: ["defibrillator-portable", "defib-electrodes", "defib-battery", "cpr-mask"],
  surgery: ["lamp-handle-covers"],
  consumables: ["transfusion-set", "iv-set", "iv-catheter"],
  ophthalmology: ["ophthalmoscope", "ophthalmoscope-kit"],
  ent: ["otoscope", "head-mirror", "ear-irrigation-set"],
};
const pById = new Map(products.map((p) => [p.id, p]));
let moved = 0;
for (const [cat, list] of Object.entries(TABLE)) for (const id of list) { moved++; check(`${id}: в категории ${cat}`, pById.get(id)?.categoryId === cat, pById.get(id)?.categoryId); }
check("в таблице 36 переездов + 2 офтальмоскопа + 3 ЛОР + 2 «остаются» (iv-set, iv-catheter) = 43 строки", moved === 43, String(moved));
for (const [id, cat] of [["exam-couch-paper", "rehab"], ["distilled-water", "laboratory"], ["nebulizer-pediatric", "pediatrics"]]) check(`${id}: остался в ${cat} (решение автора)`, pById.get(id)?.categoryId === cat, pById.get(id)?.categoryId);
check("nebulizer остался в diagnostics, nebulizer-pediatric в pediatrics (решение автора)", pById.get("nebulizer")?.categoryId === "diagnostics" && pById.get("nebulizer-pediatric")?.categoryId === "pediatrics");

// 3. Ожидаемые числа
const EXPECT = { ent: 3, ophthalmology: 2, sterilization: 10, cardiology: 12, orthopedics: 7, dentistry: 4, ppe: 12, "patient-care": 13, anesthesiology: 11, veterinary: 1, pediatrics: 4 };
for (const [cat, n] of Object.entries(EXPECT)) check(`${cat}: ${n} карточек`, products.filter((p) => p.categoryId === cat).length === n, String(products.filter((p) => p.categoryId === cat).length));
check("всего 200 карточек (с 0.47.1; в 0.47 было 199, в 0.46 было 201), сумма по категориям 200", products.length === 200 && categories.reduce((s, c) => s + products.filter((p) => p.categoryId === c.id).length, 0) === 200);

// 4. id и цены как в голове 63e68df
const hash = createHash("sha256").update(products.filter((p) => p.id !== "syringe" && p.id !== "enlarged-syringe").map((p) => `${p.id}:${p.price}`).sort().join(",")).digest("hex");
check("набор id → цена: 198 прежних карточек без шприцов как в голове 63e68df (шприцы слиты в 0.47, увеличенный отдельно с 0.47.1, см. 0-47)", hash === "623ccdcff0c9830c55e431a5751235ab80f6a27dbde1b74d67b14c975ceb0acb", hash);
check("варианты только у syringe и enlarged-syringe (с 0.47.1)", products.filter((p) => p.variants !== undefined).map((p) => p.id).sort().join() === "enlarged-syringe,syringe");

// 5. Старого id нет нигде (исходники, данные, проверки, public)
const SKIP = new Set(["node_modules", "dist", ".git", ".wrangler"]);
const hits = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) { walk(full); continue; }
    if (!/\.(ts|tsx|mjs|json|css|html|jsonc|webmanifest|txt)$/.test(name) || name === "check-data-0-46.mjs") continue;
    if (readFileSync(full, "utf8").includes("ent-ophthalmology")) hits.push(full.slice(ROOT.length + 1));
  }
})(ROOT);
// README и docs описывают историю прохода 0.44 и не код; в коде, данных и public прежнего id быть не должно
check("ent-ophthalmology нет в src, worker, scripts, public", hits.length === 0, hits.join(", "));

// 6. Подвал и пересчёт старых проверок
check("версия в подвале 0.46 (ru/kk/en)", [ru, kk, en].every((d) => /0\.(4[678]|5[012])/.test(d["footer.version"])));
runOld("check-data-0-40.mjs", 169);
runOld("check-data-0-41.mjs", 1309);
runOld("check-data-0-44.mjs", 1033);
runOld("check-data-0-45.mjs", 37);
runOld("check-i18n.mjs");

finish("check-data-0-46");
