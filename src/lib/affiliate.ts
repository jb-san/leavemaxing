/**
 * "Plan this break" travel links: every affiliate setting lives in this module. See docs/affiliate.md.
 *
 * A link only carries affiliate tracking when its partner is `enabled` and we have a link format for
 * that partner that we could confirm. Anything else is the plain partner search URL, which still works.
 *
 * Everything here is pure: no DOM, no fetches, no Date objects in local time.
 */
import { type DayNum, parts } from "./dates";
import type { Break } from "./planner/types";

/** Travelpayouts marker (partner ID). PUBLIC_TP_MARKER at build time overrides it; empty turns tracking off. */
export const TP_MARKER: string = (
  (import.meta.env.PUBLIC_TP_MARKER as string | undefined) ?? "811075"
).trim();

/** Travelpayouts project ID (`trs`), used on tp.media links. */
export const TP_TRS = "606096";

export type Partner = "aviasales" | "kiwi" | "booking" | "getyourguide" | "economybookings";
export type TripKind = "flights" | "stays" | "things" | "cars";

export interface PartnerConfig {
  /** Program connected in Travelpayouts. Flip to false to send plain links. */
  enabled: boolean;
  /**
   * Travelpayouts program ID (`p` of a tp.media link). When set, enabled links are wrapped as
   * `https://tp.media/r?marker=…&trs=…&p=…&u=…`. Leave empty until confirmed: a wrong ID breaks
   * attribution, so an empty one falls back to the partner's own marker format or a plain link.
   */
  program: string;
}

/**
 * Link formats were checked against Travelpayouts' own documentation; see
 * docs/affiliate.md. TODO for every `program: ""`: the tp.media program ID (`p`) isn't published, so
 * confirm it in the dashboard (Links > Create link, the long link shows `p=`) before filling it in.
 */
export const PARTNERS: Record<Partner, PartnerConfig> = {
  // Connected. Travelpayouts' documented Kiwi.com deep-link wrapper (c111.travelpayouts.com).
  kiwi: { enabled: true, program: "" },
  // Connected. Aviasales' own `?marker=` parameter.
  aviasales: { enabled: true, program: "" },
  // Connected. Travelpayouts' public EconomyBookings link generator uses c10.travelpayouts.com.
  economybookings: { enabled: true, program: "" },
  // Pending approval.
  booking: { enabled: false, program: "" },
  // Locked.
  getyourguide: { enabled: false, program: "" },
};

/** Travelpayouts' Kiwi.com custom-link promo, from the "Kiwi.com affiliate links" help article. */
export const KIWI_PROMO_ID = "3791";
export const ECONOMYBOOKINGS_PROMO_ID = "2018";

/**
 * Which partner the Flights button uses. Kiwi.com searches from the country's origin to "anywhere"
 * with full dates; Aviasales searches the country's popular destination. Both are tracked.
 */
export const FLIGHTS_PARTNER: "kiwi" | "aviasales" = "kiwi";

/**
 * How many upcoming breaks get the full "Plan this break" row. Later breaks get one compact link (to
 * their first partner), which keeps the list cheap to lay out and hydrate on phones.
 */
export const FULL_TRIP_ROWS = 5;

/**
 * Airlines sell seats about 330 days ahead (and Aviasales' `DDMM` dates carry no year: it picks the
 * next matching date), so breaks further out than this get no Flights button.
 */
export const FLIGHT_WINDOW_DAYS = 330;

/**
 * Where a break's links point for one country.
 * `city`: where Stays and Things to do search, also the Car rental fallback (English name).
 * `air`: IATA city codes `[origin, destination]`, e.g. `["STO", "BCN"]`. Kiwi.com flies from the
 * origin to anywhere; Aviasales from the origin to the destination. Without `air`, no Flights.
 * `carAirport`: IATA airport code for the preselected Car rental pickup.
 */
export interface Destination {
  city: string;
  air?: readonly [string, string];
  carAirport?: string;
}

/**
 * Per-country defaults. Origin is the capital or main hub; the flight destination is a popular
 * trip from there. Countries missing here use the country name for Stays and Things to do (both
 * partners search countries too) and get no Flights or Car rental button.
 */
