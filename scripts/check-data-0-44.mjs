// Проверки 0.44 (слой «категории и названия»): 18 категорий, перенос 46 карточек, ru-названия 76 карточек = мастер, id и цены прежние,
// исправления дефектов 0.43 (коробочный отпуск при добавлении в корзину, ввод количества, поиск по псевдонимам).
//   node scripts/check-data-0-44.mjs [корень проекта]
import { check, finish, load, read } from "./check-lib.mjs";

const { products, categories } = await load("src/data/products.ts");
const { addLine } = await load("src/data/lines.ts");
const { normalizeCartQuantity, ORDER_RULES } = await load("src/data/order-rules.ts");
const { ru } = await load("src/i18n/ru.ts");
const { kk } = await load("src/i18n/kk.ts");
const { en } = await load("src/i18n/en.ts");

// Раздел 2 kazmed_data_master_2026-12-30.md: ru-названия 76 карточек (№ 180 без пометки «цена за 200/300мл»)
const MASTER_NAMES = {
  "us-cardiac": "УЗИ кардиологический (премиум)",
  "xray-mobile": "Рентген мобильный палатный",
  "microscope-binocular": "Микроскоп бинокулярный",
  "microscope-trinocular": "Микроскоп тринокулярный",
  "centrifuge-12": "Центрифуга на 12 пробирок",
  "centrifuge-24": "Центрифуга на 24 пробирки",
  "coagulometer": "Коагулометр",
  "urine-analyzer": "Анализатор мочи",
  "patient-monitor": "Пульсоксиметр-монитор для постели",
  "wheelchair-electric": "Кресло-коляска с электроприводом",
  "wheelchair-commode": "Кресло-коляска туалетная",
  "bed-2section": "Кровать 2-секционная",
  "bed-3section": "Кровать 3-секционная",
  "mattress-cellular": "Матрас противопролежневый ячеистый",
  "mattress-air-compressor": "Матрас противопролежневый воздушный с компрессором",
  "walker-wheeled": "Ходунки на колёсах",
  "xray-lead-screen": "Рентгенозащитная ширма",
  "baby-scale": "Весы детские",
  "baby-height-meter": "Ростомер детский",
  "tonometer-wrist": "Тонометр на запястье",
  "tonometer-mechanical": "Тонометр механический",
  "ecg-3ch": "ЭКГ 3-канальный",
  "ecg-12ch": "ЭКГ 12-канальный",
  "holter-monitor": "Холтеровский монитор",
  "otoscope": "Отоскоп",
  "head-mirror": "Налобный рефлектор",
  "pulse-oximeter-pediatric": "Пульсоксиметр детский",
  "nebulizer-pediatric": "Небулайзер детский",
  "ambu-bag": "Мешок Амбу",
  "laryngoscope": "Ларингоскоп",
  "defib-trainer": "Дефибриллятор учебный",
  "glucometer-2": "Глюкометр (вторая модель)",
  "thermometer-contact": "Термометр электронный контактный",
  "dental-handpiece-turbine": "Наконечник турбинный",
  "lab-temp-logger": "Логгер температуры",
  "crutches-elbow": "Костыли локтевые",
  "microscope-lamp": "Запасная лампа для микроскопа",
  "instrument-forceps": "Пинцеты (отдельные)",
  "instrument-scissors": "Ножницы хирургические",
  "instrument-clamps": "Зажимы хирургические",
  "bandage-scissors": "Ножницы бинтовые",
  "goggles-protective": "Защитные очки",
  "face-shield": "Защитный щиток",
  "xray-lead-glasses": "Очки рентгенозащитные",
  "thyroid-collar": "Воротник на щитовидную железу",
  "mattress-cover": "Чехлы для матраса",
  "wheelchair-cushion": "Подушка на кресло-коляску",
  "bed-rails": "Поручни и штанги для кровати",
  "bedpan": "Судно",
  "rubber-ring": "Подкладной круг",
  "sterilization-box": "Бикс стерилизационный",
  "surgical-suit": "Костюм хирургический (куртка + брюки)",
  "iv-set": "Системы для внутривенных инфузий",
  "iv-catheter": "Катетеры внутривенные периферические",
  "scalpel-blades": "Лезвия для скальпелей",
  "lamp-handle-covers": "Стерильные чехлы на ручки операционной лампы",
  "gown-disposable": "Халат одноразовый",
  "cap-disposable": "Шапочка одноразовая",
  "coverall-protective": "Комбинезон защитный",
  "bandage-clips": "Клипсы-застёжки для бинтов",
  "tape-fixing-roll": "Лейкопластырь фиксирующий (рулон)",
  "absorbent-pads": "Пелёнки впитывающие",
  "urine-bag": "Мочеприёмник",
  "foley-catheter": "Катетер Фолея",
  "ett-tubes": "Интубационные трубки",
  "us-probe-cover": "Чехлы для датчиков УЗИ",
  "defib-pads-pediatric": "Электроды для дефибриллятора детские (комплект)",
  "enlarged-syringe": "Шприц большого объёма для животных (200 / 300 мл)",
  "kit-office": "Аптечка для офиса",
  "kit-school": "Аптечка для школы",
  "ear-irrigation-set": "Набор для промывания уха",
  "dental-mirror-probe-set": "Набор зеркал и зондов",
  "dental-filling-material": "Пломбировочный материал (набор)",
  "centrifuge-rotors": "Роторы и адаптеры к центрифуге",
  "instrument-detergent": "Моющее средство для инструментов, ёмкость 5 л",
  "defib-gel": "Гель для дефибриллятора"
};

