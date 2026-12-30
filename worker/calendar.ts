// ДЕМО-ДАННЫЕ (проход 0.42): календарь событий KazMed. Без импортов, чистые функции: даты событий считает код.
// Календарь демонстрационный: акции не действуют. Поле `mechanic` только описание-заглушка, ничего не применяется:
// цены, скидки, подарки и доставку этот файл не считает и не трогает (правило цен по событию: отдельный проход 3.2).
// Источник: promo_calendar_draft.md (24.12.2026): строки ✔ и ○ и раздел «Что пропущено»; строки «?» и «✘» не берутся.
// Названия пока только на русском: kk и en повторяют русский текст (перевода в файле нет).
// Как добавить событие: добавить объект в EVENTS (id латиницей, ruleKind fixed или nthWeekday) и пересчитать проверку check-data-0-42.mjs.

export type CalCountry = "KZ" | "RF" | "общее";
/** ✔ подтверждено поиском, ○ общеизвестная дата без проверки */
export type CalVerified = "✔" | "○";
export type CalRuleKind = "fixed" | "nthWeekday";

/** Механика акции: только описание-заглушка, ничего не применяется */
export interface CalMechanic {
  kind: "discount" | "gift" | "delivery";
  description: string;
}

export interface CalendarEvent {
  id: string;
  ruleKind: CalRuleKind;
  /** 1–12 */
  month: number;
  /** Только fixed: число месяца */
  day?: number;
  /** Только nthWeekday: номер недели (1–4) */
  nth?: number;
  /** Только nthWeekday: день недели, 0 = воскресенье … 6 = суббота */
  weekday?: number;
  /** Сколько дней длится событие (Навруз: 3); по умолчанию 1 */
  span?: number;
  title: { ru: string; kk: string; en: string };
  countries: CalCountry[];
  /** Категории каталога, к которым событие относится; пустой список = без привязки */
  categories: string[];
  /** Заглушка механики; null = у события нет механики */
  mechanic: CalMechanic | null;
  /** Порог суммы (₸) для механики; null = нет */
  threshold: number | null;
  legend: string | null;
  verified: CalVerified;
}

/** Календарная дата без часового пояса */
export interface CalDate {
  year: number;
  /** 1–12 */
  month: number;
  day: number;
}

/** Часовой пояс сайта: Алматы (UTC+5 без перехода на летнее время) */
export const CALENDAR_TIME_ZONE = "Asia/Almaty";

const ru = (text: string) => ({ ru: text, kk: text, en: text });

export const EVENTS: CalendarEvent[] = [
  { id: "new-year", ruleKind: "fixed", month: 1, day: 1, title: ru("Новый год"), countries: ["общее"], categories: [], mechanic: null, threshold: null, legend: null, verified: "○" },
  { id: "world-cancer-day", ruleKind: "fixed", month: 2, day: 4, title: ru("Всемирный день борьбы против рака"), countries: ["общее"], categories: [], mechanic: null, threshold: null, legend: null, verified: "○" },
  { id: "womens-day", ruleKind: "fixed", month: 3, day: 8, title: ru("Международный женский день"), countries: ["общее"], categories: [], mechanic: null, threshold: null, legend: null, verified: "○" },
  { id: "world-oral-health-day", ruleKind: "fixed", month: 3, day: 20, title: ru("Всемирный день здоровья полости рта"), countries: ["общее"], categories: [], mechanic: null, threshold: null, legend: null, verified: "○" },
  { id: "nauryz", ruleKind: "fixed", month: 3, day: 21, span: 3, title: ru("Навруз"), countries: ["KZ"], categories: [], mechanic: null, threshold: null, legend: "21–23 марта", verified: "○" },
  { id: "world-health-day", ruleKind: "fixed", month: 4, day: 7, title: ru("Всемирный день здоровья"), countries: ["общее"], categories: [], mechanic: null, threshold: null, legend: null, verified: "○" },
  { id: "defender-day-kz", ruleKind: "fixed", month: 5, day: 7, title: ru("День защитника Отечества"), countries: ["KZ"], categories: [], mechanic: null, threshold: null, legend: null, verified: "○" },
  { id: "victory-day-kz", ruleKind: "fixed", month: 5, day: 9, title: ru("День Победы"), countries: ["KZ"], categories: [], mechanic: null, threshold: null, legend: null, verified: "○" },
  { id: "nurses-day", ruleKind: "fixed", month: 5, day: 12, title: ru("Международный день медицинской сестры"), countries: ["общее"], categories: [], mechanic: null, threshold: null, legend: null, verified: "○" },
  { id: "blood-donor-day", ruleKind: "fixed", month: 6, day: 14, title: ru("Всемирный день донора крови"), countries: ["общее"], categories: [], mechanic: null, threshold: null, legend: null, verified: "○" },
  { id: "medical-worker-day-kz", ruleKind: "nthWeekday", month: 6, nth: 3, weekday: 0, title: ru("День медицинского работника в Казахстане"), countries: ["KZ"], categories: [], mechanic: null, threshold: null, legend: "третье воскресенье июня", verified: "✔" },
  { id: "capital-day-kz", ruleKind: "fixed", month: 7, day: 6, title: ru("День столицы"), countries: ["KZ"], categories: [], mechanic: null, threshold: null, legend: null, verified: "○" },
  { id: "constitution-day-kz", ruleKind: "fixed", month: 8, day: 30, title: ru("День Конституции"), countries: ["KZ"], categories: [], mechanic: null, threshold: null, legend: null, verified: "○" },
  { id: "patient-safety-day", ruleKind: "fixed", month: 9, day: 17, title: ru("Всемирный день безопасности пациентов"), countries: ["общее"], categories: [], mechanic: null, threshold: null, legend: null, verified: "○" },
  { id: "pharmacist-day", ruleKind: "fixed", month: 9, day: 25, title: ru("Всемирный день фармацевта"), countries: ["общее"], categories: [], mechanic: null, threshold: null, legend: null, verified: "○" },
  { id: "world-sight-day", ruleKind: "nthWeekday", month: 10, nth: 2, weekday: 4, title: ru("Всемирный день зрения"), countries: ["общее"], categories: ["diagnostics"], mechanic: null, threshold: null, legend: "второй четверг октября", verified: "○" },
  { id: "anesthesia-day", ruleKind: "fixed", month: 10, day: 16, title: ru("Всемирный день анестезии"), countries: ["общее"], categories: [], mechanic: null, threshold: null, legend: null, verified: "○" },
  { id: "rescuer-day-kz", ruleKind: "fixed", month: 10, day: 19, title: ru("День спасателя Республики Казахстан"), countries: ["KZ"], categories: ["first-aid"], mechanic: null, threshold: null, legend: null, verified: "✔" },
  { id: "radiology-day", ruleKind: "fixed", month: 11, day: 8, title: ru("Международный день радиологии"), countries: ["общее"], categories: ["imaging"], mechanic: null, threshold: null, legend: null, verified: "○" },
  { id: "world-diabetes-day", ruleKind: "fixed", month: 11, day: 14, title: ru("Всемирный день борьбы с диабетом"), countries: ["общее"], categories: ["diagnostics"], mechanic: null, threshold: null, legend: null, verified: "○" },
  { id: "world-children-day", ruleKind: "fixed", month: 11, day: 20, title: ru("Всемирный день ребёнка"), countries: ["общее"], categories: [], mechanic: null, threshold: null, legend: null, verified: "○" },
  { id: "independence-day-kz", ruleKind: "fixed", month: 12, day: 16, title: ru("День Независимости"), countries: ["KZ"], categories: [], mechanic: null, threshold: null, legend: null, verified: "○" },
];

