// Проверки 0.43 (слой «данные»): 200 карточек с ценой и фирмой (с 0.47.1), 17 фирм, 76 бывших «данные уточняются», ребрендинг десяти. Лёгкая, без мутаций.
//   node scripts/check-data-0-43.mjs [корень проекта]
import { ROOT, check, finish, load, read } from "./check-lib.mjs";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const { products, getProduct } = await load("src/data/products.ts");
const { pendingProducts } = await load("src/data/pending-products.ts");
const { firms } = await load("src/data/firms.ts");
const { ORDER_RULES, minimumQuantity, UNIT_LABELS } = await load("src/data/order-rules.ts");
const { ru } = await load("src/i18n/ru.ts");
const { kk } = await load("src/i18n/kk.ts");
const { en } = await load("src/i18n/en.ts");

// id → [тип 1–6, цена ₸, число в коробке (1 = поштучно), фирма]: раздел 2 kazmed_data_master_2026-12-30.md
const EXPECT = {
  "us-cardiac": [1,21500000,1,"energoluch"],
  "xray-mobile": [1,24500000,1,"energoluch"],
  "microscope-binocular": [1,245000,1,"hemolab"],
  "microscope-trinocular": [1,540000,1,"hemolab"],
  "centrifuge-12": [1,189000,1,"hemolab"],
  "centrifuge-24": [1,345000,1,"hemolab"],
  "coagulometer": [1,1650000,1,"hemolab"],
  "urine-analyzer": [1,1350000,1,"hemolab"],
  "patient-monitor": [1,780000,1,"biopulse"],
  "wheelchair-electric": [1,2540000,1,"orthostable"],
  "wheelchair-commode": [1,378000,1,"orthostable"],
  "bed-2section": [1,265000,1,"orthostable"],
  "bed-3section": [1,335000,1,"orthostable"],
  "mattress-cellular": [1,126000,1,"orthostable"],
  "mattress-air-compressor": [1,252000,1,"orthostable"],
  "walker-wheeled": [1,34000,1,"orthostable"],
  "xray-lead-screen": [1,420000,1,"radiaxis"],
  "baby-scale": [1,68000,1,"neocare"],
  "baby-height-meter": [1,28000,1,"neocare"],
  "tonometer-wrist": [2,24500,1,"biopulse"],
  "tonometer-mechanical": [2,16800,1,"biopulse"],
  "ecg-3ch": [2,295000,1,"biopulse"],
  "ecg-12ch": [2,590000,1,"biopulse"],
  "holter-monitor": [2,480000,1,"biopulse"],
  "otoscope": [2,42000,1,"sametova-pozornost"],
  "head-mirror": [2,12500,1,"sametova-pozornost"],
  "pulse-oximeter-pediatric": [2,14500,1,"biopulse"],
  "nebulizer-pediatric": [2,24500,1,"neocare"],
  "ambu-bag": [2,22000,1,"neocare"],
  "laryngoscope": [2,58000,1,"neocare"],
  "defib-trainer": [2,385000,1,"rescuex"],
  "glucometer-2": [2,9800,1,"hemolab"],
  "thermometer-contact": [2,5400,1,"biopulse"],
  "dental-handpiece-turbine": [2,62000,1,"dentora"],
  "lab-temp-logger": [2,38500,1,"hemolab"],
  "crutches-elbow": [2,11500,1,"orthostable"],
  "microscope-lamp": [2,8500,1,"hemolab"],
  "instrument-forceps": [3,3800,1,"surgsoft-ti-tools"],
  "instrument-scissors": [3,4200,1,"surgsoft-ti-tools"],
  "instrument-clamps": [3,3500,1,"surgsoft-ti-tools"],
  "bandage-scissors": [3,2900,1,"lu-xen-sterile"],
  "goggles-protective": [3,3800,1,"med-protect"],
  "face-shield": [3,2600,1,"med-protect"],
  "xray-lead-glasses": [3,145000,1,"radiaxis"],
  "thyroid-collar": [3,48000,1,"radiaxis"],
  "mattress-cover": [3,8500,1,"orthostable"],
  "wheelchair-cushion": [3,16500,1,"orthostable"],
  "bed-rails": [3,28000,1,"orthostable"],
  "bedpan": [3,3900,1,"med-protect"],
  "rubber-ring": [3,3500,1,"orthostable"],
  "sterilization-box": [3,14500,1,"med-protect"],
  "surgical-suit": [3,27500,1,"med-protect"],
  "iv-set": [4,190,100,"lu-xen-sterile"],
  "iv-catheter": [4,260,100,"lu-xen-sterile"],
  "scalpel-blades": [4,5800,10,"surgsoft-ti-tools"],
  "lamp-handle-covers": [4,4200,10,"energoluch"],
  "gown-disposable": [4,2800,10,"med-protect"],
  "cap-disposable": [4,1400,10,"med-protect"],
  "coverall-protective": [4,1700,25,"med-protect"],
  "bandage-clips": [4,900,10,"lu-xen-sterile"],
  "tape-fixing-roll": [4,450,24,"lu-xen-sterile"],
  "absorbent-pads": [4,2100,10,"med-protect"],
  "urine-bag": [4,190,100,"lu-xen-sterile"],
  "foley-catheter": [4,480,50,"lu-xen-sterile"],
  "ett-tubes": [4,1900,10,"neocare"],
  "us-probe-cover": [4,3800,10,"radiaxis"],
  "defib-pads-pediatric": [4,16500,1,"rescuex"],
  "enlarged-syringe": [2,7800,1,"vetapro"],
  "kit-office": [5,12500,1,"aquamed"],
  "kit-school": [5,9800,1,"aquamed"],
  "ear-irrigation-set": [5,4500,1,"sametova-pozornost"],
  "dental-mirror-probe-set": [5,14500,1,"dentora"],
  "dental-filling-material": [5,38000,1,"dentora"],
  "centrifuge-rotors": [5,65000,1,"hemolab"],
  "instrument-detergent": [6,7800,4,"med-protect"],
  "defib-gel": [6,650,24,"rescuex"],
};
// десять переименованных: id → [ru, фирма]
const RENAMED = {
  "biochem-analyzer-hemolab-biosemi": ["Полуавтоматический биохимический анализатор Hemolab BioSemi", "hemolab"],
  "kit-rescuex-trail": ["Аптечка Rescuex Trail", "rescuex"],
  "kit-rescuex-compact": ["Аптечка Rescuex Compact", "rescuex"],
  "hemostat-rescuex-stop": ["Гемостатик Rescuex Stop", "rescuex"],
  "splint-rescuex-roll": ["Шина Rescuex Roll", "rescuex"],
  "vitamins-aquamed-vita": ["Витамины Aquamed Vita (банка)", "aquamed"],
  "water-tablets-aquamed-pure": ["Таблетки для очистки воды Aquamed Pure", "aquamed"],
  "kit-rescuex-tactical": ["Аптечка тактическая индивидуальная Rescuex Tactical (IFAK)", "rescuex"],
  "surgical-set-surgsoft": ["Хирургический набор SurgSoft Set", "surgsoft-ti-tools"],
  "surgical-set-field-surgsoft": ["Полевой хирургический набор SurgSoft Field", "surgsoft-ti-tools"],
};