// Категория → id карточек (catalog_expanded_2026-12-30.md, раздел 2; № 160–162 в first-aid по решению tester)
const MOVED = {
  "sterilization": ["sterilization-box", "instrument-detergent"],
  "cardiology": ["tonometer-wrist", "tonometer-mechanical", "ecg-3ch", "ecg-12ch", "holter-monitor"],
  "orthopedics": ["crutches-elbow", "walker-wheeled"],
  "ent": ["otoscope", "head-mirror", "ear-irrigation-set"], // до 0.46 это была общая категория «Офтальмология и ЛОР»
  "dentistry": ["dental-handpiece-turbine", "dental-mirror-probe-set", "dental-filling-material"],
  "pediatrics": ["baby-scale", "baby-height-meter", "pulse-oximeter-pediatric", "nebulizer-pediatric"],
  "ppe": ["surgical-suit", "gown-disposable", "cap-disposable", "goggles-protective", "face-shield", "coverall-protective"],
  "patient-care": ["absorbent-pads", "bedpan", "rubber-ring", "mattress-cellular", "mattress-air-compressor", "mattress-cover", "wheelchair-cushion", "bed-rails", "urine-bag", "foley-catheter"],
  "anesthesiology": ["ambu-bag", "laryngoscope", "ett-tubes", "patient-monitor", "defib-trainer", "defib-gel", "defib-pads-pediatric"],
  "veterinary": ["enlarged-syringe"],
  "first-aid": ["bandage-scissors", "bandage-clips", "tape-fixing-roll"]
};

// Перенос трёх карточек в «Расходные материалы» по смыслу (системы, катетеры, чехлы)
const TO_CONSUMABLES = ["iv-set", "iv-catheter"]; // lamp-handle-covers с 0.46 снова в surgery

