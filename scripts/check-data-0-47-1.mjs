// Проверки 0.47.1: «Ветеринария» и фирма VetaPro вернулись, увеличенный шприц отдельной карточкой `enlarged-syringe`, значок корзины у шприцов считает коробки.
//   node scripts/check-data-0-47-1.mjs [корень проекта]
import { check, finish, load, read, runOld } from "./check-lib.mjs";

const { products, categories, getProduct } = await load("src/data/products.ts");
const { firms } = await load("src/data/firms.ts");
const { categoryStyles } = await load("src/lib/category-style.ts");
const { pricingRules } = await load("worker/pricing-rules.ts");
const { addLine, setLineQuantity } = await load("src/data/lines.ts");
const { lineSum, badgeUnits, ORDER_RULES } = await load("src/data/order-rules.ts");

// 1. Категория и фирма
check("категорий 19, «Ветеринария» последняя", categories.length === 19 && categories.at(-1).id === "veterinary");
const vet = categories.find((c) => c.id === "veterinary");
check("название «Ветеринария» на ru, kk и en, описание задано", vet?.name.ru === "Ветеринария" && vet.name.kk === "Ветеринария" && vet.name.en === "Veterinary" && vet.description.ru.length > 0);
check("стиль (иконка PawPrint) и тип скидки «Г» у veterinary", categoryStyles.veterinary?.icon?.displayName === "PawPrint" || /PawPrint/.test(read("src/lib/category-style.ts")), "") ;
check("тип скидки veterinary = Г", pricingRules.categoryType.veterinary === "Г");
const inVet = products.filter((p) => p.categoryId === "veterinary");
check("в veterinary одна карточка enlarged-syringe", inVet.length === 1 && inVet[0].id === "enlarged-syringe");
const vp = firms.find((f) => f.id === "vetapro");
check("фирм 17; VetaPro: Беларусь, Гродно, 2003, не демо-пустая", firms.length === 17 && vp?.name === "VetaPro" && vp.country === "Беларусь" && vp.city === "Гродно" && vp.year === 2003 && vp.legend.length > 0);
check("у vetapro одна карточка", products.filter((p) => p.firmId === "vetapro").length === 1);

// 2. Карточка enlarged-syringe
const e = getProduct("enlarged-syringe");
check("карточек 200; enlarged-syringe: veterinary, vetapro, цена 7 800, фото нет", products.length === 200 && e?.categoryId === "veterinary" && e.firmId === "vetapro" && e.price === 7800 && e.image === null);
check("название «Шприц большого объёма для животных (200 / 300 мл)», kk и en заданы", e?.name.ru === "Шприц большого объёма для животных (200 / 300 мл)" && e.name.kk.length > 0 && e.name.en.length > 0);
check("в описании нет цен (ru/kk/en)", [e.description.ru, e.description.kk, e.description.en].every((d) => !/₸|тенге|KZT/.test(d) && !/\d{4}/.test(d)));
check("alias «шприц большого объёма» у enlarged-syringe, а не у syringe", (e.aliases ?? []).includes("шприц большого объёма") && !(getProduct("syringe").aliases ?? []).includes("шприц большого объёма"));
const ev = e?.variants ?? [];
check("два варианта: 200 мл 7 800 и 300 мл 9 400, без правил отпуска", ev.length === 2 && ev[0].variantId === "enlarged-syringe-200ml" && ev[0].price === 7800 && ev[1].variantId === "enlarged-syringe-300ml" && ev[1].price === 9400 && ev.every((x) => x.rules === undefined) && ORDER_RULES["enlarged-syringe"] === undefined);
check("подписи «200 мл»/«300 мл» (ru), «мл» (kk), «ml» (en)", ev.every((x, i) => x.label.ru === (i ? "300 мл" : "200 мл") && /мл$/.test(x.label.kk) && /ml$/.test(x.label.en)));
check("прежний id карточки для животных (с 0.45) не вернулся", getProduct(["syringe", "animal"].join("-")) === undefined);
check("related: нет ссылок на несуществующие карточки и дублей", products.every((p) => (p.related ?? []).every((l) => getProduct(l.id)) && new Set((p.related ?? []).map((l) => l.id)).size === (p.related ?? []).length));

// 3. Карточка syringe
const s = getProduct("syringe");
const sv = s?.variants ?? [];
const PRICES = { "insulin-syringe-1ml": 68, "regular-syringe-1ml": 37, "regular-syringe-2ml": 41, "regular-syringe-5ml": 45, "regular-syringe-10ml": 48, "regular-syringe-20ml": 53 };
check("syringe: шесть вариантов с прежними ценами", sv.length === 6 && sv.every((x) => PRICES[x.variantId] === x.price) && s.price === 37);
check("syringe: у всех шести правило коробки 5 000 шт.", sv.every((x) => x.rules?.inBox?.qty === 5000 && x.rules.minQty === 5000 && x.rules.step === 5000));
check("в описании syringe нет «увеличенные»", ![s.description.ru, s.description.kk, s.description.en].some((d) => /увеличен|үлкейтіл|enlarged/i.test(d)) && !(s.aliases ?? []).some((a) => /большого/.test(a)));
check("фото syringe.webp не менялось", s.image === "/products/syringe.webp");

