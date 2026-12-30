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

// 1. Данные (с 0.47: механизм вариантов проверяется на карточке `syringe`; в 0.45 это был № 180, шприц для животных)
const animal = getProduct("syringe");
const v = animal?.variants ?? [];
check("в каталоге 199 карточек (с 0.47; в 0.45 было 201)", products.length === 199);
check("syringe: восемь вариантов", v.length === 8);
check("увеличенный 200 мл = 7 800 ₸", v.find((x) => x.variantId === "enlarged-syringe-200ml")?.price === 7800);
check("увеличенный 300 мл = 9 400 ₸", v.find((x) => x.variantId === "enlarged-syringe-300ml")?.price === 9400);
check("подписи вариантов ru/kk/en с «мл»/«ml»", v.every((x) => /мл$/.test(x.label.ru) && /мл$/.test(x.label.kk) && /ml$/.test(x.label.en)));
check("у остальных 198 карточек вариантов нет", products.filter((p) => p.id !== "syringe").every((p) => p.variants === undefined));
check("у syringe общее поле цены 37 ₸ (сортировка и «от»)", animal?.price === 37 && getFromPrice(animal) === 37 && hasPriceSpread(animal));
check("по умолчанию выбран самый дешёвый (обычный 1 мл)", defaultVariantId(animal) === "regular-syringe-1ml");
check("у карточки syringe нет общего правила отпуска (правила у вариантов)", ORDER_RULES["syringe"] === undefined);
check("у увеличенных вариантов правил нет (штучно)", v.filter((x) => x.variantId.startsWith("enlarged-")).every((x) => x.rules === undefined));
check("в описании syringe нет цен на трёх языках", [animal.description.ru, animal.description.kk, animal.description.en].every((d) => !/\d[\s\u00a0,]?\d{2,3}\s?(₸|тенге|KZT)/.test(d)));

// 2. Цены остальных 198 карточек как в голове 3eb6d08 (набор id → цена без шприцов; общий хэш 0-46 и 0-47)
const others = products.filter((p) => p.id !== "syringe").map((p) => `${p.id}:${p.price}`).sort().join(",");
check("набор id → цена у остальных 198 карточек совпал с головой 3eb6d08", createHash("sha256").update(others).digest("hex") === "623ccdcff0c9830c55e431a5751235ab80f6a27dbde1b74d67b14c975ceb0acb");
runOld("check-data-0-41.mjs", 1309); // внутри хэш цен 62 исходных карточек (с 0.47)

// 3. Корзина и расчёт: 2 × 200 мл + 1 × 300 мл = 25 000 ₸ до скидок, две строки
let cart = addLine([], "syringe", "enlarged-syringe-200ml");
cart = setLineQuantity(cart, "syringe", 2, "enlarged-syringe-200ml");
cart = addLine(cart, "syringe", "enlarged-syringe-300ml");
check("увеличенные 200 и 300 мл одной карточки это две разные строки", cart.length === 2 && cart[0].variantId === "enlarged-syringe-200ml" && cart[1].variantId === "enlarged-syringe-300ml");
check("количества строк 2 и 1", cart[0].quantity === 2 && cart[1].quantity === 1);
const total = cart.reduce((s, l) => s + lineSum(l.productId, l.quantity, l.variantId), 0);
check("2 × 200 мл + 1 × 300 мл = 25 000 ₸", total === 25000, String(total));
check("7 800 + 9 400 = 17 200 ₸ (по одному)", lineSum("syringe", 1, "enlarged-syringe-200ml") + lineSum("syringe", 1, "enlarged-syringe-300ml") === 17200);
check("цена строки берётся из варианта", catalogPrice("syringe", "enlarged-syringe-300ml") === 9400 && catalogPrice("syringe", "enlarged-syringe-200ml") === 7800);
check("повторное добавление того же варианта суммируется в одну строку", addLine(cart, "syringe", "enlarged-syringe-300ml").length === 2 && addLine(cart, "syringe", "enlarged-syringe-300ml")[1].quantity === 2);
check("строка без варианта (default) у карточки с вариантами отбрасывается при загрузке", dropVariantRequired([{ productId: "syringe", variantId: "default", quantity: 2 }]).length === 0);
const mixed = [{ productId: "syringe", variantId: "default", quantity: 1 }, { productId: "syringe", variantId: "enlarged-syringe-300ml", quantity: 1 }, { productId: "defib-gel", variantId: "default", quantity: 24 }];
const kept = dropVariantRequired(mixed);
check("при отбросе остаются строка варианта и обычная карточка", kept.length === 2 && kept.some((l) => l.variantId === "enlarged-syringe-300ml") && kept.some((l) => l.productId === "defib-gel"));
check("старая запись корзины без variantId у № 180 при разборе = default и отбрасывается", dropVariantRequired(normalizeLines([{ productId: "syringe", quantity: 3 }], "cart").lines).length === 0);
check("строка исчезнувшего варианта не отбрасывается молча (её показывает корзина)", dropVariantRequired([{ productId: "syringe", variantId: "enlarged-syringe-400ml", quantity: 1 }]).length === 1 && partitionUnconfirmed([{ productId: "syringe", variantId: "enlarged-syringe-400ml", quantity: 1 }]).unconfirmed[0]?.reason === "variant_removed");
check("обычная карточка без вариантов считается как раньше (кардио-карточка, не шприцы)", addLine([], "defib-gel")[0].quantity === 24 && !hasExplicitVariants(getProduct("defib-gel")) && lineSum("defib-gel", 24) === 650 * 24);
check("тот же вариант объединяется после слияния", mergeLines([{ productId: "syringe", variantId: "enlarged-syringe-200ml", quantity: 1 }, { productId: "syringe", variantId: "enlarged-syringe-200ml", quantity: 2 }])[0].quantity === 3);