// id → [цена ₸, фирма] до правки 0.44 (голова 902935a)
const BASELINE = {
  "syringe": [37, "lu-xen-sterile"],
  "gloves-nitrile": [3800, "med-protect"],
  "tonometer-auto": [18900, "biopulse"],
  "pulse-oximeter": [9500, "biopulse"],
  "thermometer-ir": [7200, "biopulse"],
  "microscope-bio": [365000, "hemolab"],
  "centrifuge-lab": [289000, "hemolab"],
  "ultrasound-portable": [4850000, "energoluch"],
  "ct-scanner-64": [285000000, "tesla-space"],
  "mri-scanner-15t": [520000000, "tesla-space"],
  "wheelchair-basic": [62000, "orthostable"],
  "exam-couch": [94000, "orthostable"],
  "mask-3layer": [1200, "med-protect"],
  "bandage-sterile": [350, "lu-xen-sterile"],
  "bandage-elastic": [900, "lu-xen-sterile"],
  "wipes-alcohol": [1100, "med-protect"],
  "stethoscope": [8500, "biopulse"],
  "glucometer": [11500, "hemolab"],
  "ecg-portable": [345000, "biopulse"],
  "ecg-home": [390000, "biopulse"],
  "nebulizer": [21500, "neocare"],
  "scale-height-medical": [78000, "neocare"],
  "ophthalmoscope": [96000, "instant-view"],
  "skin-transilluminator-ledx": [134000, "illumatron"],
  "autoclave-benchtop": [1250000, "med-protect"],
  "hematology-analyzer": [3900000, "hemolab"],
  "biochem-analyzer-hemolab-biosemi": [2650000, "hemolab"],
  "lab-refrigerator": [640000, "hemolab"],
  "pipette-variable": [58000, "hemolab"],
  "xray-digital": [38500000, "energoluch"],
  "ultrasound-stationary": [14200000, "energoluch"],
  "xray-dental": [2900000, "energoluch"],
  "crutches": [9800, "orthostable"],
  "walker": [21000, "orthostable"],
  "mattress-antidecubitus": [38000, "orthostable"],
  "bed-functional": [285000, "orthostable"],
  "screen-medical": [54000, "orthostable"],
  "kit-ai2": [1800, "rescuex"],
  "kit-rescuex-trail": [14500, "rescuex"],
  "kit-rescuex-compact": [9800, "rescuex"],
  "kit-car": [3200, "aquamed"],
  "kit-rescuex-tactical": [22500, "rescuex"],
  "tourniquet-esmarch": [700, "rescuex"],
  "tourniquet-tactical": [7800, "rescuex"],
  "hemostat-rescuex-stop": [6500, "rescuex"],
  "dressing-individual": [450, "rescuex"],
  "splint-wire": [2400, "rescuex"],
  "splint-rescuex-roll": [8900, "rescuex"],
  "blanket-rescue": [600, "rescuex"],
  "defibrillator-portable": [1450000, "rescuex"],
  "surgical-set-surgsoft": [68000, "surgsoft-ti-tools"],
  "surgical-set-field-surgsoft": [54000, "surgsoft-ti-tools"],
  "instrument-set-general": [32000, "surgsoft-ti-tools"],
  "scalpel-disposable": [4200, "surgsoft-ti-tools"],
  "lamp-surgical": [385000, "energoluch"],
  "transfusion-set": [29000, "hemolab"],
  "peroxide-3": [450, "aquamed"],
  "peroxide-concentrate": [17000, "aquamed"],
  "medication-kit": [8500, "aquamed"],
  "water-tablets-aquamed-pure": [1500, "aquamed"],
  "saline-bottle": [600, "aquamed"],
  "vitamins-aquamed-vita": [2200, "aquamed"],
  "gauze-wipes-sterile": [250, "lu-xen-sterile"],
  "needle-container-kcb": [400, "lu-xen-sterile"],
  "plaster-bactericidal": [1500, "lu-xen-sterile"],
  "cotton-wool-medical": [300, "lu-xen-sterile"],
  "respirator-ffp2": [6000, "med-protect"],
  "shoe-covers": [1800, "med-protect"],
  "glucometer-strips": [4500, "hemolab"],
  "lancets": [900, "lu-xen-sterile"],
  "glucometer-control": [1100, "hemolab"],
  "spo2-sensors": [6500, "biopulse"],
  "ecg-electrodes": [3200, "biopulse"],
  "ecg-gel": [600, "biopulse"],
  "ecg-paper": [700, "biopulse"],
  "nebulizer-kit": [2400, "neocare"],
  "tonometer-cuff": [2800, "biopulse"],
  "ophthalmoscope-kit": [18000, "instant-view"],
  "pipette-tips": [3500, "hemolab"],
  "vacuum-tubes-edta": [5200, "lu-xen-sterile"],
  "vacuum-tubes-gel": [5600, "lu-xen-sterile"],
  "hematology-reagents": [185000, "hemolab"],
  "hematology-wash": [24000, "hemolab"],
  "biochem-reagents": [142000, "hemolab"],
  "biochem-cuvettes": [16000, "hemolab"],
  "lab-control-calibrators": [38000, "hemolab"],
  "sterilization-indicators": [7800, "med-protect"],
  "distilled-water": [1800, "med-protect"],
  "sterilization-pouches": [6500, "med-protect"],
  "microscope-slides": [900, "hemolab"],
  "centrifuge-tubes": [2600, "lu-xen-sterile"],
  "fluorograph-film-old": [1800000, "energoluch"],
  "fluoro-film-roll": [18000, "radiaxis"],
  "developer-fixer-set": [4800, "radiaxis"],
  "film-cassette": [22000, "radiaxis"],
  "fluorograph-digital": [6500000, "energoluch"],
  "imager-dry-printer": [2400000, "radiaxis"],
  "dry-film-35x43": [38000, "radiaxis"],
  "dry-film-25x30": [26000, "radiaxis"],
  "us-probe-convex": [280000, "energoluch"],
  "us-probe-linear": [260000, "energoluch"],
  "us-probe-sector": [350000, "energoluch"],
  "mri-coil-head": [1800000, "tesla-space"],
  "mri-coil-knee": [1200000, "tesla-space"],
  "xray-apron": [85000, "radiaxis"],
  "us-gel-5l": [7500, "radiaxis"],
  "ct-injector-set": [3400, "radiaxis"],
  "exam-couch-paper": [2100, "med-protect"],
  "crutch-tips": [450, "orthostable"],
  "pillow-antidecubitus": [14500, "orthostable"],
  "bedside-table": [32000, "orthostable"],
  "defib-electrodes": [18500, "rescuex"],
  "kit-refill": [2900, "rescuex"],
  "defib-battery": [62000, "rescuex"],
  "triangular-bandage": [180, "rescuex"],
  "cpr-mask": [1100, "rescuex"],
  "suture-material": [5400, "lu-xen-sterile"],
  "gloves-surgical-sterile": [9800, "lu-xen-sterile"],
  "surgical-gown-sterile": [7200, "med-protect"],
  "lamp-led-module": [48000, "energoluch"],
  "antiseptic-skin": [2400, "aquamed"],
  "surface-disinfectant": [9500, "med-protect"],
  "hand-gel": [1400, "aquamed"],
  "ringer-400": [750, "aquamed"],
  "iv-set": [190, "lu-xen-sterile"],
  "iv-catheter": [260, "lu-xen-sterile"],
  "scalpel-blades": [5800, "surgsoft-ti-tools"],
  "lamp-handle-covers": [4200, "energoluch"],
  "instrument-forceps": [3800, "surgsoft-ti-tools"],
  "instrument-scissors": [4200, "surgsoft-ti-tools"],
  "instrument-clamps": [3500, "surgsoft-ti-tools"],
  "sterilization-box": [14500, "med-protect"],
  "instrument-detergent": [7800, "med-protect"],
  "tonometer-wrist": [24500, "biopulse"],
  "tonometer-mechanical": [16800, "biopulse"],
  "ecg-3ch": [295000, "biopulse"],
  "ecg-12ch": [590000, "biopulse"],
  "holter-monitor": [480000, "biopulse"],
  "crutches-elbow": [11500, "orthostable"],
  "walker-wheeled": [34000, "orthostable"],
  "otoscope": [42000, "sametova-pozornost"],
  "head-mirror": [12500, "sametova-pozornost"],
  "ear-irrigation-set": [4500, "sametova-pozornost"],
  "dental-handpiece-turbine": [62000, "dentora"],
  "dental-mirror-probe-set": [14500, "dentora"],
  "dental-filling-material": [38000, "dentora"],
  "baby-scale": [68000, "neocare"],
  "baby-height-meter": [28000, "neocare"],
  "pulse-oximeter-pediatric": [14500, "biopulse"],
  "nebulizer-pediatric": [24500, "neocare"],
  "surgical-suit": [27500, "med-protect"],
  "gown-disposable": [2800, "med-protect"],
  "cap-disposable": [1400, "med-protect"],
  "goggles-protective": [3800, "med-protect"],
  "face-shield": [2600, "med-protect"],
  "coverall-protective": [1700, "med-protect"],
  "bandage-scissors": [2900, "lu-xen-sterile"],
  "bandage-clips": [900, "lu-xen-sterile"],
  "tape-fixing-roll": [450, "lu-xen-sterile"],
  "absorbent-pads": [2100, "med-protect"],
  "bedpan": [3900, "med-protect"],
  "rubber-ring": [3500, "orthostable"],
  "mattress-cellular": [126000, "orthostable"],
  "mattress-air-compressor": [252000, "orthostable"],
  "mattress-cover": [8500, "orthostable"],
  "wheelchair-cushion": [16500, "orthostable"],
  "bed-rails": [28000, "orthostable"],
  "urine-bag": [190, "lu-xen-sterile"],
  "foley-catheter": [480, "lu-xen-sterile"],
  "ambu-bag": [22000, "neocare"],
  "laryngoscope": [58000, "neocare"],
  "ett-tubes": [1900, "neocare"],
  "patient-monitor": [780000, "biopulse"],
  "defib-trainer": [385000, "rescuex"],
  "defib-gel": [650, "rescuex"],
  "defib-pads-pediatric": [16500, "rescuex"],
  "enlarged-syringe": [7800, "vetapro"],
  "us-cardiac": [21500000, "energoluch"],
  "xray-mobile": [24500000, "energoluch"],
  "us-probe-cover": [3800, "radiaxis"],
  "xray-lead-screen": [420000, "radiaxis"],
  "xray-lead-glasses": [145000, "radiaxis"],
  "thyroid-collar": [48000, "radiaxis"],
  "microscope-binocular": [245000, "hemolab"],
  "microscope-trinocular": [540000, "hemolab"],
  "microscope-lamp": [8500, "hemolab"],
  "centrifuge-12": [189000, "hemolab"],
  "centrifuge-24": [345000, "hemolab"],
  "centrifuge-rotors": [65000, "hemolab"],
  "coagulometer": [1650000, "hemolab"],
  "urine-analyzer": [1350000, "hemolab"],
  "lab-temp-logger": [38500, "hemolab"],
  "wheelchair-electric": [2540000, "orthostable"],
  "wheelchair-commode": [378000, "orthostable"],
  "bed-2section": [265000, "orthostable"],
  "bed-3section": [335000, "orthostable"],
  "kit-office": [12500, "aquamed"],
  "kit-school": [9800, "aquamed"],
  "glucometer-2": [9800, "hemolab"],
  "thermometer-contact": [5400, "biopulse"]
};

