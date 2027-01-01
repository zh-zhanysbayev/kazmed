// Проверки 0.40: фирмы, привязка товаров, легенда, пометка «данные демонстрационные», монограмма.
//   node scripts/check-data-0-40.mjs [корень проекта]
import { ROOT, check, finish, load, read, runOld } from "./check-lib.mjs";

const { firms, getFirm, firmMonogram } = await load("src/data/firms.ts");
const { products } = await load("src/data/products.ts");
const company = await load("src/data/company.ts");
const { ru } = await load("src/i18n/ru.ts");
const { kk } = await load("src/i18n/kk.ts");
const { en } = await load("src/i18n/en.ts");

const FIRM_IDS = ["tesla-space", "biopulse", "med-protect", "energoluch", "orthostable", "lu-xen-sterile", "hemolab", "radiaxis", "aquamed", "dentora", "neocare", "vetapro", "rescuex", "surgsoft-ti-tools", "sametova-pozornost", "instant-view", "illumatron"];
const FIRM_NAMES = ["Tesla Space", "Biopulse", "Med_protect", "Энерголуч", "Orthostable", "Lu Xen Sterile", "Hemolab", "Radiaxis", "Aquamed", "Dentora", "NeoCare", "VetaPro", "Rescuex", "SurgSoft TI.tools", "Sametová pozornost", "Instant View", "Illumatron"];

// ---------- фирмы ----------
check("17 фирм (с 0.47.1 снова; в 0.47 было 16: «VetaPro» возвращена вместе с карточкой для животных)", firms.length === 17, String(firms.length));
check("id фирм уникальны", new Set(firms.map((f) => f.id)).size === firms.length);
check("id фирм как в задании, по порядку", JSON.stringify(firms.map((f) => f.id)) === JSON.stringify(FIRM_IDS));
check("названия фирм как в задании (Tesla Space, не Telsa)", JSON.stringify(firms.map((f) => f.name)) === JSON.stringify(FIRM_NAMES));
for (const f of firms) {
  check(`${f.id}: страна`, typeof f.country === "string" && f.country.trim() !== "");
  check(`${f.id}: город`, typeof f.city === "string" && f.city.trim() !== "");
  check(`${f.id}: год целый от 1900 до 2026`, Number.isInteger(f.year) && f.year >= 1900 && f.year <= 2026, String(f.year));
  check(`${f.id}: легенда не пуста`, typeof f.legend === "string" && f.legend.trim().length > 40);
  check(`${f.id}: logo null`, f.logo === null);
  check(`${f.id}: demo true`, f.demo === true);
  check(`${f.id}: монограмма из двух символов`, firmMonogram(f).length === 2, firmMonogram(f));
}
check("getFirm по id и undefined", getFirm("biopulse")?.name === "Biopulse" && getFirm("nope") === undefined && getFirm(undefined) === undefined);

// ---------- привязка ----------
const fids = new Set(firms.map((f) => f.id));
const bound = products.filter((p) => p.firmId !== undefined);
check("все firmId существуют", bound.every((p) => fids.has(p.firmId)), bound.filter((p) => !fids.has(p.firmId)).map((p) => p.id).join(","));
check("нет товара с несуществующей фирмой", products.every((p) => p.firmId === undefined || getFirm(p.firmId) !== undefined));
check("у товара нет отдельного поля country", products.every((p) => !("country" in p)));
check("есть привязанные товары", bound.length > 0);
const KEY = { "ct-scanner-64": "tesla-space", "mri-scanner-15t": "tesla-space", "tonometer-auto": "biopulse", "pulse-oximeter": "biopulse", "ecg-portable": "biopulse", "gloves-nitrile": "med-protect", "xray-digital": "energoluch", "lamp-surgical": "energoluch", walker: "orthostable", "syringe": "lu-xen-sterile", "hematology-analyzer": "hemolab", "peroxide-3": "aquamed", "tourniquet-tactical": "rescuex" };
for (const [id, firm] of Object.entries(KEY)) check(`привязка ${id} → ${firm}`, products.find((p) => p.id === id)?.firmId === firm);

