import { CalendarPlus } from "lucide-react";
import { countryByCode } from "~/data";
import { useI18n } from "~/i18n/context";
import { formatOneDecimal } from "~/i18n/format";
import { FULL_TRIP_ROWS, type TripKind, type TripLink as TripLinkData, tripLinks } from "~/lib/affiliate";
import { track, type UsageContext, usageProps } from "~/lib/analytics";
import type { DayNum } from "~/lib/dates";
import { googleCalendarUrl } from "~/lib/ics";
import type { Plan } from "~/lib/planner/types";
import { TripLink } from "./TripLink";
import { cx } from "./ui";

export function BreaksList({ plan, today, usage }: { plan: Plan; today: DayNum; usage: UsageContext }) {
  const i18n = useI18n();
  const p = i18n.m.planner;
  const leaveDays = [...plan.suggested, ...plan.locked];
  if (plan.breaks.length === 0) return null;
  const country = usage.country;
  const fallbackCity = countryByCode.get(country)?.name;
  const tripLabel: Record<TripKind, string> = {
    flights: p.tripFlights,
    stays: p.tripStays,
    things: p.tripThings,
    cars: p.tripCars,
  };
  // Only breaks that haven't started can still be booked.
  const tripOptions = { fallbackCity, today, lang: i18n.code, subId: `row_${country.toLowerCase()}` };
  const trips = plan.breaks.map((b) =>
    b.start >= today ? tripLinks(country, b.start, b.end, tripOptions) : [],
  );
  const hasTrips = trips.some((links) => links.length > 0);
  // The next few bookable breaks get the full row; later ones a single "Plan this break" link (to
  // the row's first partner, Flights when it has one). That keeps the list light to lay out and hydrate.
  let fullRows = 0;
  const compact = trips.map((links) => links.length > 0 && fullRows++ >= FULL_TRIP_ROWS);
  const when = (days: number) => {
    if (days <= 0) return p.now;
    if (days === 1) return p.tomorrow;
    if (days < 14) return i18n.countText(days, p.inDays);
    if (days < 60) return i18n.countText(Math.round(days / 7), p.inWeeks);
    return i18n.countText(Math.round(days / 30.4), p.inMonths);
  };
  return (
    <section aria-labelledby="breaks-title" className="card p-5 sm:p-6">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id="breaks-title" className="text-xl font-bold">
          {p.breaksTitle}
        </h2>
        <span className="text-sm text-muted">
          {i18n.text(p.breaksWith, {
            n: plan.stats.breaksWithLeave,
            word: i18n.plural(plan.stats.breaksWithLeave, p.breakDay),
          })}
        </span>
      </div>
      {hasTrips && <p className="-mt-2 mb-1 text-xs text-muted">{p.tripDisclosure}</p>}
      <ol className="flex flex-col divide-y divide-line">
        {plan.breaks.map((b, i) => {
          const past = b.end < today;
          const holidays = [...new Set(b.holidays.map((h) => h.name))];
          const range = i18n.formatRange(b.start, b.end);
          const links = trips[i] ?? [];
          return (
            <li key={b.start} className={cx("py-3", past && "opacity-50")}>
              <div className="flex items-center gap-3">
                <span
                  className={cx(
                    "flex h-12 w-14 shrink-0 flex-col items-center justify-center rounded-xl leading-none",
                    b.leave > 0 ? "bg-lime text-lime-ink" : "bg-sun-soft text-ink",
                  )}
                >
                  <span className="font-display text-2xl font-extrabold">{b.length}</span>
                  <span className="text-[11px] font-semibold">{i18n.plural(b.length, p.day)}</span>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold" id={compact[i] ? `trip-${b.start}` : undefined}>
                    {range}
                    {!past && b.start > today && (
                      <span className="ml-2 text-xs font-semibold text-muted">{when(b.start - today)}</span>
                    )}
                  </p>
                  <p className="truncate text-sm text-muted">
                    {b.leave > 0 ? i18n.count(b.leave, p.leaveDay) : p.noLeave}
                    {holidays.length > 0 && `, ${i18n.text(p.around, { names: holidays.join(", ") })}`}
                  </p>
                </div>
                {b.leave > 0 && (
                  <>
                    <span className="hidden rounded-full bg-card-2 px-2.5 py-1 text-xs font-bold tabular-nums sm:inline">
                      {formatOneDecimal(i18n.locale, b.length / b.leave)}×
                    </span>
                    <a
                      href={googleCalendarUrl(b, leaveDays)}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-no-outbound=""
                      onClick={() =>
                        track("calendar_export", usageProps(usage, { format: "google", length: b.length }))
                      }
                      aria-label={i18n.text(p.addGcal, { range })}
                      title={p.addGcalTitle}
                      className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink"
                    >
                      <CalendarPlus size={17} />
                    </a>
                  </>
                )}
              </div>
              {links.length > 0 &&
                (compact[i] && links[0] ? (
                  <div className="mt-2 text-xs sm:pl-[68px]">
                    <RowTripLink
                      link={links[0]}
                      label={p.tripPlan}
                      start={b.start}
                      days={b.length}
                      country={country}
                    />
                  </div>
                ) : (
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs sm:pl-[68px]">
                    <span id={`trip-${b.start}`} className="mr-1 basis-full text-muted sm:basis-auto">
                      {i18n.text(p.tripTitle, { n: b.length, days: i18n.count(b.length, p.day), range })}
                    </span>
                    {links.map((t) => (
                      <RowTripLink
                        key={t.kind}
                        link={t}
                        label={tripLabel[t.kind]}
                        start={b.start}
                        days={b.length}
                        country={country}
                      />
                    ))}
                  </div>
                ))}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** One partner link. `aria-describedby` points at the break's dates (the row heading, or the card's range). */
function RowTripLink({
  link,
  label,
  start,
  days,
  country,
}: {
  link: TripLinkData;
  label: string;
  start: DayNum;
  days: number;
  country: string;
}) {
  return (
    <TripLink
      link={link}
      label={label}
      describedBy={`trip-${start}`}
      country={country}
      days={days}
      placement="row"
      className={cx(
        "inline-block rounded-full border px-3 py-1.5 font-bold",
        link.kind === "flights"
          ? "border-lime bg-lime text-lime-ink hover:brightness-105"
          : "border-line bg-card-2 hover:border-lime-strong",
      )}
    />
  );
}