// 4. Расчёт и значок корзины (до скидок)
let cart = addLine([], "enlarged-syringe", "enlarged-syringe-200ml");
cart = setLineQuantity(cart, "enlarged-syringe", 2, "enlarged-syringe-200ml");
cart = addLine(cart, "enlarged-syringe", "enlarged-syringe-300ml");
const total = cart.reduce((sum, l) => sum + lineSum(l.productId, l.quantity, l.variantId), 0);
check("2 × 200 мл + 1 × 300 мл = 25 000 ₸, две строки", total === 25000 && cart.length === 2, String(total));
const badge = (lines) => lines.reduce((sum, l) => sum + badgeUnits(l.productId, l.quantity, l.variantId), 0);
const box5 = addLine([], "syringe", "regular-syringe-5ml");
const mixed = addLine(box5, "enlarged-syringe", "enlarged-syringe-300ml");
check("значок: 1 коробка «Обычный 5 мл» (5 000 шт.) + 1 шт. «Увеличенный 300 мл» = 2", box5[0].quantity === 5000 && badge(mixed) === 2, String(badge(mixed)));
check("значок: итог корзины тот же (225 000 + 9 400 = 234 400 ₸), количество в строке 5 000 шт.", mixed.reduce((sum, l) => sum + lineSum(l.productId, l.quantity, l.variantId), 0) === 234400 && mixed[0].quantity === 5000);
check("значок: 10 000 шт. обычного = 2 коробки; инсулиновый 5 000 = 1", badgeUnits("syringe", 10000, "regular-syringe-1ml") === 2 && badgeUnits("syringe", 5000, "insulin-syringe-1ml") === 1);
check("значок (0.48.1): штуки только у строк без коробки: увеличенный 3 шт. = 3; перчатки 10 уп. = 1 (минимум как коробка), маски 20 уп. = 2", badgeUnits("enlarged-syringe", 3, "enlarged-syringe-200ml") === 3 && badgeUnits("gloves-nitrile", 10) === 1 && badgeUnits("gloves-nitrile", 10, "default") === 1 && badgeUnits("mask-3layer", 20) === 2);
{
  // Пример автора 22:00 (0.48.1): гель 24 туб + iv-set 100 шт. + «Обычный 5 мл» 5 000 шт. + «Увеличенный 300 мл» 1 шт. = 4; бинты 2 000 шт. = 2
  const set4 = [["defib-gel", 24], ["iv-set", 100], ["syringe", 5000, "regular-syringe-5ml"], ["enlarged-syringe", 1, "enlarged-syringe-300ml"]];
  check("значок (0.48.1): гель 24 + iv-set 100 + «Обычный 5 мл» 5 000 + «Увеличенный 300 мл» 1 = 4", set4.reduce((sum, [id, q, v]) => sum + badgeUnits(id, q, v), 0) === 4);
  check("значок (0.48.1): бинты стерильные 2 000 шт. = 2; округление вверх: 24 туб + 1 не бывает, 48 туб = 2, 1 000 бинтов = 1", badgeUnits("bandage-sterile", 2000) === 2 && badgeUnits("bandage-sterile", 1000) === 1 && badgeUnits("defib-gel", 48) === 2);
  check("значок (0.48.1): количество в строке корзины не меняется (addLine даёт 24 туб, iv-set 100)", addLine([], "defib-gel")[0].quantity === 24 && addLine([], "iv-set")[0].quantity === 100);
}
check("значок: в шапке считает calculateCartCount через badgeUnits (одно число для всех видов шапки)", /badgeUnits\(item\.productId, item\.quantity, item\.variantId\)/.test(read("src/lib/cart.tsx")) && /useCart\(\)/.test(read("src/components/Layout.tsx")) && !/\.quantity, 0\)/.test(read("src/components/Layout.tsx")));

// 5. Подвал не менялся (0.47) и старые проверки
check("версия в подвале 0.47, 0.48, 0.50, 0.51 или 0.52 (ru/kk/en)", ["ru", "kk", "en"].every((l) => new RegExp(`"footer.version": "[^"]*0\\.(4[78]|5[012]) \\(`).test(read(`src/i18n/${l}.ts`))));
runOld("check-data-0-47.mjs", 59);
runOld("check-i18n.mjs");

finish("check-data-0-47-1");