// ---------- пометка «демо», НОО, нет ООН ----------
const firmUi = read("src/components/FirmInfo.tsx");
const about = read("src/pages/About.tsx");
const layout = read("src/components/Layout.tsx");
check("карточка и страница товара подключают FirmInfo", read("src/components/ProductCard.tsx").includes("<FirmInfo") && read("src/pages/ProductPage.tsx").includes("<FirmInfo"));
check("FirmInfo не показывает пометку демо у фирмы (0.50: значков демо у записей нет, плашка одна)", !firmUi.includes('t("firm.demo")') && !firmUi.includes("data-firm-demo"));
for (const [lang, d] of [["ru", ru], ["kk", kk], ["en", en]]) {
  check(`${lang}: firm.demo есть`, typeof d["firm.demo"] === "string" && d["firm.demo"].length > 3);
  check(`${lang}: about.companyDemo есть`, typeof d["about.companyDemo"] === "string" && d["about.companyDemo"].length > 3);
}
check("ru: firm.demo = «данные демонстрационные»", ru["firm.demo"] === "данные демонстрационные");
check("«О компании» показывает пометку демо и примечание про НОО", about.includes('t("about.companyDemo")') && about.includes('t("about.nooNote")') && about.includes('t("about.firmsNote")'));
check("ru: примечание про НОО: «вымышленная организация»", /вымышленная организация, данные демонстрационные/.test(ru["about.nooNote"]));
check("ru: примечание про фирмы: «вымышлены, данные демонстрационные»", /вымышлены, данные демонстрационные/.test(ru["about.firmsNote"]));
check("легенда KazMed: слоган дословно", company.COMPANY_SLOGAN === "KazMed — Качество в каждой поставке. Сервис на каждом этапе.");
const legendText = company.COMPANY_LEGEND.join(" ");
check("легенда KazMed называет НОО и Tesla Space (не Telsa)", legendText.includes("НОО (Национального организационного объединения)") && legendText.includes("Tesla Space") && !legendText.includes("Telsa"));
check("подвал показывает слоган", layout.includes("COMPANY_SLOGAN"));
check("ссылка на «О нас» в подвале", /to="\/about"/.test(layout));

const dataText = [read("src/data/firms.ts"), read("src/data/company.ts"), JSON.stringify(firms), legendText].join("\n");
const uiText = Object.entries(ru).filter(([k]) => /^(firm|about\.(company|noo|firm))/.test(k)).map(([, v]) => v).join("\n");
const REAL = /(?<![\p{L}])(ООН|ВОЗ|ЮНЕСКО|ЮНИСЕФ|UNICEF|UNESCO|WHO|United Nations|Организация Объединённых Наций)(?![\p{L}])/u;
check("в данных нет «ООН» и названий реальных организаций", !REAL.test(dataText), dataText.match(REAL)?.[0] ?? "");
check("в тексте интерфейса нет «ООН» и реальных организаций", !REAL.test(uiText), uiText.match(REAL)?.[0] ?? "");
check("в данных нет номеров лицензий не в формате ДЕМО-", !/лиценз/i.test(dataText.replace(/ДЕМО-[A-Za-zА-Яа-я0-9-]+/g, "")));

// ---------- монограмма и отображение ----------
check("FirmInfo без встроенных цветов (#hex, rgb, hsl, style)", !/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(|oklch\(|style=/.test(firmUi));
check("монограмма: цвета только из переменных темы", /bg-muted/.test(firmUi) && /text-foreground/.test(firmUi) && !/\b(?:bg|text|border)-(?:red|blue|green|yellow|orange|violet|purple|pink|slate|gray|zinc|neutral|stone|cat-[a-z]+)\b/.test(firmUi));
check("легенда выводится как текст (нет dangerouslySetInnerHTML)", !/dangerouslySetInnerHTML|innerHTML/.test(firmUi + about));
check("легенда раскрывается по кнопке с aria-expanded", firmUi.includes("aria-expanded") && firmUi.includes('type="button"'));
check("на kk и en легенда с пометкой «только на русском»", firmUi.includes("firm.legendRu") && kk["firm.legendRu"] && en["firm.legendRu"] && !/\p{Script=Cyrillic}/u.test(en["firm.legendRu"]));
check("версия в подвале 0.4x (ru, kk, en)", /0\.(4\d|50)/.test(ru["footer.version"]) && /0\.(4\d|50)/.test(kk["footer.version"]) && /0\.(4\d|50)/.test(en["footer.version"]));

// ---------- старые проверки не ослаблены ----------
runOld("check-i18n.mjs");
runOld("check-photo-intake.mjs", 651);

finish("check-data-0-40");
