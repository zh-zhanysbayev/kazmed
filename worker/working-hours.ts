/**
 * График персонала KazMed (второй слой после бота). Чистый модуль без зависимостей: дни, время,
 * праздники и ближайшее открытие считает только код.
 *
 * Источники, проверено 2026-12-21; тексты закона и ст. 84–85 кодекса сверены повторно 2026-12-22:
 * - праздники: Закон РК «О праздниках в Республике Казахстан» № 267-II, ст. 2 и 3 (ред. 11.06.2026
 *   № 306-VIII: День Конституции — 15 марта): https://adilet.zan.kz/rus/docs/Z010000267_
 * - там же ст. 5: при совпадении выходного и праздничного дней выходным становится следующий рабочий день.
 *   Решение автора проекта (2026-12-21): персонал переносит выходной и за праздник в субботу, как при
 *   пятидневной неделе, хотя обычные субботы у него рабочие.
 * - 7 января и первый день Курбан-айта — выходные без переноса: Трудовой кодекс РК № 414-V, ст. 84 п. 5:
 *   https://adilet.zan.kz/rus/docs/K1500000414
 * - дата Курбан-айта 2027 (16 мая, по наблюдению луны может сдвинуться на день): календарь ДУМК
 *   https://www.muftyat.kz/kk/holiday/dini-kunder-kestesi/2026-10-16/48888-2027-zhyildyi-dni-knder-kestes-bektld/
 * - конец 2026 года: праздников и переносов после 21 декабря нет: https://www.gov.kz/article/33969?lang=ru
 * - переносы на 2027 год (ст. 85 п. 3 Трудового кодекса) не утверждены, есть только проект приказа
 *   (3 июля → 5 июля, 11 декабря → 17 декабря); они не учтены, поэтому календарь 2027 предварительный
 *   и calendar_coverage = partial.
 * - пояс: вся страна UTC+5 с 1 марта 2024 года, постановление Правительства № 1749 в ред. 19.01.2024 № 20:
 *   https://adilet.zan.kz/rus/docs/P000001749_
 *   Отдельной зоны Астаны в базе IANA нет, берётся Asia/Almaty: https://github.com/eggert/tz/blob/main/asia
 */

export const STAFF_TIME_ZONE = "Asia/Almaty";
/** Реальных каналов связи с персоналом ещё нет (src/data/contacts.ts): ссылки и номера не выдаются */
const CONTACT_CHANNELS_AVAILABLE = false;
const STAFF_CHANNELS = "каналы связи с персоналом подключаются";

const COVERAGE_FROM = "2026-12-21";
const COVERAGE_TO = "2027-12-31";
/** До этой даты включительно переносы известны (их нет) */
const TRANSFERS_KNOWN_TO = "2026-12-31";

/** Минуты от полуночи по Астане: [открытие, закрытие) */
const WEEKDAY_HOURS = [9 * 60, 18 * 60] as const;
const SATURDAY_HOURS = [10 * 60, 16 * 60] as const;

const KURBAN_AIT = "Курбан-айт, первый день (предварительно, по календарю ДУМК: возможен сдвиг на день)";

/** Праздничные дни (ст. 2 и 3 закона): при совпадении с субботой или воскресеньем дают выходной позже */
const PUBLIC_HOLIDAYS: Record<string, string> = {
  "2027-01-01": "Новый год",
  "2027-01-02": "Новый год",
  "2027-03-08": "Международный женский день",
  "2027-03-15": "День Конституции",
  "2027-03-21": "Наурыз мейрамы",
  "2027-03-22": "Наурыз мейрамы",
  "2027-03-23": "Наурыз мейрамы",
  "2027-05-01": "Праздник единства народа Казахстана",
  "2027-05-07": "День защитника Отечества",
  "2027-05-09": "День Победы",
  "2027-07-06": "День Столицы",
  "2027-10-25": "День Республики",
  "2027-12-16": "День Независимости",
};

/** Выходные по Трудовому кодексу, ст. 84 п. 5: без переноса */
const RELIGIOUS_DAYS_OFF: Record<string, string> = {
  "2027-01-07": "Православное Рождество",
  "2027-05-16": KURBAN_AIT,
};

const WEEKDAYS = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];

type ClosedReason = "weekend" | "holiday" | "outside_hours" | "transferred_day";

const DAY_MS = 86_400_000;

const pad = (value: number) => String(value).padStart(2, "0");

/** Календарный день записывается строкой 'ГГГГ-ММ-ДД'; арифметика дней идёт в UTC */
const dayStart = (key: string) => Date.parse(`${key}T00:00:00Z`);
const addDays = (key: string, days: number) => new Date(dayStart(key) + days * DAY_MS).toISOString().slice(0, 10);
const weekdayOf = (key: string) => new Date(dayStart(key)).getUTCDay();
const dayLabel = (key: string) => `${WEEKDAYS[weekdayOf(key)]}, ${key.slice(8)}.${key.slice(5, 7)}.${key.slice(0, 4)}`;

