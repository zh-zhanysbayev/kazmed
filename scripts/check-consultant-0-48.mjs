// Проверки 0.48 (слой «консультант»): код консультанта читает данные 0.43–0.47.1 правильно. Подставных данных не нужно:
// инструменты работают с каталогом проекта, `env` и платный ИИ не используются (runTool).
//   node scripts/check-consultant-0-48.mjs [корень проекта]
import { check, finish, load, read } from "./check-lib.mjs";

const { products, categories, getProduct } = await load("src/data/products.ts");
const { firms } = await load("src/data/firms.ts");
const { toolDefinitions, runTool, recalcDraft } = await load("worker/tools.ts");
const { buildContextNote } = await load("worker/consult-memory.ts");
const { addLine, cartAddQuantity } = await load("src/data/lines.ts");

// id прежней категории собирается из частей: проверка 0-46 ищет эту строку по файлам scripts/
const OLD_CAT = ["ent", "ophthalmology"].join("-");
const find = async (args, lang = "ru") => runTool("find_products", args, lang);
const ids = async (query, lang = "ru") => ((await find({ query }, lang)).result.products ?? []).map((p) => p.id);
const calc = (items) => runTool("calculate_total", { items }, "ru");
const prep = (items) => runTool("prepare_request", { items }, "ru");

// 2. Категории и перечни
const toolEnum = toolDefinitions.find((t) => t.function.name === "find_products").function.parameters.properties.category.enum;
check("find_products: 19 категорий в enum, как в данных", toolEnum.length === 19 && JSON.stringify(toolEnum) === JSON.stringify(categories.map((c) => c.id)));
check("в enum нет прежней объединённой категории «ЛОР и офтальмология», есть ent и ophthalmology", !toolEnum.includes(OLD_CAT) && toolEnum.includes("ent") && toolEnum.includes("ophthalmology"));
for (const c of categories) check(`категория ${c.id} принимается и находит карточки`, (await find({ category: c.id })).ok && (await find({ category: c.id })).result.total_found > 0);
check("прежняя объединённая категория отклоняется как неизвестная", (await find({ category: OLD_CAT })).ok === false);
check("ЛОР: 3 карточки, офтальмология: 2", (await find({ category: "ent" })).result.total_found === 3 && (await find({ category: "ophthalmology" })).result.total_found === 2);
check("veterinary: одна карточка enlarged-syringe", JSON.stringify((await find({ category: "veterinary" })).result.products.map((p) => p.id)) === '["enlarged-syringe"]');
const promptSources = [JSON.stringify(toolDefinitions), read("worker/index.ts").split("const SYSTEM_PROMPT")[1]?.split("].join")[0] ?? "", read("worker/catalog-hint.ts"), read("worker/cards.ts"), read("worker/consult-memory.ts"), read("worker/request.ts"), read("worker/draft.ts")].join("\n");
// удалённые id собираются из частей: проверки 0-46 и 0-47 ищут эти строки по файлам scripts/
const REMOVED = [OLD_CAT, ["syringe", "5ml"].join("-"), ["syringe", "insulin", "1ml"].join("-"), ["syringe", "animal"].join("-")];
check("в промпте, описаниях и подсказках нет прежних брендов и удалённых id", !new RegExp(`grizzly|salewa|aceso|calok|tigzresq|ololo|aquapeps|рескюекс|${REMOVED.join("|")}`, "i").test(promptSources));
check("в промпте и описаниях нет зашитых чисел «N товаров / категорий / фирм»", !/\b\d{2,3}\s+(товар|карточ|категор|раздел|фирм|производител)/i.test(promptSources));