// ---------- числа ----------
const firmIds = new Set(firms.map((f) => f.id));
check("200 карточек (с 0.47.1; в 0.47 было 199, до 0.47 было 201)", products.length === 200, String(products.length));
check("pending-карточек 0", pendingProducts.length === 0, String(pendingProducts.length));
check("17 фирм (с 0.47.1; в 0.47 было 16), id уникальны", firms.length === 17 && firmIds.size === 17, String(firms.length));
for (const id of ["surgsoft-ti-tools", "sametova-pozornost", "instant-view", "illumatron"]) check(`фирма ${id} есть`, firmIds.has(id));
check("«Sametová pozornost» с диакритикой", firms.find((f) => f.id === "sametova-pozornost")?.name === "Sametová pozornost");
check("легенда SurgSoft: «в Миннеаполисе»", firms.find((f) => f.id === "surgsoft-ti-tools")?.legend.includes("в Миннеаполисе"));
for (const p of products) {
  check(`${p.id}: цена целая > 0`, Number.isInteger(p.price) && p.price > 0, String(p.price));
  check(`${p.id}: есть фирма и она существует`, p.firmId !== undefined && firmIds.has(p.firmId), String(p.firmId));
}
check("у каждой из 17 фирм есть хотя бы одна карточка", firms.every((f) => products.some((p) => p.firmId === f.id)), firms.filter((f) => !products.some((p) => p.firmId === f.id)).map((f) => f.id).join(","));

