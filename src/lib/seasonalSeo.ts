import { type LocaleConfig, locales, replaceTokens, UKRAINE_MARTIAL_LAW_NOTICE } from "~/data/locales";
import { formatDayMonthLocale, formatOneDecimal, formatRangeLocale, pluralCategory } from "~/i18n/format";
import { type BridgeCluster, type BridgeFacts, findBridgeFacts } from "./bridgeFacts";
import { BUILD_DATE, formatBuildDate } from "./buildDate";
import { fromIso } from "./dates";
import type { HolidayFile } from "./holidays";
import type { Break } from "./planner/types";
import { regionCopy } from "./regionLabels";
import {
  type Forms,
  type SeasonalCopy,
  type SeasonalPhrases,
  seasonalCopy,
  seasonalPhrases,
} from "./seasonalCopy";

/** Locative used after the year in titles, descriptions, and questions. */
export const NATIONAL_WHERE: Record<string, string> = {
  "sv-SE": "i Sverige",
  "de-DE": "in Deutschland",
  "de-AT": "in Österreich",
  "de-CH": "in der Schweiz",
  "nb-NO": "i Norge",
  "da-DK": "i Danmark",
  "fi-FI": "Suomessa",
  "pl-PL": "w Polsce",
  "nl-NL": "in Nederland",
  "nl-BE": "in België",
  "fr-FR": "en France",
  "fr-BE": "en Belgique",
  "fr-LU": "au Luxembourg",
  "es-ES": "en España",
  "it-IT": "in Italia",
  "pt-PT": "em Portugal",
  "cs-CZ": "v Česku",
  "uk-UA": "в Україні",
};

export interface FaqItem {
  question: string;
  answer: string;
}

/** The FAQ displayed on a localized planner page, also passed to its structured data. */
export function localizedPageFaq(locale: LocaleConfig, computed: FaqItem[], nationalYear?: number): FaqItem[] {
  const yearFaq = nationalYear === undefined ? [] : (locale.yearFaq?.[nationalYear] ?? []);
  return [...computed, ...locale.translations.faq, ...yearFaq];
}

export interface SeasonalText {
  title: string;
  description: string;
  /** Answer-first sentences, from the same numbers as `faq`. Pages print them as one paragraph. */
  intro: string[];
  /** "Last updated 24 November 2026". `updatedOn` is the date part, `updatedDate` its ISO form. */
  updatedLabel: string;
  updatedOn: string;
  /** Also the page's dateModified, so the visible date and the structured data agree. */
  updatedDate: string;
  faq: FaqItem[];
}

export function copyFor(code: string): SeasonalCopy {
  const copy = seasonalCopy[code];
  if (!copy) throw new Error(`No seasonal copy for ${code}`);
  return copy;
}

export function searchPhrase(code: string): string {
  return copyFor(code).phrase;
}

export function whereFor(localeCode: string, regionLabel: string | null): string {
  if (!regionLabel) {
    const where = NATIONAL_WHERE[localeCode];
    if (!where) throw new Error(`No locative for ${localeCode}`);
    return where;
  }
  if (localeCode === "de-CH") return `im ${regionLabel}`;
  if (localeCode === "es-ES") return `en ${regionLabel}`;
  if (localeCode === "de-DE" && regionLabel === "Saarland") return "im Saarland";
  return `in ${regionLabel}`;
}

/** Place name that reads correctly inside a locative, for example "Kanton Zürich" or "Madrid". */
export function regionPlace(country: string, code: string, sourceName: string): string {
  const copy = regionCopy(country, code, sourceName);
  if (country === "CH") return `Kanton ${copy.name}`;
  if (country === "ES") return copy.h1Region;
  return copy.name;
}

export function bridgePath(
  locale: { code: string; slug: string },
  year: number,
  regionSlug?: string,
): string {
  const base = `/${locale.code.toLowerCase()}/${locale.slug}-${year}/`;
  return regionSlug ? `${base}${regionSlug}/` : base;
}

export function bridgeLinkLabel(localeCode: string, year: number): string {
  return `${searchPhrase(localeCode)} ${year}`;
}

/** Drop a trailing clause when a regional or country name would push the title past 60 characters. */
export function fitTitle(title: string, max = 60): string {
  if (title.length <= max) return title;
  const head = title.split(":")[0]?.trim();
  if (head && head.length <= max && head.length >= 12) return head;
  return title;
}

export function longestFromBreaks(
  breaks: Break[],
): { leave: number; length: number; start: number; end: number } | null {
  let best: Break | null = null;
  for (const item of breaks) {
    if (item.leave <= 0) continue;
    if (!best || item.length > best.length || (item.length === best.length && item.leave < best.leave))
      best = item;
  }
  if (!best) return null;
  return { leave: best.leave, length: best.length, start: best.start, end: best.end };
}

function fill(template: string, tokens: Record<string, string | number>): string {
  const out = replaceTokens(template, tokens);
  const leftover = out.match(/\{[a-zA-Z]+\}/);
  if (leftover) throw new Error(`Unreplaced token ${leftover[0]} in: ${out}`);
  return out;
}

