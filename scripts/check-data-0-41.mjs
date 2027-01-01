// Проверки 0.41: 62 новые карточки из легенд (полные данные) + 76 карточек «данные уточняются»; цены старых 63 не менялись.
//   node scripts/check-data-0-41.mjs [корень проекта]
import { ROOT, check, exists, finish, load, read, runOld } from "./check-lib.mjs";
import { createHash } from "node:crypto";

const { products, categories, getProduct, PRODUCT_LINK_KINDS } = await load("src/data/products.ts");
const { pendingProducts, getPending } = await load("src/data/pending-products.ts");
const { firms } = await load("src/data/firms.ts");
const rulesMod = await load("src/data/order-rules.ts");
const { ORDER_RULES, DISPLAY_ONLY, lineSum, minimumQuantity, checkOrderQuantity } = rulesMod;
const { ru } = await load("src/i18n/ru.ts");
const { kk } = await load("src/i18n/kk.ts");
const { en } = await load("src/i18n/en.ts");

// id → [цена, минимум ₸ (null: без минимума), категория, фирма, число связей]: значения из legend-файлов категорий 1–8
const EXPECT = {
  "gauze-wipes-sterile": [250,25000,"consumables",null,3],
  "needle-container-kcb": [400,8000,"consumables",null,3],
  "plaster-bactericidal": [1500,15000,"consumables",null,2],
  "cotton-wool-medical": [300,15000,"consumables",null,2],
  "respirator-ffp2": [6000,60000,"consumables","med-protect",2],
  "shoe-covers": [1800,18000,"consumables","med-protect",2],
  "glucometer-strips": [4500,90000,"diagnostics",null,3],
  "lancets": [900,18000,"diagnostics",null,2],
  "glucometer-control": [1100,26400,"diagnostics",null,1],
  "spo2-sensors": [6500,6500,"diagnostics",null,1],
  "ecg-electrodes": [3200,64000,"diagnostics",null,2],
  "ecg-gel": [600,14400,"diagnostics",null,1],
  "ecg-paper": [700,35000,"diagnostics",null,1],
  "nebulizer-kit": [2400,2400,"diagnostics",null,1],
  "tonometer-cuff": [2800,2800,"diagnostics",null,1],
  "ophthalmoscope-kit": [18000,18000,"diagnostics",null,1],
  "pipette-tips": [3500,35000,"laboratory",null,1],
  "vacuum-tubes-edta": [5200,52000,"laboratory",null,1],
  "vacuum-tubes-gel": [5600,56000,"laboratory",null,1],
  "hematology-reagents": [185000,185000,"laboratory","hemolab",2],
  "hematology-wash": [24000,24000,"laboratory",null,1],
  "biochem-reagents": [142000,142000,"laboratory","hemolab",2],
  "biochem-cuvettes": [16000,16000,"laboratory",null,1],
  "lab-control-calibrators": [38000,38000,"laboratory",null,2],
  "sterilization-indicators": [7800,78000,"laboratory",null,1],
  "distilled-water": [1800,7200,"laboratory",null,1],
  "sterilization-pouches": [6500,65000,"laboratory",null,2],
  "microscope-slides": [900,18000,"laboratory",null,1],
  "centrifuge-tubes": [2600,26000,"laboratory",null,1],
  "fluorograph-film-old": [1800000,1800000,"imaging","energoluch",3],
  "fluoro-film-roll": [18000,180000,"imaging","radiaxis",1],
  "developer-fixer-set": [4800,4800,"imaging",null,1],
  "film-cassette": [22000,22000,"imaging",null,1],
  "fluorograph-digital": [6500000,6500000,"imaging","energoluch",3],
  "imager-dry-printer": [2400000,2400000,"imaging","radiaxis",6],
  "dry-film-35x43": [38000,190000,"imaging","radiaxis",1],
  "dry-film-25x30": [26000,130000,"imaging","radiaxis",1],
  "us-probe-convex": [280000,280000,"imaging",null,2],
  "us-probe-linear": [260000,260000,"imaging",null,2],
  "us-probe-sector": [350000,350000,"imaging",null,1],
  "mri-coil-head": [1800000,1800000,"imaging","tesla-space",1],
  "mri-coil-knee": [1200000,1200000,"imaging","tesla-space",1],
  "xray-apron": [85000,85000,"imaging","radiaxis",4],
  "us-gel-5l": [7500,7500,"imaging","radiaxis",2],
  "ct-injector-set": [3400,85000,"imaging",null,1],
  "exam-couch-paper": [2100,25200,"rehab",null,2],
  "crutch-tips": [450,22500,"rehab",null,2],
  "pillow-antidecubitus": [14500,14500,"rehab","orthostable",2],
  "bedside-table": [32000,32000,"rehab","orthostable",1],
  "defib-electrodes": [18500,18500,"first-aid",null,1],
  "kit-refill": [2900,2900,"first-aid",null,5],
  "defib-battery": [62000,62000,"first-aid",null,1],
  "triangular-bandage": [180,18000,"first-aid",null,2],
  "cpr-mask": [1100,27500,"first-aid",null,2],
  "suture-material": [5400,54000,"surgery",null,2],
  "gloves-surgical-sterile": [9800,39200,"surgery","lu-xen-sterile",3],
  "surgical-gown-sterile": [7200,72000,"surgery","med-protect",1],
  "lamp-led-module": [48000,48000,"surgery",null,1],
  "antiseptic-skin": [2400,28800,"solutions","aquamed",3],
  "surface-disinfectant": [9500,38000,"solutions","med-protect",2],
  "hand-gel": [1400,16800,"solutions","aquamed",2],
  "ringer-400": [750,null,"solutions","aquamed",2],
};
// Цены (и цены вариантов) исходных товаров на момент 0.40 (с 0.47 шприцы одной карточкой `syringe`: 62 вместо 63; с 0.47.1 в ней шесть вариантов, увеличенный шприц снова отдельная карточка `enlarged-syringe`); любое изменение = красная проверка
const BASELINE = {"syringe":[37,"insulin-syringe-1ml:68","regular-syringe-1ml:37","regular-syringe-2ml:41","regular-syringe-5ml:45","regular-syringe-10ml:48","regular-syringe-20ml:53"],"gloves-nitrile":[3800],"tonometer-auto":[18900],"pulse-oximeter":[9500],"thermometer-ir":[7200],"microscope-bio":[365000],"centrifuge-lab":[289000],"ultrasound-portable":[4850000],"ct-scanner-64":[285000000],"mri-scanner-15t":[520000000],"wheelchair-basic":[62000],"exam-couch":[94000],"mask-3layer":[1200],"bandage-sterile":[350],"bandage-elastic":[900],"wipes-alcohol":[1100],"stethoscope":[8500],"glucometer":[11500],"ecg-portable":[345000],"ecg-home":[390000],"nebulizer":[21500],"scale-height-medical":[78000],"ophthalmoscope":[96000],"skin-transilluminator-ledx":[134000],"autoclave-benchtop":[1250000],"hematology-analyzer":[3900000],"biochem-analyzer-hemolab-biosemi":[2650000],"lab-refrigerator":[640000],"pipette-variable":[58000],"xray-digital":[38500000],"ultrasound-stationary":[14200000],"xray-dental":[2900000],"crutches":[9800],"walker":[21000],"mattress-antidecubitus":[38000],"bed-functional":[285000],"screen-medical":[54000],"kit-ai2":[1800],"kit-rescuex-trail":[14500],"kit-rescuex-compact":[9800],"kit-car":[3200],"kit-rescuex-tactical":[22500],"tourniquet-esmarch":[700],"tourniquet-tactical":[7800],"hemostat-rescuex-stop":[6500],"dressing-individual":[450],"splint-wire":[2400],"splint-rescuex-roll":[8900],"blanket-rescue":[600],"defibrillator-portable":[1450000],"surgical-set-surgsoft":[68000],"surgical-set-field-surgsoft":[54000],"instrument-set-general":[32000],"scalpel-disposable":[4200],"lamp-surgical":[385000],"transfusion-set":[29000],"peroxide-3":[450],"peroxide-concentrate":[17000],"medication-kit":[8500],"water-tablets-aquamed-pure":[1500],"saline-bottle":[600],"vitamins-aquamed-vita":[2200]};
const BASELINE_SHA = "5691640749f09affa8050107da99cb94a6628f27da70daa7f83b5af4f0c13af3";
const SKIPPED_LS = ["alcohol-70", "iodine-5"]; // ЛС: реестра продавцов нет, не добавлены
const PENDING_IDS = ["iv-set","iv-catheter","scalpel-blades","lamp-handle-covers","instrument-forceps","instrument-scissors","instrument-clamps","sterilization-box","instrument-detergent","tonometer-wrist","tonometer-mechanical","ecg-3ch","ecg-12ch","holter-monitor","crutches-elbow","walker-wheeled","otoscope","head-mirror","ear-irrigation-set","dental-handpiece-turbine","dental-mirror-probe-set","dental-filling-material","baby-scale","baby-height-meter","pulse-oximeter-pediatric","nebulizer-pediatric","surgical-suit","gown-disposable","cap-disposable","goggles-protective","face-shield","coverall-protective","bandage-scissors","bandage-clips","tape-fixing-roll","absorbent-pads","bedpan","rubber-ring","mattress-cellular","mattress-air-compressor","mattress-cover","wheelchair-cushion","bed-rails","urine-bag","foley-catheter","ambu-bag","laryngoscope","ett-tubes","patient-monitor","defib-trainer","defib-gel","defib-pads-pediatric","enlarged-syringe","us-cardiac","xray-mobile","us-probe-cover","xray-lead-screen","xray-lead-glasses","thyroid-collar","microscope-binocular","microscope-trinocular","microscope-lamp","centrifuge-12","centrifuge-24","centrifuge-rotors","coagulometer","urine-analyzer","lab-temp-logger","wheelchair-electric","wheelchair-commode","bed-2section","bed-3section","kit-office","kit-school","glucometer-2","thermometer-contact"];
const APPROX = ["tourniquet-esmarch", "dressing-individual", "splint-wire", "blanket-rescue"];