export const DESTINATIONS: Record<string, Destination> = {
  AT: { city: "Vienna", air: ["VIE", "BCN"], carAirport: "VIE" },
  AU: { city: "Sydney", air: ["SYD", "DPS"], carAirport: "SYD" },
  BE: { city: "Brussels", air: ["BRU", "BCN"], carAirport: "BRU" },
  BG: { city: "Sofia", air: ["SOF", "LON"], carAirport: "SOF" },
  CA: { city: "Toronto", air: ["YTO", "LON"], carAirport: "YYZ" },
  CH: { city: "Zurich", air: ["ZRH", "LIS"], carAirport: "ZRH" },
  CY: { city: "Paphos", air: ["LCA", "ATH"], carAirport: "PFO" },
  CZ: { city: "Prague", air: ["PRG", "BCN"], carAirport: "PRG" },
  DE: { city: "Berlin", air: ["BER", "PMI"], carAirport: "BER" },
  DK: { city: "Copenhagen", air: ["CPH", "BCN"], carAirport: "CPH" },
  EE: { city: "Tallinn", air: ["TLL", "BCN"], carAirport: "TLL" },
  ES: { city: "Barcelona", air: ["MAD", "LON"], carAirport: "BCN" },
  FI: { city: "Helsinki", air: ["HEL", "AGP"], carAirport: "HEL" },
  FR: { city: "Paris", air: ["PAR", "LIS"], carAirport: "CDG" },
  GB: { city: "London", air: ["LON", "BCN"], carAirport: "LHR" },
  GR: { city: "Athens", air: ["ATH", "LON"], carAirport: "ATH" },
  HR: { city: "Split", air: ["ZAG", "LON"], carAirport: "SPU" },
  HU: { city: "Budapest", air: ["BUD", "LON"], carAirport: "BUD" },
  IE: { city: "Dublin", air: ["DUB", "BCN"], carAirport: "DUB" },
  IS: { city: "Reykjavik", air: ["REK", "LON"], carAirport: "KEF" },
  IT: { city: "Rome", air: ["ROM", "LON"], carAirport: "FCO" },
  JP: { city: "Tokyo", air: ["TYO", "SEL"], carAirport: "HND" },
  LT: { city: "Vilnius", air: ["VNO", "LON"], carAirport: "VNO" },
  LU: { city: "Luxembourg", air: ["LUX", "LIS"], carAirport: "LUX" },
  LV: { city: "Riga", air: ["RIX", "LON"], carAirport: "RIX" },
  MT: { city: "Valletta", air: ["MLA", "LON"], carAirport: "MLA" },
  NL: { city: "Amsterdam", air: ["AMS", "BCN"], carAirport: "AMS" },
  NO: { city: "Oslo", air: ["OSL", "ALC"], carAirport: "OSL" },
  NZ: { city: "Auckland", air: ["AKL", "SYD"], carAirport: "AKL" },
  PL: { city: "Kraków", air: ["WAW", "LON"], carAirport: "KRK" },
  PT: { city: "Lisbon", air: ["LIS", "PAR"], carAirport: "LIS" },
  RO: { city: "Bucharest", air: ["BUH", "LON"], carAirport: "OTP" },
  SE: { city: "Stockholm", air: ["STO", "BCN"], carAirport: "ARN" },
  SI: { city: "Ljubljana", air: ["LJU", "LON"], carAirport: "LJU" },
  SK: { city: "Bratislava", air: ["BTS", "LON"], carAirport: "BTS" },
  // No civil flights from Ukraine while its airspace is closed, so no Flights button.
  UA: { city: "Lviv" },
  US: { city: "New York", air: ["NYC", "LON"], carAirport: "JFK" },
};

