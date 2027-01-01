// Проверки 0.42: календарь событий (worker/calendar.ts), блок «Ближайшие события», цены и корзина не тронуты.
//   node scripts/check-data-0-42.mjs [корень проекта]
import { check, finish, load, read, runOld } from "./check-lib.mjs";
import { createHash } from "node:crypto";

const cal = await load("worker/calendar.ts");
const { products } = await load("src/data/products.ts");
const { lineSum, minimumQuantity, unitPrice } = await load("src/data/order-rules.ts");
const pr = await load("worker/pricing-rules.ts");
const { ru } = await load("src/i18n/ru.ts");
const { kk } = await load("src/i18n/kk.ts");
const { en } = await load("src/i18n/en.ts");

const iso = (d) => (d ? cal.toIso(d) : null);
const ev = (id) => cal.EVENTS.find((e) => e.id === id);
const ids = (list) => list.map((o) => `${iso(o.date)} ${o.event.id}`);

// ---------- правила дат ----------
const doc = ev("medical-worker-day-kz");
const sight = ev("world-sight-day");
check("«третье воскресенье июня»: 21.06.2026", iso(cal.eventStart(doc, 2026)) === "2026-06-21");
check("«третье воскресенье июня»: 20.06.2027", iso(cal.eventStart(doc, 2027)) === "2027-06-20");
check("«второй четверг октября»: 8.10.2026", iso(cal.eventStart(sight, 2026)) === "2026-10-08");
check("«второй четверг октября»: 14.10.2027", iso(cal.eventStart(sight, 2027)) === "2027-10-14");
check("третье воскресенье июня 2026 не «последнее» (последнее 28.06)", cal.nthWeekdayOfMonth(2026, 6, 3, 0) === 21 && cal.nthWeekdayOfMonth(2026, 6, 4, 0) === 28);
check("5-го воскресенья в июне 2026 нет (null)", cal.nthWeekdayOfMonth(2026, 6, 5, 0) === null);
for (let y = 2024; y <= 2032; y++) {
  for (const e of [doc, sight]) {
    const d = cal.eventStart(e, y);
    const wd = new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay();
    check(`${e.id} ${y}: день недели ${e.weekday}, число ${7 * (e.nth - 1) + 1}–${7 * e.nth}`, wd === e.weekday && d.day >= 7 * (e.nth - 1) + 1 && d.day <= 7 * e.nth, iso(d));
  }
}
check("февраль: високосный и обычный год", cal.daysInMonth(2028, 2) === 29 && cal.daysInMonth(2027, 2) === 28 && cal.daysInMonth(2026, 12) === 31);
check("dayNumber/fromDayNumber обратимы через границу года", iso(cal.fromDayNumber(cal.dayNumber({ year: 2026, month: 12, day: 31 }) + 1)) === "2027-01-01");

// ---------- границы года ----------
check("eventsOn(1 января 2026) = Новый год", ids(cal.eventsOn({ year: 2026, month: 1, day: 1 })).join() === "2026-01-01 new-year");
check("eventsOn(16 декабря 2026) = День Независимости", ids(cal.eventsOn({ year: 2026, month: 12, day: 16 })).join() === "2026-12-16 independence-day-kz");
check("eventsOn(30 декабря 2026) пусто", cal.eventsOn({ year: 2026, month: 12, day: 30 }).length === 0);
check("nextEvents(30.12.2026, 3) переходит через Новый год", ids(cal.nextEvents({ year: 2026, month: 12, day: 30 }, 3)).join() === "2027-01-01 new-year,2027-02-04 world-cancer-day,2027-03-08 womens-day", ids(cal.nextEvents({ year: 2026, month: 12, day: 30 }, 3)).join());
check("nextEvents(31.12.2026, 1) = Новый год 2027", ids(cal.nextEvents({ year: 2026, month: 12, day: 31 }, 1)).join() === "2027-01-01 new-year");
check("nextEvents(1.1.2027, 1): событие, идущее сегодня, включено", ids(cal.nextEvents({ year: 2027, month: 1, day: 1 }, 1)).join() === "2027-01-01 new-year");
check("nextEvents(2.1.2027, 1) = 4 февраля", ids(cal.nextEvents({ year: 2027, month: 1, day: 2 }, 1)).join() === "2027-02-04 world-cancer-day");
check("nextEvents(17.12.2026, 1) = Новый год", ids(cal.nextEvents({ year: 2026, month: 12, day: 17 }, 1)).join() === "2027-01-01 new-year");
check("nextEvents(15.12.2026, 1) = 16 декабря", ids(cal.nextEvents({ year: 2026, month: 12, day: 15 }, 1)).join() === "2026-12-16 independence-day-kz");
check("Навруз 21–23 марта: eventsOn(22.3) и nextEvents(22.3) его содержат", cal.eventsOn({ year: 2026, month: 3, day: 22 }).some((o) => o.event.id === "nauryz") && cal.nextEvents({ year: 2026, month: 3, day: 22 }, 1)[0].event.id === "nauryz");
check("Навруз: 24.3 уже не идёт, ближайшее 7 апреля", ids(cal.nextEvents({ year: 2026, month: 3, day: 24 }, 1)).join() === "2026-04-07 world-health-day" && !cal.eventsOn({ year: 2026, month: 3, day: 24 }).some((o) => o.event.id === "nauryz"));
check("Навруз: endDate 23.03", iso(cal.nextEvents({ year: 2026, month: 3, day: 20 }, 2).find((o) => o.event.id === "nauryz").endDate) === "2026-03-23");
check("nextEvents: 0 событий и больше, чем есть; без повторов", cal.nextEvents({ year: 2026, month: 5, day: 1 }, 0).length === 0 && cal.nextEvents({ year: 2026, month: 5, day: 1 }, 100).length === cal.EVENTS.length && new Set(cal.nextEvents({ year: 2026, month: 5, day: 1 }, 100).map((o) => o.event.id)).size === cal.EVENTS.length);
let sorted = true;
for (let m = 1; m <= 12; m++) {
  const list = cal.nextEvents({ year: 2026, month: m, day: 15 }, 22);
  for (let i = 1; i < list.length; i++) if (cal.dayNumber(list[i].date) < cal.dayNumber(list[i - 1].date)) sorted = false;
}
check("nextEvents отсортированы по дате", sorted);

