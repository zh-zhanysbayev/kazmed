// Проверки 0.45 (слой «варианты в корзине»): первая партия данных (№ 180, шприц 200/300 мл), выбор варианта, строки корзины, расчёт
//   node scripts/check-data-0-45.mjs [корень проекта]
import { createHash } from "node:crypto";
import { check, finish, load, read, runOld } from "./check-lib.mjs";

const { products, getProduct } = await load("src/data/products.ts");
const { addLine, setLineQuantity, mergeLines, dropVariantRequired, normalizeLines, partitionUnconfirmed } = await load("src/data/lines.ts");
const { lineSum, catalogPrice, ORDER_RULES } = await load("src/data/order-rules.ts");
const { defaultVariantId, getFromPrice, hasPriceSpread, hasExplicitVariants } = await load("src/data/variants.ts");
const { ru } = await load("src/i18n/ru.ts");
const { kk } = await load("src/i18n/kk.ts");
const { en } = await load("src/i18n/en.ts");

// 1. Данные: варианты только у № 180
const animal = getProduct("syringe-animal");
const v = animal?.variants ?? [];
check("в каталоге 201 карточка", products.length === 201);
check("№ 180 (syringe-animal): два варианта", v.length === 2);
check("200 мл = 7 800 ₸", v.find((x) => x.variantId === "200ml")?.price === 7800);
check("300 мл = 9 400 ₸", v.find((x) => x.variantId === "300ml")?.price === 9400);
check("подписи вариантов ru/kk/en с «мл»/«ml»", v.every((x) => /мл$/.test(x.label.ru) && /мл$/.test(x.label.kk) && /ml$/.test(x.label.en)));
check("у остальных 200 карточек вариантов нет", products.filter((p) => p.id !== "syringe-animal").every((p) => p.variants === undefined));
check("у № 180 общее поле цены 7 800 ₸ (сортировка и «от»)", animal?.price === 7800 && getFromPrice(animal) === 7800 && hasPriceSpread(animal));
check("по умолчанию выбран самый дешёвый (200 мл)", defaultVariantId(animal) === "200ml");
check("у № 180 нет правила отпуска: единица, упаковка и минимум без изменений", ORDER_RULES["syringe-animal"] === undefined);
check("в описании № 180 нет второй цены на трёх языках", [animal.description.ru, animal.description.kk, animal.description.en].every((d) => !/9[\s\u00a0,]?400/.test(d) && !/7[\s\u00a0,]?800/.test(d)));
check("описание № 180 всё ещё называет оба объёма", /200/.test(animal.description.ru) && /300/.test(animal.description.ru));

// 2. Цены остальных 200 карточек как в 0.44.1 (голова b0be056); 63 старых по хэшу check-data-0-41
const others = products.filter((p) => p.id !== "syringe-animal").map((p) => `${p.id}:${p.price}`).sort().join(",");
check("набор id → цена у остальных 200 карточек совпал с головой b0be056", createHash("sha256").update(others).digest("hex") === "381c9273cc2cf62715ea5f0ae4a1b4f1738db256a67044e401b9f7b72ec4b24c");
runOld("check-data-0-41.mjs", 1315); // внутри хэш цен 63 старых карточек

