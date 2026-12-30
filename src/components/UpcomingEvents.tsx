import { CalendarDays } from "lucide-react";
import { Card } from "@/components/ui/card";
import { almatyDate, nextEvents, type CalDate } from "../../worker/calendar";
import { useI18n } from "@/i18n";

/** Дата для показа: «21–23 марта», «1 января 2027» (год только если не текущий); месяц и день как в календаре, без часового пояса */
function formatRange(from: CalDate, to: CalDate, today: CalDate, locale: string): string {
  const fmt = (d: CalDate, opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...opts }).format(new Date(Date.UTC(d.year, d.month - 1, d.day)));
  const withYear = from.year !== today.year ? { year: "numeric" as const } : {};
  if (from.year === to.year && from.month === to.month && from.day === to.day) return fmt(from, { day: "numeric", month: "long", ...withYear });
  if (from.year === to.year && from.month === to.month) return `${from.day}–${fmt(to, { day: "numeric", month: "long", ...withYear })}`;
  return `${fmt(from, { day: "numeric", month: "long", ...withYear })} – ${fmt(to, { day: "numeric", month: "long", ...withYear })}`;
}

/** Три ближайших события от сегодняшнего дня по Алматы: дата и название, без скидок и цен. Календарь демонстрационный, акции не действуют. */
export function UpcomingEvents() {
  const { t, l, lang } = useI18n();
  const today = almatyDate();
  const events = nextEvents(today, 3);
  if (events.length === 0) return null;
  return (
    <section className="space-y-4" aria-labelledby="home-events" data-upcoming-events="">
      <h2 id="home-events" className="text-2xl">
        {t("home.events")}
      </h2>
      <ul className="grid gap-4 sm:grid-cols-3">
        {events.map(({ event, date, endDate }) => (
          <li key={event.id}>
            <Card className="h-full gap-2 p-5">
              <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <CalendarDays className="size-5 shrink-0" aria-hidden="true" />
                <time dateTime={`${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`}>
                  {formatRange(date, endDate, today, lang)}
                </time>
              </p>
              <p className="text-base font-semibold" data-event-title="">
                {l(event.title)}
              </p>
            </Card>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground" data-events-note="">
        {t("home.eventsNote")}
        {lang !== "ru" && ` ${t("home.eventsRu")}`}
      </p>
    </section>
  );
}