// Серверный расчёт (worker/tools.ts, composeDraft): та же сумма, строки с вариантом и подписью в названии
const { composeDraft } = await load("worker/tools.ts");
const draft = composeDraft([{ product_id: "syringe", variantId: "enlarged-syringe-200ml", quantity: 2 }, { product_id: "syringe", variantId: "enlarged-syringe-300ml", quantity: 1 }], undefined, "ru");
check("worker: черновик 2 × 200 мл + 1 × 300 мл: итог 25 000 ₸, две строки", draft.priced.total === 25000 && draft.draft.items.length === 2 && draft.draft.items[0].price === 7800 && draft.draft.items[1].price === 9400, JSON.stringify(draft.draft.items).slice(0, 200));
check("worker: подпись варианта в названии строки", draft.priced.warnings.some((w) => w.includes("(Увеличенный 200 мл)") && w.includes("(Увеличенный 300 мл)")) || JSON.stringify(draft).includes("Увеличенный 200 мл"));

// 4. Код: флаг удалён, карточка и страница подключают выбор варианта, корзина отбрасывает строки без варианта
const variantsSrc = read("src/data/variants.ts");
check("флаг VARIANTS_CART_READY и canAddToCart удалены", !/VARIANTS_CART_READY\s*=|export function canAddToCart/.test(variantsSrc));
check("карточка и страница используют VariantPicker и кладут выбранный вариант", /VariantPicker/.test(read("src/components/ProductCard.tsx")) && /VariantPicker/.test(read("src/pages/ProductPage.tsx")) && /add\(product\.id, variantId\)/.test(read("src/components/ProductCard.tsx")) && /add\(product\.id, variantId\)/.test(read("src/pages/ProductPage.tsx")));
check("выбор варианта: настоящие переключатели (клавиатура), крупные кнопки", /type="radio"/.test(read("src/components/VariantPicker.tsx")) && /min-h-12/.test(read("src/components/VariantPicker.tsx")));
check("loadCart отбрасывает строки без варианта", (read("src/lib/cart.tsx").match(/dropVariantRequired/g) ?? []).length >= 3);

// 5. Версия в подвале
check("версия в подвале 0.45 (ru/kk/en)", [ru, kk, en].every((d) => /0\.4[567]/.test(d["footer.version"])));
for (const key of ["product.variantChoose", "product.variantSelected"]) check(`ключ ${key} на трёх языках`, [ru, kk, en].every((d) => typeof d[key] === "string" && d[key].length > 0));

finish("check-data-0-45");
