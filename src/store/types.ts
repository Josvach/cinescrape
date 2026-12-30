/**
 * The whole dataset, as plain JSON on disk.
 *
 * There is no database. For one person tracking two cinema chains the working
 * set is a couple of megabytes, which fits in memory and in a git commit, and
 * dropping Postgres removes the only piece of the stack that needed an account,
 * a password and a paid tier to stay awake.
 *
 * Three files, with different lifetimes:
 *
 *   state.json    the live working set — every screening still on sale, plus
 *                 the recent past waiting to be settled. Rewritten every run.
 *   history.json  permanent per-day, per-film totals. Append-only, small.
 *   live.json     precomputed answers for the dashboard. Derived; disposable.
 */

export type Chain = "cinema_city" | "cinestar" | "golden_apple";

/** `chain:externalId` — stable across runs, unlike an autoincrement id. */
export type Key = string;

export const key = (chain: Chain, externalId: string): Key => `${chain}:${externalId}`;

export type Cinema = {
  chain: Chain;
  name: string;
  city: string | null;
};

export type Hall = {
  cinemaKey: Key;
  name: string | null;
  capacity: number | null;
  /** Cinema City needs this alongside the hall id to fetch a seatplan. */
  seatplanId: string | null;
};

export type Article = {
  title: string;
  url: string;
  source: string;
  publishedAt: string;
  isReview: boolean;
};

export type Rating = {
  /** 0–100. */
  percent: number;
  votes: number;
  /** Which site the number comes from — they do not agree, so it is labelled. */
  source: "csfd" | "tmdb";
  /** Link to the rating's page, when the source has one worth opening. */
  url?: string;
  tmdbId?: number;
  csfdId?: string;
};

export type Film = {
  id: number;
  matchKey: string;
  tightKey: string;
  /**
   * The Czech title normalized on its own.
   *
   * `matchKey` prefers the original title, which is the better join key when
   * both chains publish one. Sources that publish only the Czech title — Golden
   * Apple, the UFD tables — need this to reach the same film.
   */
  czechKey?: string;
  title: string;
  originalTitle: string | null;
  /**
   * `"event"` for things that are not films — concerts, opera and theatre
   * relays, Cirque du Soleil. Cinemas sell them like screenings and they sell
   * out weeks ahead, which is exactly what makes them look like a runaway hit
   * in an attendance ranking. UFD does not count them and neither do we.
   *
   * Absent means an ordinary film.
   */
  kind?: "event";
  /** Press coverage and reviews; refreshed on a much slower beat than occupancy. */
  articles?: Article[];
  rating?: Rating;
  /** ISO instant of the last context refresh. */
  contextAt?: string;
};

export type SettleConfidence = "final" | "partial" | "missed";

export type Settled = {
  sold: number;
  total: number;
  confidence: SettleConfidence;
  /** ISO instant of the reading we settled from, or null when there was none. */
  capturedAt: string | null;
};

export type Screening = {
  chain: Chain;
  filmId: number;
  hallKey: Key;
  /** ISO instant. */
  startsAt: string;
  /** `YYYY-MM-DD` cinema day the admissions belong to. */
  day: string;
  sold: number | null;
  total: number | null;
  /** ISO instant of the last reading. */
  at: string | null;
  /** ISO instant; null once the screening has left the poll queue. */
  nextPollAt: string | null;
  formats: string[];
  lang: string | null;
  soldOut: boolean;
  priceMin: number | null;
  priceMax: number | null;
  /**
   * ISO instant of a reading that found no seat on sale, held back until a
   * second reading confirms it.
   *
   * CineStar returns a seating plan with every seat OCCUPIED while a screening
   * is temporarily off sale, which is indistinguishable from a sold-out house
   * in a single reading. Recording the first one turned an empty Premium hall
   * into 138/138. Cleared as soon as a seat is on sale again.
   */
  fullSeenAt?: string;
  settled?: Settled;
};

/**
 * One hourly bucket of measured sales.
 *
 * Only deltas are stored, never running totals — a bucket says "this many
 * tickets were sold during this hour", which is what the ramp chart integrates.
 * Storing cumulative values instead would double-count the moment a screening
 * is added or removed from the window.
 */
export type RampBucket = {
  /** `YYYY-MM-DDTHH`, in UTC. */
  at: string;
  /** Tickets sold in this hour, keyed by film id. */
  byFilm: Record<string, number>;
};