const byId = new Map(products.map((p) => [p.id, p]));

check("категорий 19 (с 0.47.1 «Ветеринария» снова; в 0.47 было 18, в 0.46 было 19)", categories.length === 19, String(categories.length));
check("карточек 200 (с 0.47.1; в 0.47 было 199, до 0.47 было 201)", products.length === 200, String(products.length));
const categoryIds = new Set(categories.map((c) => c.id));
for (const c of categories) check(`${c.id}: в категории есть карточка`, products.some((p) => p.categoryId === c.id));
for (const p of products) check(`${p.id}: categoryId существует`, categoryIds.has(p.categoryId), p.categoryId);
for (const c of categories) {
  check(`${c.id}: название на ru, kk, en`, ["ru", "kk", "en"].every((l) => typeof c.name[l] === "string" && c.name[l].length > 0));
  check(`${c.id}: описание на ru, kk, en`, ["ru", "kk", "en"].every((l) => typeof c.description[l] === "string" && c.description[l].length > 0));
}
check("первые восемь категорий прежние, порядок сохранён", categories.slice(0, 8).map((c) => c.id).join() === "consumables,diagnostics,laboratory,imaging,rehab,first-aid,surgery,solutions");

let moved = 0;
for (const [cat, ids] of Object.entries(MOVED)) {
  for (const id of ids) { moved++; check(`${id}: в категории ${cat}`, byId.get(id)?.categoryId === cat, byId.get(id)?.categoryId); }
}
check("перенос по таблице: 46 карточек (с 0.47.1: 43 в новые + 3 в first-aid; в 0.47 было 45)", moved === 46, String(moved));
for (const id of TO_CONSUMABLES) check(`${id}: в consumables`, byId.get(id)?.categoryId === "consumables", byId.get(id)?.categoryId);
check("новые категории: 79 карточек (с 0.47.1; в 0.47 было 78: «Ветеринария» убрана)", ["sterilization","cardiology","orthopedics","ent","ophthalmology","dentistry","pediatrics","ppe","patient-care","anesthesiology","veterinary"].reduce((n, c) => n + products.filter((p) => p.categoryId === c).length, 0) === 79);