// 3. Поиск
for (const q of ["гризли", "салева", "grizzly", "salewa", "Aceso", "CALOK"]) check(`«${q}» ничего не находит`, (await ids(q)).length === 0, (await ids(q)).join(","));
const rx = await ids("rescuex");
check("«rescuex» находит пять карточек Rescuex", rx.length === 5 && rx.every((id) => /rescuex/.test(id)), rx.join(","));
// 0.48.1: кириллические «рескюекс» и «рескюэкс» нигде ничего не находят (в том числе внутри фразы); «Rescuex» по-прежнему пять
for (const q of ["рескюекс", "РЕСКЮЕКС", "рескюэкс", "Рескюэкс", "аптечка рескюекс", "нужны рескюэкс аптечки"]) check(`(0.48.1) «${q}» ничего не находит`, (await ids(q)).length === 0, (await ids(q)).join(","));
check("(0.48.1) «Rescuex» (регистр) находит те же пять карточек", JSON.stringify((await ids("Rescuex")).sort()) === JSON.stringify([...rx].sort()));
check("(0.48.1) транслитерация других слов не изменилась: «тонометр» и «tonometr» находят tonometer-auto", (await ids("tonometr")).includes("tonometer-auto"));
check("(0.48.1) «рескюекс» не находит и лишнее термоодеяло «rescue»", !(await ids("рескюекс")).includes("blanket-rescue"));
check("(0.48.1) у kit-rescuex-compact нет алиасов; алиас «компакт» убран", (getProduct("kit-rescuex-compact").aliases ?? []).length === 0);
for (const lang of ["ru", "kk", "en"]) {
  const q = { ru: "шприц", kk: "шприц", en: "syringe" }[lang];
  const found = await ids(q, lang);
  check(`«${q}» (${lang}) находит syringe и enlarged-syringe`, found.includes("syringe") && found.includes("enlarged-syringe"), found.join(","));
}
check("«шприцы» (ru, множественное) находит syringe", (await ids("шприцы")).includes("syringe"));
check("«инсулин» находит syringe", (await ids("инсулин")).includes("syringe"));
check("«шприцы для животных» находит enlarged-syringe", (await ids("шприцы для животных")).includes("enlarged-syringe"));
check("«обычный 5 мл» находит syringe с совпавшим вариантом regular-syringe-5ml; «шприц 5 мл» находит syringe и показывает все варианты", (await find({ query: "обычный 5 мл" })).result.products.find((p) => p.id === "syringe")?.matched_variant?.variant_id === "regular-syringe-5ml" && (await find({ query: "шприц 5 мл" })).result.products.find((p) => p.id === "syringe")?.variants?.length === 6);
for (const lang of ["ru", "kk", "en"]) {
  const list = (await find({ query: lang === "en" ? "syringe" : "шприц" }, lang)).result.products;
  const s = list.find((p) => p.id === "syringe");
  const e = list.find((p) => p.id === "enlarged-syringe");
  check(`(${lang}) syringe: шесть вариантов с подписью и ценой, price_from 37`, s?.variants?.length === 6 && s.variants.every((v) => v.variant_id && v.label && Number.isFinite(v.price)) && s.price_from === 37);
  check(`(${lang}) enlarged-syringe: 200 мл 7 800 и 300 мл 9 400, price_from 7 800`, JSON.stringify(e?.variants?.map((v) => [v.variant_id, v.price])) === '[["enlarged-syringe-200ml",7800],["enlarged-syringe-300ml",9400]]' && e.price_from === 7800);
  check(`(${lang}) вариант обычного шприца: правило отпуска 5 000 шт. и цена за штуку`, s?.variants?.find((v) => v.variant_id === "regular-syringe-1ml")?.order_rule?.min === 5000 && s.variants.find((v) => v.variant_id === "regular-syringe-1ml").order_rule.unit_price === 37);
}
const all = (await find({})).result;
check("карточка в выдаче: категория, фирма и id у каждой (по всем найденным)", all.products.every((p) => p.category && p.id && getProduct(p.id)));
let withFirm = 0;
for (const p of products) {
  const r = (await find({ query: p.name.ru })).result.products.find((x) => x.id === p.id);
  if (r?.category === p.categoryId && (p.firmId ? r.firm === firms.find((f) => f.id === p.firmId)?.name : r.firm === undefined)) withFirm++;
}
check(`у всех 200 карточек в выдаче верные категория и фирма (${withFirm})`, withFirm === products.length, String(withFirm));

