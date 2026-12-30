// Просмотр алиасов (0.48, решение автора 30.12 18:24): все алиасы всех карточек, прежние бренды, догадки, двусмысленность.
//   node scripts/check-aliases.mjs [корень проекта]
// Код выхода 1 только при алиасе с прежним брендом (явная ошибка); догадки и двусмысленность только печатаются: решает автор.
import { check, finish, load } from "./check-lib.mjs";

const { products } = await load("src/data/products.ts");
const { runTool } = await load("worker/tools.ts");

const OLD_BRANDS = /grizzly|гризли|salewa|салева|aceso|ацесо|calok|калок|tigzresq|ololo|ололо|aquapeps|акваперс|\bifak\b|\bcms\b|surv12|рескюекс|рескюэкс|рескьюекс|рескьюэкс/i;
const norm = (t) => t.toLowerCase().replaceAll("ё", "е");

const all = []; // { id, alias }
for (const p of products) for (const alias of p.aliases ?? []) all.push({ id: p.id, alias });
console.log(`алиасов: ${all.length} у ${new Set(all.map((a) => a.id)).size} карточек из ${products.length}`);

// (а) прежние бренды (IFAK и «рескюекс» как слова алиаса; в названиях карточек IFAK допустим как обозначение типа аптечки)
const oldBrand = all.filter(({ alias }) => OLD_BRANDS.test(alias));
check("(а) нет алиасов с прежними брендами", oldBrand.length === 0, oldBrand.map((a) => `${a.id}: ${a.alias}`).join("; "));

// (б) догадки: алиас целиком или его слова не встречаются в названии и описании карточки (ru/kk/en)
const guesses = all.filter(({ id, alias }) => {
  const p = products.find((x) => x.id === id);
  const text = norm([...Object.values(p.name), ...Object.values(p.description)].join(" "));
  return !norm(alias).split(/\s+/).every((w) => text.includes(w.length > 5 ? w.slice(0, -1) : w));
});
console.log(`(б) алиасы, которых нет в названии или описании (проверит автор): ${guesses.length}${guesses.length ? " → " + guesses.map((a) => `${a.id}: «${a.alias}»`).join("; ") : ""}`);

// (в) двусмысленность: слово алиаса (и алиас целиком) находит больше одной карточки
const found = async (q) => (await runTool("find_products", { query: q }, "ru")).result?.products?.map((p) => p.id) ?? [];
const ambiguous = new Set();
for (const { id, alias } of all) {
  for (const q of new Set([alias, ...alias.split(/\s+/).filter((w) => w.length >= 4)])) {
    const ids = await found(q);
    if (ids.length > 1) ambiguous.add(`«${q}» → ${ids.join(", ")}`);
  }
}
console.log(`(в) слова, находящие больше одной карточки: ${ambiguous.size}${ambiguous.size ? "\n  " + [...ambiguous].join("\n  ") : ""}`);
finish("check-aliases");