// ---------- часовой пояс Алматы ----------
const al = (s) => iso(cal.almatyDate(new Date(s)));
check("Алматы: 18:59:59 UTC 30.12 ещё 30.12", al("2026-12-30T18:59:59Z") === "2026-12-30");
check("Алматы: 19:00:00 UTC 30.12 уже 31.12", al("2026-12-30T19:00:00Z") === "2026-12-31");
check("Алматы: 19:00 UTC 31.12.2026 уже 1.01.2027", al("2026-12-31T19:00:00Z") === "2027-01-01");
check("Алматы: 00:00 UTC 14.06 = 14.06 (05:00)", al("2026-06-14T00:00:00Z") === "2026-06-14");
check("Алматы: 18:59:59 UTC 13.06 ещё 13.06; 19:00 UTC уже 14.06", al("2026-06-13T18:59:59Z") === "2026-06-13" && al("2026-06-13T19:00:00Z") === "2026-06-14");
check("часовой пояс: Asia/Almaty", cal.CALENDAR_TIME_ZONE === "Asia/Almaty");

// ---------- состав данных ----------
const EXPECT_EVENTS = {
  "new-year": [1, 1], "world-cancer-day": [2, 4], "womens-day": [3, 8], "world-oral-health-day": [3, 20], nauryz: [3, 21], "world-health-day": [4, 7],
  "defender-day-kz": [5, 7], "victory-day-kz": [5, 9], "nurses-day": [5, 12], "blood-donor-day": [6, 14], "capital-day-kz": [7, 6], "constitution-day-kz": [8, 30],
  "patient-safety-day": [9, 17], "pharmacist-day": [9, 25], "anesthesia-day": [10, 16], "rescuer-day-kz": [10, 19], "radiology-day": [11, 8],
  "world-diabetes-day": [11, 14], "world-children-day": [11, 20], "independence-day-kz": [12, 16],
};
check("22 события: 20 по датам и 2 по правилам", cal.EVENTS.length === 22 && Object.keys(EXPECT_EVENTS).length === 20);
check("id событий уникальны", new Set(cal.EVENTS.map((e) => e.id)).size === cal.EVENTS.length);
for (const [id, [m, d]] of Object.entries(EXPECT_EVENTS)) check(`${id}: ${d}.${m}`, ev(id)?.ruleKind === "fixed" && ev(id).month === m && ev(id).day === d);
check("правила: День медработника РК и День зрения", doc.ruleKind === "nthWeekday" && doc.month === 6 && doc.nth === 3 && doc.weekday === 0 && sight.ruleKind === "nthWeekday" && sight.month === 10 && sight.nth === 2 && sight.weekday === 4);
check("День зрения не стоит фиксированной датой 12 октября", !cal.EVENTS.some((e) => e.ruleKind === "fixed" && e.month === 10 && e.day === 12));
const EXCLUDED = [[1, 10], [1, 25], [2, 9], [4, 28], [5, 19], [7, 8], [8, 20]];
for (const [m, d] of EXCLUDED) check(`события «?» и «✘» ${d}.${m} нет в календаре`, !cal.EVENTS.some((e) => e.ruleKind === "fixed" && e.month === m && e.day === d));
const banned = /профилактики гриппа|студент|стоматолог|скорой помощи|семьи|подготовка клиник/i;
check("названия событий без «?» и «✘» (грипп, студент, стоматолог, скорая, фармацевт 19.05, семья, подготовка клиник)", cal.EVENTS.every((e) => !banned.test(e.title.ru) && e.title.ru !== "День фармацевта" && !/[?✘]/.test(e.title.ru + (e.legend ?? ""))));
check("пометка только ✔ или ○", cal.EVENTS.every((e) => e.verified === "✔" || e.verified === "○"));
check("✔ только у Дня медработника РК и Дня спасателя РК", JSON.stringify(cal.EVENTS.filter((e) => e.verified === "✔").map((e) => e.id).sort()) === JSON.stringify(["medical-worker-day-kz", "rescuer-day-kz"]));
check("страны: KZ, RF или общее", cal.EVENTS.every((e) => e.countries.length > 0 && e.countries.every((c) => ["KZ", "RF", "общее"].includes(c))));
check("названия kk и en повторяют русское (перевода в файле нет)", cal.EVENTS.every((e) => e.title.kk === e.title.ru && e.title.en === e.title.ru && e.title.ru.trim() !== ""));
check("механика: только заглушка (null или описание), порог null", cal.EVENTS.every((e) => (e.mechanic === null || (["discount", "gift", "delivery"].includes(e.mechanic.kind) && typeof e.mechanic.description === "string")) && e.threshold === null));
check("в календаре нет скидок, подарков, сумм и процентов", !/скидк|подар|бонус|₸|%|тенге|доставк/i.test(JSON.stringify(cal.EVENTS)));