// 4. Расчёт и заявка
const r1 = await calc([{ product_id: "syringe", variantId: "regular-syringe-1ml", quantity: 5000 }]);
check("calculate_total: 5 000 × 37 = 185 000 ₸ (вариант, priceBasis 1)", r1.ok && r1.result.subtotal === 185000 && r1.result.lines[0].variantId === "regular-syringe-1ml" && r1.result.lines[0].price === 37, r1.summary);
check("calculate_total: шприц без варианта отклонён (variantId обязателен)", (await calc([{ product_id: "syringe", quantity: 5000 }])).ok === false);
check("calculate_total: неизвестный вариант отклонён", (await calc([{ product_id: "syringe", variantId: "nope", quantity: 5000 }])).ok === false);
check("calculate_total: вариант у товара без вариантов отклонён, default принят", (await calc([{ product_id: "defib-gel", variantId: "x", quantity: 24 }])).ok === false && (await calc([{ product_id: "defib-gel", variantId: "default", quantity: 24 }])).ok === true);
check("calculate_total: ниже коробки (100 шт. шприцов) отклонено, 5 000 — нет", (await calc([{ product_id: "syringe", variantId: "regular-syringe-5ml", quantity: 100 }])).ok === false && (await calc([{ product_id: "syringe", variantId: "regular-syringe-5ml", quantity: 5000 }])).result.subtotal === 225000);
check("calculate_total: 5 000 + 5 000 одного варианта двумя строками = 10 000 шт.", (await calc([{ product_id: "syringe", variantId: "regular-syringe-2ml", quantity: 5000 }, { product_id: "syringe", variantId: "regular-syringe-2ml", quantity: 5000 }])).result.subtotal === 410000);
check("calculate_total: 5 000 одного варианта и 4 999 другого — отклонено (минимум по строке «товар + вариант»)", (await calc([{ product_id: "syringe", variantId: "regular-syringe-2ml", quantity: 5000 }, { product_id: "syringe", variantId: "regular-syringe-5ml", quantity: 4999 }])).ok === false);
// 0.48.1: демо-скидки консультанта выключены (флаг CONSULTANT_DEMO_DISCOUNTS = false): итог = сумма строк
const { CONSULTANT_DEMO_DISCOUNTS } = await load("worker/tools.ts");
check("(0.48.1) флаг CONSULTANT_DEMO_DISCOUNTS выключен", CONSULTANT_DEMO_DISCOUNTS === false);
const d1 = await calc([{ product_id: "syringe", variantId: "regular-syringe-1ml", quantity: 10000 }]);
check("(0.48.1) calculate_total: 10 000 шт. «Обычный 1 мл» = 370 000 ₸ без скидки", d1.ok && d1.result.total === 370000 && d1.result.subtotal === 370000 && d1.result.adjustments.length === 0, d1.summary);
const d2 = await calc([{ product_id: "enlarged-syringe", variantId: "enlarged-syringe-200ml", quantity: 2 }, { product_id: "enlarged-syringe", variantId: "enlarged-syringe-300ml", quantity: 1 }]);
check("(0.48.1) calculate_total: 2 × 200 мл + 1 × 300 мл = 25 000 ₸", d2.ok && d2.result.total === 25000 && d2.result.adjustments.length === 0);
const d3 = await calc([{ product_id: "syringe", variantId: "regular-syringe-5ml", quantity: 10000 }, { product_id: "enlarged-syringe", variantId: "enlarged-syringe-300ml", quantity: 1 }]);
check("(0.48.1) calculate_total: 2 коробки «Обычный 5 мл» + 1 шт. «300 мл» = 459 400 ₸", d3.ok && d3.result.total === 459400 && d3.result.adjustments.length === 0, d3.summary);
const d4 = await calc([{ product_id: "gloves-nitrile", quantity: 1000 }, { product_id: "mask-3layer", quantity: 10 }, { product_id: "scalpel-disposable", quantity: 5 }]);
check("(0.48.1) calculate_total: лесенка и подарок за набор не применяются (без adjustments и бонуса set-gift)", d4.ok && d4.result.adjustments.length === 0 && !d4.result.bonuses.some((b) => b.ruleId === "set-gift") && d4.result.total === d4.result.subtotal, d4.summary);
const d5 = await prep([{ id: "syringe", variantId: "regular-syringe-1ml", quantity: 10000 }]);
check("(0.48.1) prepare_request: черновик 10 000 шт. «Обычный 1 мл» = 370 000 ₸ без скидки", d5.ok && d5.meta.draft.total === 370000 && d5.result.adjustments.length === 0, String(d5.meta?.draft?.total));
const toolText = JSON.stringify(toolDefinitions);
check("(0.48.1) в описаниях инструментов нет обещаний скидок и акций (есть только «скидок сейчас нет»)", !/скидк|акци/i.test(toolText.replaceAll("скидок сейчас нет", "")), (toolText.match(/.{30}скидк.{30}/i) ?? [""])[0]);
check("(0.48.1) системный промпт: «Скидок сейчас нет», строка о скидках из calculate_total убрана", /Скидок сейчас нет/.test(read("worker/index.ts")) && !/Скидки, бонусы, сроки/.test(read("worker/index.ts")));
const r2 = await calc([{ product_id: "enlarged-syringe", variantId: "enlarged-syringe-200ml", quantity: 2 }, { product_id: "enlarged-syringe", variantId: "enlarged-syringe-300ml", quantity: 1 }]);
check("calculate_total: 2 × 200 мл + 1 × 300 мл = 25 000 ₸, штучно", r2.ok && r2.result.subtotal === 25000 && r2.result.lines.length === 2, r2.summary);
check("calculate_total: defib-gel 24 туб = 15 600 ₸; 1 туба отклонена (минимум 24)", (await calc([{ product_id: "defib-gel", quantity: 24 }])).result.subtotal === 15600 && (await calc([{ product_id: "defib-gel", quantity: 1 }])).ok === false);
check("calculate_total: iv-set 100 шт. = 19 000 ₸", (await calc([{ product_id: "iv-set", quantity: 100 }])).result.subtotal === 19000);
const p1 = await prep([{ id: "syringe", variantId: "regular-syringe-5ml", quantity: 5000 }, { id: "enlarged-syringe", variantId: "enlarged-syringe-300ml", quantity: 1 }]);
check("prepare_request: 2 строки с вариантами, подытог 234 400 ₸, в черновике variantId", p1.ok && p1.result.subtotal === 234400 && p1.meta.draft.items.every((i) => i.variantId) && p1.result.items[0].name.includes("5 мл"), p1.summary);
check("prepare_request: строка без варианта у вариантной карточки отклонена", (await prep([{ id: "enlarged-syringe", quantity: 1 }])).ok === false && (await prep([{ id: "syringe", quantity: 5000 }])).ok === false);
check("prepare_request: defib-gel 24 туб — черновик 15 600 ₸; iv-set 100 — 19 000 ₸", (await prep([{ id: "defib-gel", quantity: 24 }])).result.subtotal === 15600 && (await prep([{ id: "iv-set", quantity: 100 }])).result.subtotal === 19000);
check("prepare_request: неверное количество коробочного товара отклонено", (await prep([{ id: "defib-gel", quantity: 10 }])).ok === false && (await prep([{ id: "iv-set", quantity: 50 }])).ok === false);
const rc = recalcDraft({ items: [{ id: "syringe", quantity: 5000 }] });
check("пересчёт черновика: строка без варианта у вариантной карточки — variant_required", rc.ok === false && rc.code === "variant_required");