// ---------- 76 бывших «данные уточняются» ----------
const ids = Object.keys(EXPECT);
check("76 строк в таблице ожиданий (с 0.47.1; в 0.47 было 75)", ids.length === 76, String(ids.length));
for (const id of ids) {
  const p = getProduct(id);
  if (!p) { check(`${id} есть в products`, false); continue; }
  const [type, price, box, firm] = EXPECT[id];
  check(`${id}: цена ${price}`, p.price === price, String(p.price));
  check(`${id}: фирма ${firm}`, p.firmId === firm, String(p.firmId));
  check(`${id}: нет pending, фото нет, связей нет`, p.pending === undefined && p.image === null && p.related === undefined);
  const rule = ORDER_RULES[id];
  if (type === 4 && box > 1 || type === 6) {
    check(`${id}: коробкой, минимум = цена × коробка (${price * box})`, !!rule && rule.step === box && rule.minQty === box && minimumQuantity(id) * price === price * box, JSON.stringify(rule));
    check(`${id}: inBox = коробка`, rule?.inBox?.qty === box && rule.inBox.unit === rule.unit);
  } else if (type === 5) {
    check(`${id}: по одному, от 1`, !!rule && rule.minQty === 1 && rule.step === 1);
  } else {
    check(`${id}: поштучно, записи в ORDER_RULES нет`, rule === undefined);
  }
}
check("единицы «туба» и «компл.» подписаны на трёх языках", ["tube", "kit"].every((u) => UNIT_LABELS[u] && UNIT_LABELS[u].ru && UNIT_LABELS[u].kk && UNIT_LABELS[u].en));
check("шприц большого объёма: вторая цена 9 400 в варианте enlarged-syringe-300ml (карточка enlarged-syringe, с 0.47.1)", getProduct("enlarged-syringe").variants?.some((x) => x.variantId === "enlarged-syringe-300ml" && x.price === 9400) === true);

// ---------- ребрендинг десяти ----------
for (const [id, [name, firm]] of Object.entries(RENAMED)) {
  const p = getProduct(id);
  check(`${id}: на месте (id не менялся)`, p !== undefined);
  if (!p) continue;
  check(`${id}: название ru «${name}»`, p.name.ru === name, p.name.ru);
  check(`${id}: названия kk и en заполнены, в en нет кириллицы`, p.name.kk && p.name.en && !/\p{Script=Cyrillic}/u.test(p.name.en));
  check(`${id}: фирма ${firm}`, p.firmId === firm, String(p.firmId));
}
// старые названия не встречаются в src/ (id и пути фото строчными допустимы)
const OLD = [/Aceso/, /Xpress/, /Salewa/, /Grizzly/, /CALOK/, /Tigzresq/, /OLOLO/, /Аквапепс/, /Aquapeps/, /Surv12/, /\bCMS\b/, /(^|[^(])IFAK/, /гризли/];
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}
const srcFiles = walk(join(ROOT, "src"));
let hits = [];
for (const file of srcFiles) {
  const text = read(file.slice(ROOT.length + 1).replace(/\\/g, "/"));
  for (const re of OLD) { const m = text.match(re); if (m) hits.push(`${file.slice(ROOT.length + 1)}: ${m[0]}`); }
}
check("старые названия в src/ не найдены", hits.length === 0, hits.slice(0, 5).join("; "));
check("IFAK только в скобках у kit-rescuex-tactical", [ru, kk, en].length === 3 && ["ru", "kk", "en"].every((l) => /\(IFAK\)/.test(getProduct("kit-rescuex-tactical").name[l])));
check("версия в подвале 0.44 (с 0.44; в 0.43 было 0.43)", [ru, kk, en].every((d) => /0\.(4[45678]|5[012])/.test(d["footer.version"])));

finish("check-data-0-43");