const isWeekend = (key: string) => weekdayOf(key) === 0 || weekdayOf(key) === 6;

/** Выходные за праздники, выпавшие на субботу или воскресенье: следующий будний день без праздника */
const SHIFTED_DAYS_OFF: Record<string, string> = {};
for (const [date, name] of Object.entries(PUBLIC_HOLIDAYS)) {
  if (!isWeekend(date)) continue;
  let next = addDays(date, 1);
  while (next in PUBLIC_HOLIDAYS || next in SHIFTED_DAYS_OFF || isWeekend(next)) next = addDays(next, 1);
  SHIFTED_DAYS_OFF[next] = `выходной вместо ${weekdayOf(date) === 0 ? "воскресенья" : "субботы"} (${name})`;
}

interface Day {
  hours: readonly [number, number] | null;
  reason: Exclude<ClosedReason, "outside_hours"> | null;
  holiday?: string;
}

function dayInfo(key: string): Day {
  const holiday = PUBLIC_HOLIDAYS[key] ?? RELIGIOUS_DAYS_OFF[key];
  if (holiday) return { hours: null, reason: "holiday", holiday };
  const shifted = SHIFTED_DAYS_OFF[key];
  if (shifted) return { hours: null, reason: "transferred_day", holiday: shifted };
  const weekday = weekdayOf(key);
  if (weekday === 0) return { hours: null, reason: "weekend" };
  return { hours: weekday === 6 ? SATURDAY_HOURS : WEEKDAY_HOURS, reason: null };
}

export function isTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value === "" || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

interface Wall {
  day: string;
  minutes: number;
  /** Смещение пояса от UTC в минутах на этот момент */
  offset: number;
}

/** Местные дата и время момента в поясе */
function wallClock(instant: number, timeZone: string): Wall {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(instant)
      .map((part) => [part.type, part.value]),
  );
  const { year, month, day, hour, minute, second } = parts;
  const asUtc = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second));
  return {
    day: `${year}-${month}-${day}`,
    minutes: Number(hour) * 60 + Number(minute),
    offset: Math.round((asUtc - instant) / 60_000),
  };
}

/** Момент, когда в Астане эти день и минуты */
function astanaInstant(day: string, minutes: number): number {
  const asUtc = dayStart(day) + minutes * 60_000;
  return asUtc - wallClock(asUtc, STAFF_TIME_ZONE).offset * 60_000;
}

const clock = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
const hoursLabel = (hours: Day["hours"]) => (hours ? `${clock(hours[0])}–${clock(hours[1])}` : "выходной");

function offsetLabel(offset: number): string {
  const size = Math.abs(offset);
  return `UTC${offset < 0 ? "−" : "+"}${Math.floor(size / 60)}${size % 60 ? `:${pad(size % 60)}` : ""}`;
}

function format(instant: number, timeZone: string): string {
  const wall = wallClock(instant, timeZone);
  return `${dayLabel(wall.day)}, ${clock(wall.minutes)} (${offsetLabel(wall.offset)})`;
}

interface Asked {
  day: string;
  /** null, если названа только дата */
  instant: number | null;
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-]\d{2}(?::?\d{2})?)?)?$/;

/** ISO 8601: дата или дата со временем; время без смещения считается временем Астаны */
function parseAt(at: string): Asked | null {
  const found = ISO.exec(at);
  if (!found) return null;
  const [, year, month, date, hour, minute, second, zone] = found;
  const key = `${year}-${month}-${date}`;
  // Несуществующая дата (30 февраля) не должна молча превращаться в другую
  const start = dayStart(key);
  if (Number.isNaN(start) || new Date(start).toISOString().slice(0, 10) !== key) return null;
  if (Number(year) < 2000 || Number(year) > 2100) return null;
  if (hour === undefined) return { day: key, instant: null };
  if (Number(hour) > 23 || Number(minute) > 59 || Number(second ?? 0) > 59) return null;
  const minutes = Number(hour) * 60 + Number(minute);

  let instant: number;
  if (zone === undefined) instant = astanaInstant(key, minutes);
  else {
    let offset = 0;
    if (zone !== "Z") {
      const digits = zone.slice(1).replace(":", "");
      const hours = Number(digits.slice(0, 2));
      const rest = Number(digits.slice(2) || 0);
      if (hours > 14 || rest > 59) return null;
      offset = (zone.startsWith("-") ? -1 : 1) * (hours * 60 + rest);
    }
    instant = start + (minutes - offset) * 60_000;
  }
  return { day: wallClock(instant, STAFF_TIME_ZONE).day, instant };
}