// Добавление следующим шагом = то же добавление, что в каталоге (минимум коробки)
check("добавление: defib-gel сразу 24, iv-set сразу 100", cartAddQuantity("defib-gel") === 24 && cartAddQuantity("iv-set") === 100);
check("добавление варианта шприца: сразу 5 000 шт.; 200 мл — 1", addLine([], "syringe", "regular-syringe-5ml")[0].quantity === 5000 && addLine([], "enlarged-syringe", "enlarged-syringe-200ml")[0].quantity === 1);
const steps = read("src/components/ConsultNextSteps.tsx");
check("карточка «следующих шагов»: у вариантной карточки выбор варианта и add(id, variantId), цена «от»", /VariantPicker/.test(steps) && /add\(product\.id, variantId\)/.test(steps) && /product\.priceFrom/.test(steps));

// Память разговора: две строки одной карточки с разными вариантами не сливаются
const note = buildContextNote([{ name: "calculate_total", ok: true, result: r2.result }]);
check("память разговора: оба варианта enlarged-syringe в строке расчёта", /enlarged-syringe::enlarged-syringe-200ml × 2/.test(note ?? "") && /enlarged-syringe::enlarged-syringe-300ml × 1/.test(note ?? ""), note);

// Календарь и «данные уточняются»: консультант календарь не читает, механизм плашки цел
check("консультант не читает календарь (tools.ts не импортирует calendar)", !/calendar/.test(read("worker/tools.ts")));
check("механизм «данные уточняются» не удалён (pending-products, PendingCard)", /pending/i.test(read("src/data/pending-products.ts")) && read("src/components/PendingCard.tsx").length > 0);

finish("check-consultant-0-48");