// ---------- цены, корзина, правила цен не тронуты ----------
const calendarSource = read("worker/calendar.ts");
check("worker/calendar.ts без импортов (чистые функции)", !/^\s*import\s/m.test(calendarSource) && !/\brequire\(/.test(calendarSource));
check("calendar.ts не считает цены (нет price, discount, applyPricing)", !/applyPricing|calculateTotal|unitPrice|lineSum|price\s*[(=:]/i.test(calendarSource.replace(/\/\/.*$/gm, "")));
for (const file of ["worker/pricing-rules.ts", "worker/tools.ts", "worker/request.ts", "worker/index.ts", "src/lib/cart.tsx", "src/data/order-rules.ts", "src/data/order-rules-new.ts", "src/data/lines.ts", "src/data/products.ts", "src/pages/Cart.tsx", "src/components/ProductCard.tsx"]) {
  check(`${file} не использует календарь`, !/calendar|UpcomingEvents/i.test(read(file)));
}
// снимок результатов applyPricingRules по всем карточкам с ценой на минимальном количестве + общая корзина (значение записано после 0.41)
const lines = products.slice(0, 124).map((p) => { // 0.43: снимок только по прежним 125 карточкам (с 0.47 их 124: шприцы слиты в `syringe`) (ещё 76 получили цены в 0.43)
  const q = minimumQuantity(p.id);
  return { product_id: p.id, name: p.id, categoryId: p.categoryId, price: unitPrice(p.id) ?? p.price, quantity: q, sum: lineSum(p.id, q) };
});
const snapshot = JSON.stringify([...lines.map((l) => pr.applyPricingRules([l], { zone: "city", mode: "auto" })), pr.applyPricingRules(lines.slice(0, 40), { zone: "region", mode: "rail" }), pr.applyPricingRules(lines, { zone: "cis_world", mode: "air" })]);
const SNAPSHOT_SHA = "2733b4bb2eed599786469a72c07defaf6d626800914bb3d72ab98c7ba7462e67";
check("снимок applyPricingRules по 124 карточкам и двум корзинам (хэш пересчитан в 0.47 из-за слияния шприцов)", createHash("sha256").update(snapshot).digest("hex") === SNAPSHOT_SHA, createHash("sha256").update(snapshot).digest("hex"));
check("в ответах расчёта нет событий календаря", !/calendar|nauryz|new-year|event/i.test(snapshot));

// ---------- интерфейс ----------
const home = read("src/pages/Home.tsx");
const ui = read("src/components/UpcomingEvents.tsx");
check("главная показывает блок «Ближайшие события»", home.includes("<UpcomingEvents />"));
check("блок: три ближайших от сегодняшней даты по Алматы", /nextEvents\(today, 3\)/.test(ui) && /almatyDate\(\)/.test(ui));
check("блок без цен, скидок и механики", !/price|useCurrency|mechanic|threshold|discount|₸/i.test(ui));
for (const [lang, d] of [["ru", ru], ["kk", kk], ["en", en]]) {
  check(`${lang}: подписи блока есть`, ["home.events", "home.eventsNote", "home.eventsRu"].every((k) => typeof d[k] === "string" && d[k].length > 3));
}
check("ru: «Календарь демонстрационный, акции не действуют.»", ru["home.eventsNote"] === "Календарь демонстрационный, акции не действуют.");
check("версия в подвале 0.44 (с 0.44; в 0.43 было 0.43, в 0.42 было 0.42)", /0\.(4[45678]|50)/.test(ru["footer.version"]) && /0\.(4[45678]|50)/.test(kk["footer.version"]) && /0\.(4[45678]|50)/.test(en["footer.version"]));

// ---------- старые проверки ----------
runOld("check-i18n.mjs");
runOld("check-photo-intake.mjs", 651);
runOld("check-data-0-40.mjs");
runOld("check-data-0-41.mjs");

finish("check-data-0-42");