function phrasesFor(code: string): SeasonalPhrases {
  const phrases = seasonalPhrases[code];
  if (!phrases) throw new Error(`No seasonal phrases for ${code}`);
  return phrases;
}

/** The phrase for `n`, chosen with this locale's plural category rather than another count in the sentence. */
function countPhrase(locale: string, n: number, forms: Forms): string {
  const cat = pluralCategory(locale, n);
  const template = cat === "one" ? forms.one : cat === "few" && forms.few ? forms.few : forms.many;
  return fill(template, { n });
}

const UKRAINE_FAQ: Record<string, FaqItem> = {
  en: {
    question: "Are public holidays days off in Ukraine right now?",
    answer: UKRAINE_MARTIAL_LAW_NOTICE,
  },
  "uk-UA": {
    question: "Чи є державні свята вихідними зараз?",
    answer: locales["uk-UA"]?.translations.notice ?? "",
  },
};

function formText(locale: string, n: number, forms: Forms, tokens: Record<string, string | number>): string {
  const cat = pluralCategory(locale, n);
  const template = cat === "one" ? forms.one : cat === "few" && forms.few ? forms.few : forms.many;
  return fill(template, tokens);
}

function joinNames(names: string[], and: string): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} ${and} ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} ${and} ${names[names.length - 1]}`;
}

function whenLabel(cluster: BridgeCluster, uiLocale: string): string {
  const start = fromIso(cluster.days[0] ?? "");
  const end = fromIso(cluster.days[cluster.days.length - 1] ?? "");
  return cluster.days.length === 1
    ? formatDayMonthLocale(uiLocale, start)
    : formatRangeLocale(uiLocale, start, end);
}

/** The visible "last updated" line and its ISO date, both from the build date. */
function updated(
  copy: SeasonalCopy,
  uiLocale: string,
): Pick<SeasonalText, "updatedLabel" | "updatedOn" | "updatedDate"> {
  const updatedOn = formatBuildDate(uiLocale, BUILD_DATE);
  return { updatedLabel: fill(copy.updated, { date: updatedOn }), updatedOn, updatedDate: BUILD_DATE };
}

export function seasonalText(input: {
  localeCode: string;
  year: number;
  where: string;
  regional: boolean;
  facts: BridgeFacts;
  budget: number;
  daysOff: number;
  multiplier: number;
  longest: { leave: number; length: number; start: number; end: number } | null;
  uiLocale: string;
  /** Shorten titles that name a long country. Localized national titles stay as written. */
  fit?: boolean;
}): SeasonalText {
  const copy = copyFor(input.localeCode);
  const phrases = phrasesFor(input.localeCode);
  const count = copy.countKind === "bridges" ? input.facts.bridges : input.facts.days;
  const base = {
    year: input.year,
    where: input.where,
    count,
    budget: input.budget,
    leave: input.budget,
    total: input.daysOff,
    totalOff: countPhrase(input.uiLocale, input.daysOff, phrases.offPhrase),
    multiplier: formatOneDecimal(input.uiLocale, input.multiplier),
  };
  const best = input.facts.best;
  const bestTokens = best
    ? {
        ...base,
        leave: best.leave,
        lengthOff: countPhrase(input.uiLocale, best.length, phrases.lengthOff),
        when: whenLabel(best, input.uiLocale),
        holiday: joinNames(best.holidays, copy.and),
        range: formatRangeLocale(input.uiLocale, best.start, best.end),
      }
    : base;
  const longestTokens = input.longest
    ? {
        ...base,
        leave: input.longest.leave,
        lengthOff: countPhrase(input.uiLocale, input.longest.length, phrases.lengthOff),
        lengthSpan: countPhrase(input.uiLocale, input.longest.length, phrases.spanPhrase),
        range: formatRangeLocale(input.uiLocale, input.longest.start, input.longest.end),
      }
    : base;

  const intro = [
    count === 0 ? fill(copy.introNone, base) : formText(input.uiLocale, count, copy.introCount, base),
    ...(best ? [formText(input.uiLocale, best.leave, copy.introBest, bestTokens)] : []),
    fill(copy.introBudget, base),
  ];

  const rawTitle = fill(input.regional ? copy.regionTitle : copy.title, {
    year: input.year,
    where: input.where,
  });
  const title = input.fit || input.regional ? fitTitle(rawTitle) : rawTitle;

  return {
    title,
    description: formText(input.uiLocale, count, copy.description, base),
    intro,
    ...updated(copy, input.uiLocale),
    faq: [
      {
        question: fill(copy.qCount, base),
        answer:
          count === 0 ? fill(copy.aCountNone, base) : formText(input.uiLocale, count, copy.aCount, base),
      },
      {
        question: fill(copy.qBest, base),
        answer: best
          ? formText(input.uiLocale, best.leave, copy.aBest, bestTokens)
          : fill(copy.aBestNone, base),
      },
      {
        question: fill(copy.qLongest, base),
        answer: input.longest
          ? formText(input.uiLocale, input.longest.leave, copy.aLongest, longestTokens)
          : fill(copy.aLongestNone, base),
      },
      {
        question: fill(copy.qBudget, base),
        answer: fill(copy.aBudget, base),
      },
    ],
  };
}

export function localizedSeasonal(input: {
  localeCode: string;
  year: number;
  where: string;
  regional: boolean;
  file: HolidayFile;
  country: string;
  region: string | null;
  budget: number;
  daysOff: number;
  multiplier: number;
  breaks: Break[];
  uiLocale: string;
  fit?: boolean;
}): SeasonalText {
  const text = seasonalText({
    ...input,
    facts: findBridgeFacts(input.file, input.country, input.region, input.localeCode),
    longest: longestFromBreaks(input.breaks),
  });
  const martial = input.country === "UA" ? UKRAINE_FAQ[input.localeCode] : undefined;
  if (!martial?.answer) return text;
  return { ...text, faq: [...text.faq, martial] };
}

export function englishCountryTitle(place: string, year: number): string {
  return fitTitle(fill(copyFor("en").title, { year, where: `in ${place}` }));
}

export function bestPageText(input: {
  localeCode: string;
  year: number;
  where: string;
  place: string;
  countries: number;
  days: number;
  off: number;
  topName: string;
  topOff: number;
  isTop: boolean;
  uiLocale: string;
  /** False when this country is left out of the ranking. Ukraine is. */
  ranked?: boolean;
  /** Shown in place of a days-off claim when the country is unranked. */
  notice?: string;
}): Pick<SeasonalText, "title" | "description" | "intro" | "updatedLabel" | "updatedOn" | "updatedDate"> {
  const copy = copyFor(input.localeCode);
  const phrases = phrasesFor(input.localeCode);
  const tokens = {
    year: input.year,
    where: input.where,
    place: input.place,
    countries: input.countries,
    days: input.days,
    off: input.off,
    topName: input.topName,
    topOff: input.topOff,
    offPhrase: countPhrase(input.uiLocale, input.off, phrases.offPhrase),
    withOff: countPhrase(input.uiLocale, input.topOff, phrases.withOffPhrase),
  };
  const stamp = updated(copy, input.uiLocale);
  if (input.ranked === false) {
    return {
      title: fill(copy.bestTitle, tokens),
      description: fill(copy.bestUnrankedDescription ?? copy.bestDescription, tokens),
      intro: [input.notice, fill(copy.bestFollow, tokens), fill(copy.bestMethod, tokens)].filter(
        (item): item is string => Boolean(item),
      ),
      ...stamp,
    };
  }
  const intro = input.isTop
    ? [fill(copy.bestLeadTop, tokens), fill(copy.bestMethod, tokens)]
    : [fill(copy.bestLead, tokens), fill(copy.bestFollow, tokens), fill(copy.bestMethod, tokens)];
  return {
    title: fill(copy.bestTitle, tokens),
    description: fill(copy.bestDescription, tokens),
    intro,
    ...stamp,
  };
}

export function pageJsonLd(input: {
  title: string;
  description: string;
  url: string;
  inLanguage: string;
  applicationName?: string;
  breadcrumbs?: Array<{ name: string; item: string }>;
  faq?: FaqItem[];
  dateModified?: string;
}): Record<string, unknown> {
  const graph: Record<string, unknown>[] = [
    {
      "@type": "WebPage",
      name: input.title,
      description: input.description,
      url: input.url,
      inLanguage: input.inLanguage,
      ...(input.dateModified ? { dateModified: input.dateModified } : {}),
    },
  ];
  if (input.applicationName) {
    graph.push({
      "@type": "WebApplication",
      name: input.applicationName,
      url: input.url,
      applicationCategory: "LifestyleApplication",
      operatingSystem: "Any",
      inLanguage: input.inLanguage,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    });
  }
  if (input.breadcrumbs && input.breadcrumbs.length > 0) {
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: input.breadcrumbs.map((crumb, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: crumb.name,
        item: crumb.item,
      })),
    });
  }
  if (input.faq && input.faq.length > 0) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: input.faq.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer },
      })),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

/**
 * AboutPage for the about pages. It names the site and its organization only: no people, and no
 * sameAs profiles.
 */
export function aboutJsonLd(input: {
  title: string;
  description: string;
  url: string;
  inLanguage: string;
  siteUrl: string;
  siteName: string;
}): Record<string, unknown> {
  const site = input.siteUrl.replace(/\/$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    name: input.title,
    description: input.description,
    url: input.url,
    inLanguage: input.inLanguage,
    isPartOf: { "@type": "WebSite", name: input.siteName, url: `${site}/` },
    about: {
      "@type": "Organization",
      name: input.siteName,
      url: `${site}/`,
      logo: `${site}/apple-touch-icon.png`,
    },
  };
}