// 3. Корзина и расчёт: 2 × 200 мл + 1 × 300 мл = 25 000 ₸ до скидок, две строки
let cart = addLine([], "syringe-animal", "200ml");
cart = setLineQuantity(cart, "syringe-animal", 2, "200ml");
cart = addLine(cart, "syringe-animal", "300ml");
check("200 мл и 300 мл одной карточки это две разные строки", cart.length === 2 && cart[0].variantId === "200ml" && cart[1].variantId === "300ml");
check("количества строк 2 и 1", cart[0].quantity === 2 && cart[1].quantity === 1);
const total = cart.reduce((s, l) => s + lineSum(l.productId, l.quantity, l.variantId), 0);
check("2 × 200 мл + 1 × 300 мл = 25 000 ₸", total === 25000, String(total));
check("7 800 + 9 400 = 17 200 ₸ (по одному)", lineSum("syringe-animal", 1, "200ml") + lineSum("syringe-animal", 1, "300ml") === 17200);
check("цена строки берётся из варианта", catalogPrice("syringe-animal", "300ml") === 9400 && catalogPrice("syringe-animal", "200ml") === 7800);
check("повторное добавление того же варианта суммируется в одну строку", addLine(cart, "syringe-animal", "300ml").length === 2 && addLine(cart, "syringe-animal", "300ml")[1].quantity === 2);
check("строка без варианта (default) у карточки с вариантами отбрасывается при загрузке", dropVariantRequired([{ productId: "syringe-animal", variantId: "default", quantity: 2 }]).length === 0);
const mixed = [{ productId: "syringe-animal", variantId: "default", quantity: 1 }, { productId: "syringe-animal", variantId: "300ml", quantity: 1 }, { productId: "syringe-5ml", variantId: "default", quantity: 50 }];
const kept = dropVariantRequired(mixed);
check("при отбросе остаются строка варианта и обычная карточка", kept.length === 2 && kept.some((l) => l.variantId === "300ml") && kept.some((l) => l.productId === "syringe-5ml"));
check("старая запись корзины без variantId у № 180 при разборе = default и отбрасывается", dropVariantRequired(normalizeLines([{ productId: "syringe-animal", quantity: 3 }], "cart").lines).length === 0);
check("строка исчезнувшего варианта не отбрасывается молча (её показывает корзина)", dropVariantRequired([{ productId: "syringe-animal", variantId: "400ml", quantity: 1 }]).length === 1 && partitionUnconfirmed([{ productId: "syringe-animal", variantId: "400ml", quantity: 1 }]).unconfirmed[0]?.reason === "variant_removed");
check("обычная карточка считается как раньше (шприц 5 мл: минимум коробки, цена без вариантов)", addLine([], "syringe-5ml")[0].quantity === 50 && !hasExplicitVariants(getProduct("syringe-5ml")) && lineSum("syringe-5ml", 5000) === 4500 * 50);
check("тот же вариант объединяется после слияния", mergeLines([{ productId: "syringe-animal", variantId: "200ml", quantity: 1 }, { productId: "syringe-animal", variantId: "200ml", quantity: 2 }])[0].quantity === 3);

// Серверный расчёт (worker/tools.ts, composeDraft): та же сумма, строки с вариантом и подписью в названии
const { composeDraft } = await load("worker/tools.ts");
const draft = composeDraft([{ product_id: "syringe-animal", variantId: "200ml", quantity: 2 }, { product_id: "syringe-animal", variantId: "300ml", quantity: 1 }], undefined, "ru");
check("worker: черновик 2 × 200 мл + 1 × 300 мл: итог 25 000 ₸, две строки", draft.priced.total === 25000 && draft.draft.items.length === 2 && draft.draft.items[0].price === 7800 && draft.draft.items[1].price === 9400, JSON.stringify(draft.draft.items).slice(0, 200));
check("worker: подпись варианта в названии строки", draft.priced.warnings.some((w) => w.includes("(200 мл)") && w.includes("(300 мл)")) || JSON.stringify(draft).includes("200 мл"));

// 4. Код: флаг удалён, карточка и страница подключают выбор варианта, корзина отбрасывает строки без варианта
const variantsSrc = read("src/data/variants.ts");
check("флаг VARIANTS_CART_READY и canAddToCart удалены", !/VARIANTS_CART_READY\s*=|export function canAddToCart/.test(variantsSrc));
check("карточка и страница используют VariantPicker и кладут выбранный вариант", /VariantPicker/.test(read("src/components/ProductCard.tsx")) && /VariantPicker/.test(read("src/pages/ProductPage.tsx")) && /add\(product\.id, variantId\)/.test(read("src/components/ProductCard.tsx")) && /add\(product\.id, variantId\)/.test(read("src/pages/ProductPage.tsx")));
check("выбор варианта: настоящие переключатели (клавиатура), крупные кнопки", /type="radio"/.test(read("src/components/VariantPicker.tsx")) && /min-h-12/.test(read("src/components/VariantPicker.tsx")));
check("loadCart отбрасывает строки без варианта", (read("src/lib/cart.tsx").match(/dropVariantRequired/g) ?? []).length >= 3);

// 5. Версия в подвале
check("версия в подвале 0.45 (ru/kk/en)", [ru, kk, en].every((d) => /0\.4[56]/.test(d["footer.version"])));
for (const key of ["product.variantChoose", "product.variantSelected"]) check(`ключ ${key} на трёх языках`, [ru, kk, en].every((d) => typeof d[key] === "string" && d[key].length > 0));

finish("check-data-0-45");