const baseIds = Object.keys(BASELINE);
const newIds = Object.keys(EXPECT);
const categoryIds = new Set(categories.map((c) => c.id));
const firmIds = new Set(firms.map((f) => f.id));
const cyr = (s) => /\p{Script=Cyrillic}/u.test(s);

// ---------- числа ----------
check("исходных карточек 62 (с 0.47; было 63)", baseIds.length === 62);
check("с полными данными: 62 + 62 + 76 = 200 (с 0.47.1; в 0.47 было 199, с 0.43 было 201)", products.length === 200, String(products.length));
check("«данные уточняются»: 0 (с 0.43; в 0.41 было 76, теперь все в products-priced.ts)", pendingProducts.length === 0, String(pendingProducts.length));
check("всего в каталоге 200", products.length + pendingProducts.length === 200);
const allIds = [...products.map((p) => p.id), ...pendingProducts.map((p) => p.id)];
check("id уникальны во всём каталоге", new Set(allIds).size === allIds.length, allIds.filter((id, i) => allIds.indexOf(id) !== i).join(","));
check("id: латиница, цифры, дефис", allIds.every((id) => /^[a-z0-9-]+$/.test(id)));
check("ЛС без реестра продавцов не добавлены", SKIPPED_LS.every((id) => !allIds.includes(id)));
check("реестра продавцов в коде нет", !exists("src/data/sellers.ts"));