/** `YYYY-MM-DD` from the UTC calendar parts, so the time zone never shifts the date. */
export function isoDay(day: DayNum): string {
  const { year, month, day: d } = parts(day);
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** `DDMM` for Aviasales search paths. */
export function ddmm(day: DayNum): string {
  const { month, day: d } = parts(day);
  return `${String(d).padStart(2, "0")}${String(month).padStart(2, "0")}`;
}

/**
 * Trip dates for a break from its first to its last day off.
 * You leave on the first day off and come home on the last one, so check-out is the last day off
 * (nights = length - 1). A one-day break would give zero nights, so it checks out the next day.
 */
export function tripDates(start: DayNum, end: DayNum): { from: string; to: string; checkout: string } {
  return { from: isoDay(start), to: isoDay(end), checkout: isoDay(end > start ? end : start + 1) };
}

/**
 * Aviasales results page: `ORIGIN DDMM DEST DDMM` then the passenger count, e.g. `STO0112BCN08121`
 * is Stockholm to Barcelona, 1 Dec back 8 Dec, one adult. Aviasales infers the year (the next
 * matching date), which is right for a break that hasn't started.
 */
export function aviasalesUrl(origin: string, dest: string, depart: DayNum, back: DayNum, adults = 1): string {
  const code = (iata: string) => encodeURIComponent(iata.toUpperCase());
  return `https://www.aviasales.com/search/${code(origin)}${ddmm(depart)}${code(dest)}${ddmm(back)}${adults}`;
}

/**
 * Kiwi.com deep link (the only Kiwi links Travelpayouts credits). `to` is an IATA code or `anywhere`.
 * Dates are `YYYY-MM-DD`.
 */
export function kiwiUrl(from: string, to: string, departure: string, back: string): string {
  const q = new URLSearchParams({ from, to, departure, return: back });
  return `https://www.kiwi.com/deep?${q}`;
}

export function bookingUrl(city: string, checkin: string, checkout: string): string {
  const q = new URLSearchParams({
    ss: city,
    checkin,
    checkout,
    group_adults: "2",
    no_rooms: "1",
    group_children: "0",
  });
  return `https://www.booking.com/searchresults.html?${q}`;
}

export function getYourGuideUrl(query: string, dateFrom: string, dateTo: string): string {
  const q = new URLSearchParams({ q: query, date_from: dateFrom, date_to: dateTo });
  return `https://www.getyourguide.com/s/?${q}`;
}

const ECONOMYBOOKINGS_LANGUAGES = new Set(
  "cs da de ee el en es fi fr id it ja ko lt lv ms nl no pl pt ro ru sr sv th tr zh".split(" "),
);
const ECONOMYBOOKINGS_LANGUAGE_ALIASES: Record<string, string> = { et: "ee", nb: "no" };

/** Preselect a pickup airport, prefill a city, or open the form for the visitor to pick a location. */
export function economyBookingsUrl(city?: string, airport?: string, lang?: string): string {
  const language = lang?.toLowerCase().split("-")[0] ?? "en";
  const mapped = ECONOMYBOOKINGS_LANGUAGE_ALIASES[language] ?? language;
  const path = ECONOMYBOOKINGS_LANGUAGES.has(mapped) ? mapped : "en";
  const url = `https://www.economybookings.com/${path}`;
  if (airport) return `${url}?${new URLSearchParams({ idpickval: airport.toLowerCase() })}`;
  if (city) return `${url}?${new URLSearchParams({ idpick: city })}`;
  return url;
}

export interface AffiliateOptions {
  marker?: string;
  subId?: string;
  trs?: string;
  partners?: Record<Partner, PartnerConfig>;
}

/**
 * Add affiliate tracking to a partner URL, in order of preference:
 * 1. a Travelpayouts tp.media redirect, when the partner has a program ID;
 * 2. the partner's published custom link or Aviasales' `marker` parameter;
 * 3. otherwise the URL unchanged.
 * Disabled partners and an empty marker always get the URL unchanged.
 */
export function affiliateUrl(url: string, partner: Partner, options: AffiliateOptions = {}): string {
  const { marker = TP_MARKER, trs = TP_TRS, partners = PARTNERS } = options;
  const config = partners[partner];
  if (!marker || !config.enabled) return url;
  const subId = options.subId
    ?.toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 64)
    .replace(/_$/, "");
  const trackingMarker = subId ? `${marker}.${subId}` : marker;
  if (config.program) {
    const project = trs ? `&trs=${encodeURIComponent(trs)}` : "";
    return `https://tp.media/r?marker=${encodeURIComponent(trackingMarker)}${project}&p=${encodeURIComponent(config.program)}&u=${encodeURIComponent(url)}`;
  }
  if (partner === "kiwi" || partner === "economybookings") {
    const [host, promo] = partner === "kiwi" ? ["c111", KIWI_PROMO_ID] : ["c10", ECONOMYBOOKINGS_PROMO_ID];
    return `https://${host}.travelpayouts.com/click?shmarker=${encodeURIComponent(trackingMarker)}&promo_id=${promo}&source_type=customlink&type=click&custom_url=${encodeURIComponent(url)}`;
  }
  if (partner === "aviasales") {
    const link = new URL(url);
    link.searchParams.set("marker", trackingMarker);
    return link.href;
  }
  return url;
}

export interface TripLink {
  kind: TripKind;
  partner: Partner;
  href: string;
}