for (const [id, name] of Object.entries(MASTER_NAMES)) check(`${id}: ru-название = мастер`, byId.get(id)?.name.ru === name, byId.get(id)?.name.ru);
check("ru-названий в мастере 76 (с 0.47.1; в 0.47 было 75)", Object.keys(MASTER_NAMES).length === 76);

check("id прежние и в прежнем порядке (200: шприцы слиты в `syringe` с 0.47, `enlarged-syringe` отдельно с 0.47.1)", JSON.stringify(products.map((p) => p.id)) === JSON.stringify(Object.keys(BASELINE)));
for (const [id, [price, firm]] of Object.entries(BASELINE)) {
  const p = byId.get(id);
  check(`${id}: цена прежняя`, p?.price === price, String(p?.price));
  check(`${id}: фирма прежняя`, (p?.firmId ?? null) === firm, String(p?.firmId));
}

// Дефект 1: коробочный отпуск при добавлении в корзину
const added = (id) => addLine([], id)[0].quantity;
check("defib-gel: в корзину сразу 24 туб (15 600 ₸)", added("defib-gel") === 24 && added("defib-gel") * byId.get("defib-gel").price === 15600, String(added("defib-gel")));
check("iv-set: в корзину сразу 100 шт. (19 000 ₸)", added("iv-set") === 100 && added("iv-set") * byId.get("iv-set").price === 19000, String(added("iv-set")));
check("повторное добавление коробки: 48 туб", addLine(addLine([], "defib-gel"), "defib-gel")[0].quantity === 48);
check("товар поштучно: в корзину 1", added("tonometer-wrist") === 1 && added("ecg-12ch") === 1);
for (const p of products) {
  const rule = ORDER_RULES[p.id];
  const want = rule ? Math.max(1, Math.ceil(rule.minQty / rule.priceBasis)) : 1;
  check(`${p.id}: добавление = минимум правила в единицах корзины`, added(p.id) === want, `${added(p.id)} / ${want}`);
}
check("шприцы (с 0.47, карточка syringe): обычный и инсулиновый сразу минимумом 5000 шт., увеличенный 1 шт.", addLine([], "syringe", "regular-syringe-5ml")[0].quantity === 5000 && addLine([], "syringe", "insulin-syringe-1ml")[0].quantity === 5000 && addLine([], "syringe", "enlarged-syringe-300ml")[0].quantity === 1);