// ---------- старые 63: цены без изменений ----------
const nowBase = {};
for (const id of baseIds) {
  const p = getProduct(id);
  check(`старый ${id} на месте`, p !== undefined);
  if (p) nowBase[id] = [p.price, ...(p.variants ?? []).map((v) => `${v.variantId}:${v.price}`)];
  if (p) check(`цена ${id} без изменений`, JSON.stringify(nowBase[id]) === JSON.stringify(BASELINE[id]), `${JSON.stringify(nowBase[id])} ≠ ${JSON.stringify(BASELINE[id])}`);
}
check("хэш цен 62 исходных (с 0.47; пересчитан в 0.47.1: у syringe шесть вариантов) сходится", createHash("sha256").update(JSON.stringify(nowBase)).digest("hex") === BASELINE_SHA);
check("порядок: 63 старых идут первыми", JSON.stringify(products.slice(0, 62).map((p) => p.id)) === JSON.stringify(baseIds));
check("пометка «цена ориентировочная» ровно у четырёх †", JSON.stringify(products.filter((p) => p.priceApprox).map((p) => p.id).sort()) === JSON.stringify([...APPROX].sort()));

// Карточки, сменившие раздел в 0.46 (перераспределение категорий): ожидание «категория как в файле» берётся отсюда
const MOVED_0_46 = {"sterilization":["autoclave-benchtop","sterilization-indicators","sterilization-pouches","surface-disinfectant","peroxide-3","peroxide-concentrate","antiseptic-skin","hand-gel"],"cardiology":["ecg-portable","ecg-home","ecg-electrodes","ecg-gel","ecg-paper","tonometer-auto","tonometer-cuff"],"orthopedics":["crutches","walker","crutch-tips","splint-wire","splint-rescuex-roll"],"dentistry":["xray-dental"],"ppe":["mask-3layer","respirator-ffp2","shoe-covers","gloves-nitrile","gloves-surgical-sterile","surgical-gown-sterile"],"patient-care":["mattress-antidecubitus","pillow-antidecubitus","bed-functional"],"anesthesiology":["defibrillator-portable","defib-electrodes","defib-battery","cpr-mask"],"surgery":["lamp-handle-covers"],"consumables":["transfusion-set"],"ophthalmology":["ophthalmoscope","ophthalmoscope-kit"],"ent":["otoscope","head-mirror","ear-irrigation-set"]};
const CAT_0_46 = Object.fromEntries(Object.entries(MOVED_0_46).flatMap(([c, ids]) => ids.map((i) => [i, c])));