export type State = {
  version: 1;
  updatedAt: string;
  cinemas: Record<Key, Cinema>;
  halls: Record<Key, Hall>;
  films: Film[];
  /** Per-chain external id → film id. */
  filmAliases: Record<Key, number>;
  /**
   * CineStar `TitleId` → our film id.
   *
   * The programme pages give every screening a TitleId but never a title, so
   * one `event/get` is needed to name each one. Remembering the answer turns
   * that into one lookup per film version rather than one per screening —
   * roughly 80 requests instead of 2400.
   */
  cineStarTitles: Record<string, number>;
  screenings: Record<Key, Screening>;
  ramp: RampBucket[];
  nextFilmId: number;
  /** Last reading of each hand-listed preview; see `ingest/previews.ts`. */
  previews?: Record<string, { sold: number; total: number; at: string; nextPollAt: string | null }>;
};

export type HistoryDay = {
  /** Film id → totals for that cinema day. */
  films: Record<string, { sold: number; capacity: number; screenings: number; gross: number }>;
  /** How many of the day's screenings we actually measured in time. */
  coverage: { total: number; final: number; partial: number; missed: number };
};

/** One film's line in one UFD weekly report. */
export type UfdEntry = {
  rank: number;
  title: string;
  distributor: string;
  /** ISO-ish country code as UFD writes it: `CZE`, `USA`, `GBR`. */
  country?: string;
  weekOfRun: number;
  cinemas: number;
  weekendAdmissions: number;
  weekendGross: number;
  totalAdmissions: number;
  totalGross: number;
  /** Our film id, when the title could be matched to something we track. */
  filmId?: number;
};

export type UfdWeekRecord = {
  year: number;
  week: number;
  /** `YYYY-MM-DD`, the Thursday the weekend opened on. */
  weekendFrom: string;
  entries: UfdEntry[];
};

export type History = {
  version: 1;
  /** `YYYY-MM-DD` → totals. */
  days: Record<string, HistoryDay>;
  /** Film id → display metadata, so history stays readable on its own. */
  films: Record<string, { title: string; originalTitle: string | null }>;
  /**
   * Official weekly results, keyed `YYYY-Www`.
   *
   * Authoritative for everything up to the last published Monday: national
   * rather than our two-chain sample, and the figure the industry quotes. The
   * scraping covers the days since.
   */
  ufd?: Record<string, UfdWeekRecord>;
  /**
   * UFD's annual top 50, keyed by year.
   *
   * The weekly tables only show a top 20, so a film that slips out of the
   * ranking while still playing stops being reported and its largest weekly
   * figure understates the run. The annual files carry lifetime totals for the
   * top 50 of each year and close that gap.
   */
  ufdAnnual?: Record<string, UfdAnnualRecord>;
  /** ISO instant of the last successful UFD refresh. */
  ufdCheckedAt?: string;
  /**
   * The forecast made for each film at each weekly vintage, kept so the model
   * can be judged against what actually happened.
   *
   * Keyed by film id; one entry per UFD weekend the estimate was based on. The
   * UFD-only part of a past forecast can always be recomputed from the weekly
   * archive, but the live planned-screen signal that fed it cannot — the
   * schedule it read is gone by next week — so it is written down here as it
   * was, ready for a later accuracy review.
   */
  forecasts?: Record<string, ForecastSnapshot[]>;
};

export type ForecastSnapshot = {
  /** `YYYY-MM-DD` of the UFD weekend the forecast was based on. */
  asOf: string;
  /** Week of run at that point. */
  weeks: number;
  /** What we predicted the film would finish on. */
  predicted: number;
  low: number;
  high: number;
  /** The live planned-screen deviation applied, if any — not reconstructable later. */
  screenTrend?: number;
  /** ISO instant the snapshot was recorded. */
  at: string;
};

export type UfdAnnualEntry = {
  rank: number;
  title: string;
  originalTitle: string;
  distributor: string;
  premiere: string | null;
  /** Totals for the film's whole life, not just that calendar year. */
  admissions: number;
  gross: number;
  screenings: number;
};

export type UfdAnnualRecord = { year: number; entries: UfdAnnualEntry[] };

export function emptyState(): State {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    cinemas: {},
    halls: {},
    films: [],
    filmAliases: {},
    cineStarTitles: {},
    screenings: {},
    ramp: [],
    nextFilmId: 1,
  };
}

export function emptyHistory(): History {
  return { version: 1, days: {}, films: {} };
}