export interface TripOptions extends AffiliateOptions {
  /** Used for Stays and Things to do when the country has no entry, usually the country's name. */
  fallbackCity?: string;
  /** Planner UI locale, used for the rental search. */
  lang?: string;
  flights?: "kiwi" | "aviasales";
  /** Today, to leave out Flights for breaks beyond FLIGHT_WINDOW_DAYS. Omit to always offer Flights. */
  today?: DayNum;
}

/**
 * Links for one break, in display order: Flights, Stays, Things to do, Car rental. A button whose
 * destination is unknown is left out rather than pointing at a broken search.
 */
export function tripLinks(
  country: string,
  start: DayNum,
  end: DayNum,
  options: TripOptions = {},
): TripLink[] {
  const dest = DESTINATIONS[country.toUpperCase()];
  const city = dest?.city ?? options.fallbackCity?.trim();
  const dates = tripDates(start, end);
  const links: TripLink[] = [];
  const add = (kind: TripKind, partner: Partner, url: string) =>
    links.push({ kind, partner, href: affiliateUrl(url, partner, options) });

  const air =
    options.today === undefined || start - options.today <= FLIGHT_WINDOW_DAYS ? dest?.air : undefined;
  if (air) {
    if ((options.flights ?? FLIGHTS_PARTNER) === "kiwi") {
      add("flights", "kiwi", kiwiUrl(air[0], "anywhere", dates.from, dates.to));
    } else {
      add("flights", "aviasales", aviasalesUrl(air[0], air[1], start, end));
    }
  }
  if (city) {
    add("stays", "booking", bookingUrl(city, dates.from, dates.checkout));
    add("things", "getyourguide", getYourGuideUrl(city, dates.from, dates.to));
  }
  // Only real cities: a country name isn't a pickup location.
  if (dest) add("cars", "economybookings", economyBookingsUrl(dest.city, dest.carAirport, options.lang));
  return links;
}

export interface FeaturedTrip {
  break: Break;
  link: TripLink;
}

/** Use the next unstarted break from the planner's chronological list. */
export function featuredTrip(
  country: string,
  breaks: readonly Break[],
  today: DayNum,
  lang?: string,
): FeaturedTrip | null {
  const next = breaks.find((b) => b.start >= today);
  if (!next) return null;

  const options = { today, lang, subId: `hero_${country.toLowerCase()}` };
  const links = tripLinks(country, next.start, next.end, options);
  const flight = links.find((link) => link.kind === "flights" && PARTNERS[link.partner].enabled);
  if (flight) return { break: next, link: flight };
  if (!PARTNERS.economybookings.enabled) return null;

  // Travelers without a configured pickup city can enter their own at EconomyBookings.
  const car = links.find((link) => link.kind === "cars") ?? {
    kind: "cars",
    partner: "economybookings",
    href: affiliateUrl(economyBookingsUrl(undefined, undefined, lang), "economybookings", options),
  };
  return { break: next, link: car };
}

/**
 * One partner search for an article (the travel guides), with the same partners, `enabled` flags and
 * tracking formats as the "Plan this break" row. Flights always use Kiwi.com, because a guide link
 * usually searches from a city to `anywhere` (or a named airport) on fixed dates, which is what
 * Kiwi.com's deep link does. Dates are `YYYY-MM-DD`.
 */
export type GuideLinkSpec =
  | { kind: "flights"; from: string; to: string; departure: string; back: string }
  | { kind: "stays"; city: string; checkin: string; checkout: string }
  | { kind: "things"; query: string; from: string; to: string };

export function guideLink(spec: GuideLinkSpec, options: AffiliateOptions = {}): TripLink {
  if (spec.kind === "flights") {
    const url = kiwiUrl(
      spec.from.toUpperCase(),
      spec.to === "anywhere" ? "anywhere" : spec.to.toUpperCase(),
      spec.departure,
      spec.back,
    );
    return { kind: "flights", partner: "kiwi", href: affiliateUrl(url, "kiwi", options) };
  }
  if (spec.kind === "stays") {
    return {
      kind: "stays",
      partner: "booking",
      href: affiliateUrl(bookingUrl(spec.city, spec.checkin, spec.checkout), "booking", options),
    };
  }
  return {
    kind: "things",
    partner: "getyourguide",
    href: affiliateUrl(getYourGuideUrl(spec.query, spec.from, spec.to), "getyourguide", options),
  };
}