// ---------- 62 новые карточки ----------
check("62 новые карточки с ожидаемыми id", JSON.stringify(products.slice(62, 124).map((p) => p.id)) === JSON.stringify(newIds));
for (const id of newIds) {
  const p = getProduct(id);
  if (!p) { check(`новый ${id} есть`, false); continue; }
  const [price, minSum, cat, firm, links] = EXPECT[id];
  check(`${id}: цена как в легенде`, p.price === price && Number.isInteger(p.price) && p.price > 0, String(p.price));
  check(`${id}: категория как в файле (с учётом переезда 0.46)`, p.categoryId === (CAT_0_46[id] ?? cat) && categoryIds.has(p.categoryId));
  check(`${id}: фирма как в таблице (с 0.43 фирма есть у всех: у бывших «без фирмы» любая существующая)`, (firm === null ? p.firmId !== undefined : p.firmId === firm) && firmIds.has(p.firmId), String(p.firmId));
  check(`${id}: названия ru, kk, en; в en нет кириллицы`, p.name.ru && p.name.kk && p.name.en && !cyr(p.name.en) && p.description.ru && p.description.kk && p.description.en && !cyr(p.description.en));
  check(`${id}: фото нет (заглушка), файлы не придуманы`, p.image === null && p.images === undefined);
  check(`${id}: связей ${links}`, (p.related ?? []).length === links);
  check(`${id}: нет pending и нет поля country`, p.pending === undefined && !("country" in p));
  const rule = ORDER_RULES[id];
  if (rule) {
    check(`${id}: правило отпуска целое, шаг делит минимум`, Number.isInteger(rule.minQty) && Number.isInteger(rule.step) && rule.minQty >= 1 && rule.step >= 1 && rule.minQty % rule.step === 0);
    check(`${id}: минимум ${minSum} ₸ как в легенде`, minimumQuantity(id) * (p.price / rule.priceBasis) === minSum, String(minimumQuantity(id) * p.price));
    check(`${id}: lineSum(минимума) = минимум в ₸`, lineSum(id, minimumQuantity(id)) === minSum);
    check(`${id}: коробка = шаг (если шаг > 1)`, rule.step === 1 || (rule.inBox && rule.inBox.unit === rule.unit && rule.inBox.qty === rule.step), JSON.stringify(rule.inBox));
    check(`${id}: количество меньше минимума отклоняется`, rule.minQty === 1 || checkOrderQuantity(id, rule.minQty - 1) !== null);
    check(`${id}: минимум принимается`, checkOrderQuantity(id, rule.minQty) === null);
  } else {
    check(`${id}: без правила: поштучно (минимум = цене) или демо`, minSum === null || minSum === price);
  }
}
check("лишних правил отпуска нет (всё в ORDER_RULES — старые или новые)", Object.keys(ORDER_RULES).every((id) => baseIds.includes(id) || newIds.includes(id) || PENDING_IDS.includes(id)));
check("ringer-400: демо, не продаётся, как физраствор", getProduct("ringer-400")?.demoOnly === true && DISPLAY_ONLY["ringer-400"]?.unit === "bottle");

// ---------- связи ----------
for (const p of products) {
  for (const link of p.related ?? []) {
    check(`${p.id} → ${link.id}: карточка существует`, allIds.includes(link.id));
    check(`${p.id} → ${link.id}: допустимый вид «${link.kind}»`, PRODUCT_LINK_KINDS.includes(link.kind));
    check(`${p.id} → ${link.id}: не на себя`, link.id !== p.id);
  }
}
check("виды связи: ровно четыре", PRODUCT_LINK_KINDS.length === 4);