/** Первое открытие персонала позже момента from */
function nextOpening(from: number): { day: string; instant: number } {
  let day = wallClock(from, STAFF_TIME_ZONE).day;
  for (;;) {
    const { hours } = dayInfo(day);
    if (hours) {
      const instant = astanaInstant(day, hours[0]);
      if (instant > from) return { day, instant };
    }
    day = addDays(day, 1);
  }
}

function coverage(days: string[]): { calendar_coverage: "official" | "partial"; calendar_note: string } {
  const notes = new Set<string>();
  for (const day of days) {
    if (day < COVERAGE_FROM || day > COVERAGE_TO) {
      notes.add("дата вне загруженного календаря (21.12.2026–31.12.2027): праздники не учтены");
    } else if (day > TRANSFERS_KNOWN_TO) {
      notes.add("календарь 2027 предварительный: переносы рабочих дней не загружены");
    }
  }
  return notes.size === 0
    ? { calendar_coverage: "official", calendar_note: "праздники по официальному календарю РК" }
    : { calendar_coverage: "partial", calendar_note: [...notes].join("; ") };
}

function visitorDifference(instant: number, timeZone: string) {
  const hours = (wallClock(instant, timeZone).offset - wallClock(instant, STAFF_TIME_ZONE).offset) / 60;
  const size = String(Math.abs(hours)).replace(".", ",");
  return {
    difference_hours: hours,
    difference:
      hours === 0 ? "время совпадает с астанинским" : `на ${size} ч ${hours < 0 ? "меньше" : "больше"}, чем в Астане`,
  };
}

export interface WorkingHoursInput {
  /** ISO 8601; без значения — текущий момент */
  at?: string;
  /** Пояс посетителя IANA; неверный или отсутствующий — пояс Астаны */
  tz?: string;
}

/** null, если at не разобран */
export function getWorkingHours({ at, tz }: WorkingHoursInput, now: Date) {
  const current = now.getTime();
  const asked: Asked | null = at ? parseAt(at) : { day: wallClock(current, STAFF_TIME_ZONE).day, instant: current };
  if (!asked) return null;

  const visitorZone = isTimeZone(tz) ? tz : STAFF_TIME_ZONE;
  const both = (instant: number) => ({ astana: format(instant, STAFF_TIME_ZONE), visitor: format(instant, visitorZone) });

  const info = dayInfo(asked.day);
  let open: boolean | null = null;
  let closedReason: ClosedReason | null = info.reason;
  let closesAt: number | null = null;
  if (asked.instant !== null) {
    const { minutes } = wallClock(asked.instant, STAFF_TIME_ZONE);
    open = info.hours !== null && minutes >= info.hours[0] && minutes < info.hours[1];
    if (open) closesAt = astanaInstant(asked.day, info.hours![1]);
    else closedReason ??= "outside_hours";
  }

  const next = nextOpening(asked.instant ?? astanaInstant(asked.day, 0));

  return {
    ...(open === null ? {} : { staff_open_now: open }),
    schedule: {
      timezone: "по времени Астаны (UTC+5)",
      week: [
        { day: "понедельник–пятница", hours: hoursLabel(WEEKDAY_HOURS) },
        { day: "суббота", hours: hoursLabel(SATURDAY_HOURS) },
        { day: "воскресенье", hours: hoursLabel(null) },
      ],
      holidays: "в праздничные дни РК персонал не работает",
    },
    now_astana: format(current, STAFF_TIME_ZONE),
    visitor_local: {
      time: format(current, visitorZone),
      timezone: visitorZone,
      ...(isTimeZone(tz) ? {} : { note: "пояс посетителя не получен, взят пояс Астаны" }),
      ...visitorDifference(current, visitorZone),
    },
    ...(at
      ? {
          requested: {
            ...(asked.instant === null ? { date: dayLabel(asked.day) } : both(asked.instant)),
            staff_hours_that_day: hoursLabel(info.hours),
            note: "staff_open_now, closed_reason и next_open относятся к этому моменту, а не к текущему",
          },
        }
      : {}),
    ...(closedReason ? { closed_reason: closedReason } : {}),
    ...(info.holiday ? { holiday: info.holiday } : {}),
    ...(closesAt === null ? {} : { closes_at: both(closesAt) }),
    next_open: both(next.instant),
    storefront_24_7: true,
    contact_channels_available: CONTACT_CHANNELS_AVAILABLE,
    staff_channels: STAFF_CHANNELS,
    ...coverage([asked.day, next.day]),
    note: "Бот отвечает круглосуточно, график относится к персоналу. Время не пересчитывай, бери готовые строки; сроки ответа персонала не обещай.",
  };
}