// Дефект 3: приведение набранного количества (минимум и шаг правила)
check("defib-gel: набрано 3 → 24", normalizeCartQuantity("defib-gel", 3) === 24);
check("defib-gel: набрано 40 → 48 (ближайшая коробка)", normalizeCartQuantity("defib-gel", 40) === 48);
check("defib-gel: набрано 36 (середина) → 48", normalizeCartQuantity("defib-gel", 36) === 48);
check("defib-gel: набрано 48 → 48", normalizeCartQuantity("defib-gel", 48) === 48);
check("iv-set: набрано 130 → 100", normalizeCartQuantity("iv-set", 130) === 100);
check("поштучный товар: 3 → 3, пусто и NaN → 1, 0 → 1", normalizeCartQuantity("tonometer-wrist", 3) === 3 && normalizeCartQuantity("tonometer-wrist", NaN) === 1 && normalizeCartQuantity("tonometer-wrist", 0) === 1);
check("шприцы (с 0.47): набрано 3 → 5000 шт., 12000 → 10000 шт.", normalizeCartQuantity("syringe", 3, "regular-syringe-5ml") === 5000 && normalizeCartQuantity("syringe", 12000, "regular-syringe-5ml") === 10000);
check("предел: не больше 10000", normalizeCartQuantity("tonometer-wrist", 99999) === 10000);
const cart = read("src/pages/Cart.tsx");
check("Cart.tsx: поле количества без принудительной единицы (нет `|| 1` в onChange)", !/onChange=\{\(e\) => setQuantity\([^)]*\|\| 1/.test(cart) && /onBlur/.test(cart) && /Enter/.test(cart));

// Дефект 2: поиск каталога учитывает aliases (по тому же предикату, что в Catalog.tsx)
const catalogSrc = read("src/pages/Catalog.tsx");
check("Catalog.tsx: поиск включает p.aliases", /p\.aliases/.test(catalogSrc));
const search = (q) => {
  const needle = q.trim().toLowerCase();
  return products.filter((p) => [...Object.values(p.name), ...Object.values(p.description), ...(p.aliases ?? [])].some((s) => s.toLowerCase().includes(needle))).map((p) => p.id);
};
// 0.44.1: прежних названий десяти карточек нет ни в поиске, ни в данных, ни в id (решение автора 30.12)
const NEW_IDS = ["biochem-analyzer-hemolab-biosemi", "kit-rescuex-trail", "kit-rescuex-compact", "hemostat-rescuex-stop", "splint-rescuex-roll", "vitamins-aquamed-vita", "water-tablets-aquamed-pure", "kit-rescuex-tactical", "surgical-set-surgsoft", "surgical-set-field-surgsoft"];
const OLD_IDS = ["biochem-analyzer-aceso-xpress", "kit-salewa-first-aid", "kit-grizzly", "hemostat-calok-b", "splint-tigzresq", "vitamins-ololo", "water-tablets-aquapeps", "kit-ifak", "surgical-set-cms", "surgical-set-field-surv12"];
const allIds = products.map((p) => p.id);
check("десять новых id есть и уникальны", NEW_IDS.every((id) => allIds.filter((x) => x === id).length === 1), NEW_IDS.filter((id) => allIds.filter((x) => x === id).length !== 1).join());
check("прежних десяти id в данных нет", OLD_IDS.every((id) => !allIds.includes(id)));
check("все id товаров уникальны", new Set(allIds).size === allIds.length);
check("поиск «Rescuex» находит kit-rescuex-compact", search("Rescuex").includes("kit-rescuex-compact"));
check("поиск «rescuex» находит все пять карточек Rescuex", ["kit-rescuex-trail", "kit-rescuex-compact", "hemostat-rescuex-stop", "splint-rescuex-roll", "kit-rescuex-tactical"].every((id) => search("rescuex").includes(id)));
check("поиск «рескюекс» ничего не находит", search("рескюекс").length === 0, search("рескюекс").join());
check("поиск «рескюэкс» ничего не находит", search("рескюэкс").length === 0, search("рескюэкс").join());
for (const w of ["гризли", "grizzly", "салева", "salewa", "ацесо", "aceso", "калок", "calok", "тигзреск", "tigzresq", "ололо", "ololo", "аквапепс", "aquapeps", "сурв12", "surv12"]) {
  const found = search(w).filter((id) => NEW_IDS.includes(id));
  check(`поиск «${w}» не находит ни одну из десяти карточек`, found.length === 0, found.join());
}
check("поиск «CMS» не находит surgical-set-surgsoft", !search("CMS").includes("surgical-set-surgsoft"));
check("поиск «IFAK» находит kit-rescuex-tactical (по названию)", search("IFAK").includes("kit-rescuex-tactical"));
check("алиас «компакт» убран (0.48.1): у kit-rescuex-compact нет aliases", (products.find((p) => p.id === "kit-rescuex-compact").aliases ?? []).length === 0);
check("у десяти карточек нет прежних слов в aliases", products.filter((p) => NEW_IDS.includes(p.id)).every((p) => (p.aliases ?? []).every((a) => !/рескю|гризли|grizzly|салева|salewa|ацесо|aceso|калок|calok|тигзреск|tigzresq|ололо|ololo|аквапепс|aquapeps|сурв12|surv12|cms/i.test(a))));
check("у десяти карточек снята ссылка на старое фото (image: null)", products.filter((p) => NEW_IDS.includes(p.id)).every((p) => p.image === null));
{
  const fs = await import("node:fs");
  const path = await import("node:path");
  const root = process.argv[2] ?? ".";
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const files = ["src", "worker", "scripts", "public"].filter((d) => fs.existsSync(path.join(root, d))).flatMap((d) => walk(path.join(root, d))).filter((p) => !/check-data-0-44\.mjs$/.test(p));
  const hits = [];
  for (const file of files) {
    if (/\.(webp|png|jpe?g|ico|woff2?)$/i.test(file)) { if (OLD_IDS.some((id) => file.includes(id))) hits.push(file); continue; }
    const text = fs.readFileSync(file, "utf8");
    for (const id of OLD_IDS) if (text.includes(id)) hits.push(file + ": " + id);
  }
  check("прежних десяти id нет нигде в src/, worker/, scripts/, public/ (кроме списка в этой проверке)", hits.length === 0, hits.slice(0, 5).join("; "));
}

check("версия в подвале 0.44", [ru, kk, en].every((d) => /0\.(4[45678]|5[012])/.test(d["footer.version"])));
finish("check-data-0-44");