// ---------- «данные уточняются» ----------
check("76 бывших «данные уточняются» идут после 125 с теми же id (с 0.43 в products-priced.ts)", JSON.stringify(products.slice(124).map((p) => p.id)) === JSON.stringify(PENDING_IDS));
for (const p of pendingProducts) {
  check(`${p.id}: pending: true`, p.pending === true);
  check(`${p.id}: нет цены, единицы, упаковки, правила отпуска, фирмы, связей`, !("price" in p) && !("unit" in p) && !("variants" in p) && !("firmId" in p) && !("related" in p) && !("inPack" in p) && !("inBox" in p) && !("minQty" in p));
  check(`${p.id}: нет записи в ORDER_RULES и DISPLAY_ONLY`, ORDER_RULES[p.id] === undefined && DISPLAY_ONLY[p.id] === undefined);
  check(`${p.id}: не в списке покупаемых (getProduct = undefined, корзина и консультант его не видят)`, getProduct(p.id) === undefined && getPending(p.id) === p);
  check(`${p.id}: категория существует`, categoryIds.has(p.categoryId));
  check(`${p.id}: приоритет ★, ○ или null`, p.priority === "★" || p.priority === "○" || p.priority === null);
  check(`${p.id}: названия ru, kk, en (в en нет кириллицы), фото нет`, p.name.ru && p.name.kk && p.name.en && !cyr(p.name.en) && p.image === null && p.description.ru && p.description.kk && !cyr(p.description.en));
}
for (const l of [ru, kk, en]) check("подпись «Цена и условия уточняются» есть", typeof l["product.pending"] === "string" && l["product.pending"].length > 5);
check("ru: «Цена и условия уточняются»", ru["product.pending"] === "Цена и условия уточняются");
check("ru: «цена ориентировочная»", ru["product.priceApprox"] === "цена ориентировочная");

// ---------- фото, поиск, каталог ----------
for (const p of products) if (p.image) check(`фото ${p.id}: файл существует`, exists("public" + p.image), p.image);
const catalogSource = read("src/pages/Catalog.tsx");
const cardSource = read("src/components/PendingCard.tsx");
const pageSource = read("src/pages/ProductPage.tsx");
check("каталог собирает products + pendingProducts", /\[\.\.\.listProducts\(\), \.\.\.listPending\(\)\]/.test(catalogSource) && catalogSource.includes("<PendingCard"));
check("страница карточки обрабатывает pending", pageSource.includes("getPending(") && pageSource.includes("<PendingPage"));
check("карточка и страница без цены: нет вызовов price(), NaN и кнопки заказа", !/price\(|NaN|useCart|add\(/.test(cardSource) && !/function PendingPage[\s\S]*?\n}\n\nexport function ProductPage/.exec(pageSource)?.[0].match(/price\(|useCart|add\(|canAddToCart/));
// Поиск как в Catalog.tsx: подстрока в названиях на трёх языках (у «full» ещё в описаниях)
const search = (needle) => [...products, ...pendingProducts].filter((p) => (("pending" in p) ? Object.values(p.name) : [...Object.values(p.name), ...Object.values(p.description)]).some((s) => s.toLowerCase().includes(needle.toLowerCase())));
for (const id of newIds) { const p = getProduct(id); check(`поиск находит ${id} по названию`, search(p.name.ru).some((x) => x.id === id) && search(p.name.en).some((x) => x.id === id) && search(p.name.kk).some((x) => x.id === id)); }
for (const p of pendingProducts) check(`поиск находит ${p.id} по названию`, search(p.name.ru).some((x) => x.id === p.id));
check("поиск «респиратор» находит новую карточку, «тонометр на запястье» — pending", search("респиратор").some((x) => x.id === "respirator-ffp2") && search("запястье").some((x) => x.id === "tonometer-wrist"));
const perCategory = categories.map((c) => [...products, ...pendingProducts].filter((p) => p.categoryId === c.id).length);
check("счётчик по категориям сходится с 200", perCategory.reduce((a, b) => a + b, 0) === 200 && perCategory.every((n) => n > 0), perCategory.join("+"));

// ---------- что не тронуто ----------
runOld("check-i18n.mjs");
runOld("check-photo-intake.mjs", 651);
runOld("check-data-0-40.mjs");

finish("check-data-0-41");
