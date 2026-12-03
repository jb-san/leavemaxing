import { SlidersHorizontal } from "lucide-react";
import {
  lazy,
  Suspense,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { countries, countryByCode, meta, placeName } from "~/data";
import { I18nProvider, type PlannerMessages, useI18n } from "~/i18n/context";
import { formatOneDecimal } from "~/i18n/format";
import { featuredTrip } from "~/lib/affiliate";
import { pageKind, track, type UsageContext, usageProps } from "~/lib/analytics";
import {
  type DayNum,
  dayNum,
  daysInMonth,
  leaveYearLabel,
  leaveYearMonths,
  leaveYearRange,
  localToday,
  parts,
  weekdayMon0,
} from "~/lib/dates";
import { detectCountry } from "~/lib/detect";
import { type HolidayFile, holidayMap, loadHolidayFile } from "~/lib/holidays";
import { runPlan } from "~/lib/planClient";
import { toPlanInput, yearsNeeded } from "~/lib/planInput";
import { classifyDays, plan as planSync } from "~/lib/planner/plan";
import type { Plan, PlanInput, Style } from "~/lib/planner/types";
import { regionCopy } from "~/lib/regionLabels";
import { defaultSettings, fromLink, planPath, type Settings, shareUrl, toQuery } from "~/lib/settings";
import { addPlan, loadLast, recordBest, saveLast } from "~/lib/storage";
import { SUNDAY_FIRST } from "~/lib/weekends";
import { correctPlanYear, offeredYears, pinnedYear, selectPlanYear, type YearPolicy } from "~/lib/years";
import { BreaksList } from "./BreaksList";
import { Calendar, CalendarPlaceholder, Legend } from "./Calendar";
import { DayMenu } from "./DayMenu";
import { HeroCard } from "./HeroCard";
import { SettingsPanel } from "./SettingsPanel";
import { type Action, carryPreferences, type DayAction, reducer } from "./state";
import { Sheet, Toasts, useToasts } from "./ui";

// The share, calendar and save sheets (with the card renderer and .ics builder) load on first use.
const ShareDialog = lazy(() => import("./Dialogs").then((m) => ({ default: m.ShareDialog })));
const ExportDialog = lazy(() => import("./Dialogs").then((m) => ({ default: m.ExportDialog })));
const SaveDialog = lazy(() => import("./Dialogs").then((m) => ({ default: m.SaveDialog })));

export interface PlannerProps {
  initial: Settings;
  files: HolidayFile[];
  /** The day the page was built, so the first client render matches the server. */
  today: DayNum;
  /**
   * The plan for `initial`, worked out at build time. Hydration shows it as is instead of
   * planning again on the main thread. Use `plannerProps()` to get it with the other props.
   */
  plan?: Plan;
  mode: "home" | "page";
  years: number[];
  /** Show German region names on localized pages. English pages keep the source names. */
  localizeRegions?: boolean;
  /** Promote booking in the 2027 bridge-day plan summary. */
  showTravelBooking?: boolean;
  /** UI locale, for example `de-DE`. English pages omit it. */
  locale?: string;
  /** The locale's planner strings. Required with `locale`. */
  messages?: PlannerMessages;
  /**
   * Localized pages to share instead of the English country page, keyed `SE/2027`: a plan shared
   * from a German page opens (and previews) in German.
   */
  sharePaths?: Record<string, string>;
  /**
   * How to replace a past default. Locale homes already move to next year from
   * October (`late`). Everywhere else stays on the calendar year.
   */
  yearPolicy?: YearPolicy;
}

type Dialog = "settings" | "share" | "export" | "save" | null;

const fileKey = (country: string, year: number) => `${country}/${year}`;

export default function Planner(props: PlannerProps) {
  return (
    <I18nProvider code={props.locale} messages={props.messages}>
      <PlannerApp {...props} />
    </I18nProvider>
  );
}

function PlannerApp(props: PlannerProps) {
  const i18n = useI18n();
  const p = i18n.m.planner;
  const { years, mode } = props;
  const buildYear = parts(props.today).year;
  const styleName = (id: Style) =>
    id === "weekends" ? p.styleWeekends : id === "long" ? p.styleLong : p.styleBalanced;
  const [settings, rawDispatch] = useReducer(reducer, props.initial);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const userChanged = useRef(false);
  const [files, setFiles] = useState(
    () => new Map<string, HolidayFile | undefined>(props.files.map((f) => [fileKey(f.country, f.year), f])),
  );
  const [today, setToday] = useState(props.today);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [dialog, setDialog] = useState<Dialog>(null);
  // Dialogs stay mounted after their first opening, so they can animate out.
  const [opened, setOpened] = useState<Set<Dialog>>(() => new Set());
  const openDialog = (d: Exclude<Dialog, null>) => {
    if (d !== "settings") setOpened((prev) => (prev.has(d) ? prev : new Set(prev).add(d)));
    setDialog(d);
  };
  const [menu, setMenu] = useState<{ day: DayNum; rect: DOMRect } | null>(null);
  const { toasts, push } = useToasts();
  const pendingDelta = useRef<number | null>(null);

  const dispatch = useCallback(
    (a: Action) => {
      const cur = settingsRef.current;
      const next = reducer(cur, a);
      if (next === cur) return;
      userChanged.current = true;
      if (mode === "page" && (next.country !== cur.country || next.year !== cur.year)) {
        // Each country-year has its own page; go there so the whole page matches.
        saveLast(next);
        const q = toQuery(next).toString();
        window.location.assign(`${planPath(next.country, next.year)}${q ? `?${q}` : ""}`);
        return;
      }
      rawDispatch(a);
    },
    [mode],
  );

  // First visit: apply the link's settings, the last plan, or a guess at the country.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once on mount
  useEffect(() => {
    setToday(localToday());
    const now = new Date();
    const offered = offeredYears(years, now);
    const pinned = pinnedYear(window.location.pathname);
    const policy = props.yearPolicy ?? "calendar";
    const q = new URLSearchParams(window.location.search);
    const base = props.initial;
    let next = base;
    let linkYear: number | null = null;
    if ([...q.keys()].some((k) => k !== "utm_source")) {
      // Share links (`?d=25&r=BY`) and deep links (`?country=DE&region=BY&year=2027&days=25`).
      const r = fromLink(q, base, {
        regionsOf: (code) => countryByCode.get(code)?.regions,
        years: meta.years,
      });
      next = r.settings;
      linkYear = r.year;
      if (r.invalid.length) push(p.invalidLink, "warn");
      if (mode === "page" && (next.country !== base.country || next.year !== base.year)) {
        // A deep link for another country or year: open that plan's own page with the same settings.
        const q2 = toQuery(next).toString();
        const path = props.sharePaths?.[`${next.country}/${next.year}`] ?? planPath(next.country, next.year);
        window.location.replace(`${path}${q2 ? `?${q2}` : ""}`);
        return;
      }
    } else {
      const last = loadLast();
      const lastOk = last && countryByCode.has(last.country);
      if (mode === "home" && !props.locale) {
        // A saved plan for a past year keeps its preferences and opens on a year the picker offers.
        if (lastOk && offered.includes(last.year)) next = last;
        else if (lastOk) {
          next = carryPreferences(defaultSettings(last.country, selectPlanYear(offered, now, policy)), last);
        } else {
          const guess = detectCountry(new Set(countries.map((c) => c.code)));
          if (guess && guess !== base.country) next = defaultSettings(guess, base.year);
        }
      } else if (lastOk) next = carryPreferences(base, last);
    }
    const fixed = correctPlanYear(next.year, { offered, pinned: pinned ?? linkYear, now, policy });
    if (fixed !== next.year) next = { ...next, year: fixed, locked: [], blocked: [], customOff: [] };
    // A transition, so React renders the calendar (and any switch of country) in small slices
    // instead of one long task right after hydration.
    startTransition(() => {
      if (next !== base) rawDispatch({ type: "replace", settings: next });
      setReady(true);
    });
  }, []);

  // Load holiday data for the years this plan touches.
  const neededYears = yearsNeeded(settings);
  const missing = neededYears.filter((y) => !files.has(fileKey(settings.country, y)));
  const missingKey = missing.map((y) => fileKey(settings.country, y)).join(",");
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed by the missing files
  useEffect(() => {
    if (!missingKey) return;
    let live = true;
    setLoadError(null);
    Promise.all(
      missing.map((y) =>
        loadHolidayFile(settings.country, y).then((f) => [fileKey(settings.country, y), f] as const),
      ),
    )
      .then((entries) => {
        if (!live) return;
        startTransition(() =>
          setFiles((prev) => {
            const m = new Map(prev);
            for (const [k, f] of entries) m.set(k, f);
            return m;
          }),
        );
      })
      .catch(() => live && setLoadError(p.loadError));
    return () => {
      live = false;
    };
  }, [missingKey, retry]);

  const [result, setResult] = useState<{ input: PlanInput; plan: Plan }>(() => {
    const i = toPlanInput(
      props.initial,
      yearsNeeded(props.initial).map((y) =>
        props.files.find((f) => f.year === y && f.country === props.initial.country),
      ),
      props.today,
      props.locale,
    );
    return { input: i, plan: props.plan ?? planSync(i) };
  });
  // What the first render was built from. While nothing has changed, the input stays the same
  // object, so the page doesn't show "updating" or plan the same thing again.
  const first = useRef({ settings, files, today, input: result.input });

  // biome-ignore lint/correctness/useExhaustiveDependencies: derived from settings + files
  const input = useMemo<PlanInput | null>(() => {
    if (missing.length) return null;
    const f = first.current;
    if (settings === f.settings && files === f.files && today === f.today) return f.input;
    return toPlanInput(
      settings,
      neededYears.map((y) => files.get(fileKey(settings.country, y))),
      today,
      props.locale,
    );
  }, [settings, files, today, missing.length, props.locale]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: plans each new input once
  useEffect(() => {
    if (!input || input === result.input) return;
    let live = true;
    runPlan(input).then((p) => {
      if (live) startTransition(() => setResult({ input, plan: p }));
    });
    return () => {
      live = false;
    };
  }, [input]);

  // Pop the days that changed, celebrate, and report what a day edit did.
  const prevLeave = useRef<Set<DayNum> | null>(null);
  const prevDaysOff = useRef(result.plan.stats.daysOff);
  const [pop, setPop] = useState<Map<DayNum, number>>(() => new Map());
  // biome-ignore lint/correctness/useExhaustiveDependencies: reacts to new results only
  useEffect(() => {
    const now = new Set([...result.plan.suggested, ...result.plan.locked]);
    const prev = prevLeave.current;
    prevLeave.current = now;
    if (prev) {
      const changed = [...now].filter((d) => !prev.has(d)).sort((a, b) => a - b);
      setPop(new Map(changed.map((d, i) => [d, i])));
    }
    const delta = result.plan.stats.daysOff - prevDaysOff.current;
    prevDaysOff.current = result.plan.stats.daysOff;
    if (pendingDelta.current !== null) {
      pendingDelta.current = null;
      if (delta > 0) push(i18n.text(p.plusOff, { n: delta, word: i18n.plural(delta, p.day) }), "good");
      else if (delta < 0)
        push(i18n.text(p.minusOff, { n: delta, word: i18n.plural(Math.abs(delta), p.day) }), "info");
      else push(p.sameOff, "info");
    }
    if (ready && userChanged.current && result.input.budget > 0) {
      const isNewBest = recordBest(`${settings.country}/${settings.year}`, result.plan.stats.multiplier);
      if (isNewBest && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        import("canvas-confetti").then(({ default: confetti }) =>
          confetti({
            particleCount: 90,
            spread: 70,
            origin: { y: 0.3 },
            colors: ["#8BD12F", "#FFC83D", "#1A2030", "#7C6CF0"],
          }),
        );
        push(
          i18n.text(p.newBest, { n: formatOneDecimal(i18n.locale, result.plan.stats.multiplier) }),
          "good",
        );
      }
    }
  }, [result]);

  // Remember the plan, and keep the address bar shareable on country pages.
  useEffect(() => {
    if (!ready) return;
    saveLast(settings);
    if (mode !== "page" || (!userChanged.current && !window.location.search)) return;
    const q = toQuery(settings).toString();
    // Localized pages keep their own path; the English pages use the country-year path.
    const path = props.locale ? window.location.pathname : planPath(settings.country, settings.year);
    const url = `${path}${q ? `?${q}` : ""}`;
    if (url !== window.location.pathname + window.location.search) window.history.replaceState(null, "", url);
  }, [settings, ready, mode, props.locale]);

  const shown = result.input;
  const range = leaveYearRange(shown.year, shown.yearStart);
  const months = useMemo(() => leaveYearMonths(shown.year, shown.yearStart), [shown.year, shown.yearStart]);
  const firstMonth = months[0] as { year: number; month: number };
  const lastMonth = months[months.length - 1] as { year: number; month: number };
  const kinds = useMemo(
    () =>
      classifyDays(
        shown,
        result.plan,
        dayNum(firstMonth.year, firstMonth.month, 1),
        dayNum(lastMonth.year, lastMonth.month, daysInMonth(lastMonth.year, lastMonth.month)),
      ),
    [shown, result.plan, firstMonth, lastMonth],
  );
  const holidays = useMemo(() => holidayMap(shown.holidays), [shown.holidays]);

  const country = countryByCode.get(settings.country);
  const sourcePlace = placeName(settings.country, settings.region);
  const place =
    props.localizeRegions && settings.region
      ? regionCopy(settings.country, settings.region, sourcePlace).name
      : i18n.code === "en"
        ? sourcePlace
        : i18n.place(settings.country, sourcePlace);
  const yearLabel = leaveYearLabel(settings.year, settings.yearStart);
  const fileName = `leavemaxxing-${settings.country.toLowerCase()}-${settings.year}`;
  const origin = typeof window !== "undefined" ? window.location.origin : "https://leavemaxxing.com";
  const url = shareUrl(settings, origin, props.sharePaths?.[`${settings.country}/${settings.year}`]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: range is derived from the plan input
  const card = useMemo(() => {
    const stats = result.plan.stats;
    const localized =
      i18n.code === "en"
        ? {}
        : {
            headline: `${i18n.text(i18n.plural(stats.leaveUsed, p.heroLeave), { n: stats.leaveUsed })} ${i18n.plural(stats.leaveUsed, p.heroBecome)}`,
            subhead: i18n.countText(stats.daysOff, p.heroOff),
            months: i18n.monthsShort,
            storyLines: [
              i18n.text(p.breaksWith, {
                n: stats.breaksWithLeave,
                word: i18n.plural(stats.breaksWithLeave, p.breakDay),
              }),
              `${p.longestLabel} ${i18n.count(stats.longest, p.day)}`,
            ],
          };
    return { plan: result.plan, place, flag: country?.flag ?? "", yearLabel, range, ...localized };
  }, [result.plan, place, country?.flag, yearLabel, i18n, p]);

  const usage = (): UsageContext => ({
    country: settings.country,
    year: settings.year,
    locale: i18n.code,
    days: settings.budget,
    page: typeof window === "undefined" ? "planner" : pageKind(window.location.pathname),
  });
  const onDay = useCallback((day: DayNum, rect: DOMRect) => setMenu({ day, rect }), []);
  const openDay = (day: DayNum, rect: DOMRect) => {
    onDay(day, rect);
    const br = result.plan.breaks.find((b) => b.leave > 0 && day >= b.start && day <= b.end);
    if (br) track("break_select", usageProps(usage(), { length: br.length, leave: br.leave }));
  };
  const onDayAction = (day: DayNum, action: DayAction) => {
    track("day_edit", usageProps(usage(), { action }));
    pendingDelta.current = result.plan.stats.daysOff;
    dispatch({ type: "day", day, action });
  };
  const menuKind = menu ? (kinds.get(menu.day) ?? null) : null;
  const menuOff = menu ? holidays.has(menu.day) || !(shown.workWeek[weekdayMon0(menu.day)] ?? true) : false;
  const editable = menu ? menu.day >= range.start && menu.day <= range.end && menu.day >= shown.today : false;
  const loading = input === null || input !== result.input;
  const styleLabel = styleName(settings.style);

  return (
    <div
      className="grid items-start gap-5 lg:grid-cols-[320px_minmax(0,1fr)]"
      // Until the first client update, numbers are the server-rendered ones and appear at once.
      data-booting={ready ? undefined : ""}
    >
      <aside
        aria-label={p.settingsAria}
        className="card hidden p-5 lg:sticky lg:top-4 lg:block lg:max-h-[calc(100dvh-32px)] lg:overflow-y-auto"
      >
        <SettingsPanel
          settings={settings}
          dispatch={dispatch}
          years={years}
          buildYear={buildYear}
          idPrefix="d"
          localizeRegions={props.localizeRegions}
        />
      </aside>

      <div className="flex min-w-0 flex-col gap-5">
        <button
          type="button"
          onClick={() => setDialog("settings")}
          className="card group flex items-center gap-3 border border-line p-4 text-left transition-[transform,border-color] duration-150 ease-[var(--ease-out)] hover:border-lime active:scale-[0.98] lg:hidden"
        >
          <span
            aria-hidden="true"
            className="grid size-11 shrink-0 place-items-center rounded-2xl bg-card-2 text-2xl leading-none"
          >
            {country?.flag ?? "🌍"}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-display text-xl font-extrabold leading-tight">
              {place}, {yearLabel}
            </span>
            <span className="truncate text-sm text-muted">
              {i18n.count(settings.budget, p.leaveDay)},{" "}
              {i18n.code === "en" ? styleLabel.toLowerCase() : styleLabel}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-lime px-3.5 py-2 text-sm font-bold text-lime-ink">
            <SlidersHorizontal size={15} strokeWidth={2.4} /> {p.edit}
          </span>
        </button>

        <HeroCard
          plan={result.plan}
          budget={settings.budget}
          place={place}
          yearLabel={yearLabel}
          range={range}
          today={today}
          country={settings.country}
          trip={
            props.showTravelBooking
              ? featuredTrip(settings.country, result.plan.breaks, today, i18n.code)
              : null
          }
          loading={loading && !loadError}
          onShare={() => {
            track("share_open", usageProps(usage()));
            openDialog("share");
          }}
          onExport={() => {
            track("calendar_export", usageProps(usage(), { format: "open" }));
            openDialog("export");
          }}
          onSave={() => openDialog("save")}
        />

        {loadError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-3xl bg-red-soft px-5 py-4 text-sm font-semibold"
          >
            {loadError}
            <button type="button" className="btn btn-soft" onClick={() => setRetry((r) => r + 1)}>
              {p.tryAgain}
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Legend />
          <span className="hidden text-xs text-muted sm:inline">{p.tapDay}</span>
        </div>

        {ready ? (
          <Calendar
            months={months}
            kinds={kinds}
            breaks={result.plan.breaks}
            holidays={holidays}
            today={shown.today}
            pop={pop}
            sundayFirst={SUNDAY_FIRST.has(settings.country)}
            onDay={openDay}
          />
        ) : (
          <CalendarPlaceholder months={months} />
        )}

        <BreaksList plan={result.plan} today={today} usage={usage()} />
      </div>

      <button
        type="button"
        onClick={() => setDialog("settings")}
        aria-label={p.settingsAria}
        className="fixed bottom-[max(20px,env(safe-area-inset-bottom))] right-[max(20px,env(safe-area-inset-right))] z-30 grid size-16 place-items-center rounded-full bg-lime text-lime-ink shadow-lift transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.94] lg:hidden"
      >
        <SlidersHorizontal size={26} />
      </button>

      <Sheet open={dialog === "settings"} onClose={() => setDialog(null)} title={p.settingsTitle}>
        <SettingsPanel
          settings={settings}
          dispatch={dispatch}
          years={years}
          buildYear={buildYear}
          idPrefix="m"
          localizeRegions={props.localizeRegions}
        />
        <button type="button" className="btn btn-primary" onClick={() => setDialog(null)}>
          {p.showPlan}
        </button>
      </Sheet>
      {opened.has("share") && (
        <Suspense fallback={null}>
          <ShareDialog
            open={dialog === "share"}
            onClose={() => setDialog(null)}
            url={url}
            card={card}
            fileName={fileName}
            usage={usage()}
          />
        </Suspense>
      )}
      {opened.has("export") && (
        <Suspense fallback={null}>
          <ExportDialog
            open={dialog === "export"}
            onClose={() => setDialog(null)}
            plan={result.plan}
            calendarName={`leavemaxxing ${yearLabel}`}
            fileName={fileName}
            usage={usage()}
          />
        </Suspense>
      )}
      {opened.has("save") && (
        <Suspense fallback={null}>
          <SaveDialog
            open={dialog === "save"}
            onClose={() => setDialog(null)}
            defaultName={`${place} ${yearLabel}`}
            onSave={(name) => {
              track("plan_save", usageProps(usage()));
              const saved = addPlan({
                name,
                settings,
                summary: {
                  place,
                  yearLabel,
                  leaveUsed: result.plan.stats.leaveUsed,
                  daysOff: result.plan.stats.daysOff,
                  multiplier: result.plan.stats.multiplier,
                },
              });
              push(saved ? p.savedOk : p.savedFail, saved ? "good" : "warn");
            }}
          />
        </Suspense>
      )}
      <DayMenu
        day={menu?.day ?? null}
        kind={menuKind}
        holidays={menu ? (holidays.get(menu.day) ?? []) : []}
        naturallyOff={menuOff}
        anchor={menu?.rect ?? null}
        editable={editable}
        onAction={onDayAction}
        onClose={() => setMenu(null)}
      />
      <Toasts toasts={toasts} />
    </div>
  );
}