/** Сколько дней в месяце (високосный год учитывается) */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Число месяца n-го дня недели (weekday: 0 = воскресенье … 6 = суббота), n от 1; null, если такого дня в месяце нет */
export function nthWeekdayOfMonth(year: number, month: number, nth: number, weekday: number): number | null {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const day = 1 + ((weekday - first + 7) % 7) + (nth - 1) * 7;
  return day <= daysInMonth(year, month) ? day : null;
}

/** Дата начала события в году; null, если правило в этом году не даёт даты */
export function eventStart(event: CalendarEvent, year: number): CalDate | null {
  if (event.ruleKind === "fixed") {
    if (event.day === undefined || event.day > daysInMonth(year, event.month)) return null;
    return { year, month: event.month, day: event.day };
  }
  if (event.nth === undefined || event.weekday === undefined) return null;
  const day = nthWeekdayOfMonth(year, event.month, event.nth, event.weekday);
  return day === null ? null : { year, month: event.month, day };
}

/** Порядковый номер дня (для сравнения и сдвигов), без часового пояса */
export function dayNumber(date: CalDate): number {
  return Math.floor(Date.UTC(date.year, date.month - 1, date.day) / 86_400_000);
}

export function fromDayNumber(n: number): CalDate {
  const d = new Date(n * 86_400_000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

export function toIso(date: CalDate): string {
  return `${String(date.year).padStart(4, "0")}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}

/** Сегодняшняя дата в часовом поясе Алматы для момента `now` (граница суток по Алматы, а не по UTC или браузеру) */
export function almatyDate(now: Date = new Date()): CalDate {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: CALENDAR_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

export interface CalendarOccurrence {
  event: CalendarEvent;
  /** Первый день события */
  date: CalDate;
  /** Последний день (равен `date`, если событие на один день) */
  endDate: CalDate;
}

function occurrence(event: CalendarEvent, year: number): CalendarOccurrence | null {
  const date = eventStart(event, year);
  if (!date) return null;
  const span = event.span ?? 1;
  return { event, date, endDate: span > 1 ? fromDayNumber(dayNumber(date) + span - 1) : date };
}

/** События, которые идут в указанный день (в том числе середина многодневного) */
export function eventsOn(date: CalDate): CalendarOccurrence[] {
  const n = dayNumber(date);
  const result: CalendarOccurrence[] = [];
  for (const event of EVENTS) {
    for (const year of [date.year - 1, date.year]) {
      const o = occurrence(event, year);
      if (o && dayNumber(o.date) <= n && n <= dayNumber(o.endDate)) result.push(o);
    }
  }
  return result.sort((a, b) => a.event.id.localeCompare(b.event.id));
}

/** Ближайшие `count` событий, начиная с указанного дня (идущие сегодня включены), с переходом через Новый год */
export function nextEvents(date: CalDate, count: number): CalendarOccurrence[] {
  const n = dayNumber(date);
  const found: CalendarOccurrence[] = [];
  for (const event of EVENTS) {
    for (const year of [date.year, date.year + 1]) {
      const o = occurrence(event, year);
      if (o && dayNumber(o.endDate) >= n) {
        found.push(o);
        break;
      }
    }
  }
  found.sort((a, b) => dayNumber(a.date) - dayNumber(b.date) || a.event.id.localeCompare(b.event.id));
  return found.slice(0, Math.max(0, count));
}
