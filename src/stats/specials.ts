/**
 * Previews and one-off screenings, hall by hall.
 *
 * A delegation preview in four halls disappears in every other view: it is
 * weeks away, so the week does not reach it, and next to a wide release its few
 * hundred seats round to nothing. Yet it is the one case where the individual
 * hall *is* the interesting number, and where there are few enough of them to
 * list every single one.
 *
 * Neither chain flags such a screening, so it is recognised by its shape: a
 * handful of screenings on a handful of days, with no run around them.
 */

import type { History, Screening, State } from "@/store/types";

export type SpecialKind = "preview" | "special";

export type SpecialGroup = { filmId: number; kind: SpecialKind; screenings: Screening[] };

/** Beyond this it is a release, and a list of halls stops being readable. */
const MAX_SCREENINGS = 15;
/** A small film playing one hall every day is a run, not an occasion. */
const MAX_DAYS = 3;

/** What counts as a film going wide, as opposed to one more preview day. */
const WIDE_SCREENINGS = 20;
const WIDE_JUMP = 4;

const PREVIEW_TITLE = /předpremiér/i;

/**
 * Stage relays that Cinema City sells with no marking at all. CineStar's own
 * "Alternativní program" label only reaches titles CineStar also plays.
 */
const STAGE_RELAY = /^královsk[áý] (opera|balet)|divadlo:|\((opera|balet|záznam[^)]*)\)/i;

const isOccasion = (screenings: Screening[]) =>
  screenings.length > 0 &&
  screenings.length <= MAX_SCREENINGS &&
  new Set(screenings.map((s) => s.day)).size <= MAX_DAYS;

/** First day a film goes from scattered showings to a proper release. */
function openingDay(screenings: Screening[]): string | null {
  const perDay = new Map<string, number>();
  for (const s of screenings) perDay.set(s.day, (perDay.get(s.day) ?? 0) + 1);
  let busiest = 0;
  for (const [day, count] of [...perDay].sort(([a], [b]) => a.localeCompare(b))) {
    if (count >= WIDE_SCREENINGS && count >= busiest * WIDE_JUMP) return day;
    busiest = Math.max(busiest, count);
  }
  return null;
}

export function findSpecials(state: State, history: History, today: string): SpecialGroup[] {
  const byFilm = new Map<number, Screening[]>();
  for (const s of Object.values(state.screenings)) {
    const list = byFilm.get(s.filmId);
    if (list) list.push(s);
    else byFilm.set(s.filmId, [s]);
  }

  const playedBefore = (filmId: number) => {
    let screenings = 0;
    for (const day of Object.values(history.days)) screenings += day.films[filmId]?.screenings ?? 0;
    return screenings >= WIDE_SCREENINGS;
  };

  const groups: SpecialGroup[] = [];
  for (const film of state.films) {
    // The working set reaches ten days back as well as forward, so the tail of
    // an ordinary run still has its past weeks here and does not look like an
    // occasion.
    const all = byFilm.get(film.id);
    if (!all?.some((s) => s.day >= today)) continue;

    const names = `${film.title} ${film.originalTitle ?? ""}`;
    // CineStar files delegation previews under "Alternativní program" next to
    // the concerts. The ranking is right to leave both out; here the preview is
    // exactly what we are after, so the title overrules the label.
    const named = PREVIEW_TITLE.test(names);
    if (!named && (film.kind === "event" || STAGE_RELAY.test(film.title))) continue;

    let kind: SpecialKind = named ? "preview" : "special";
    let picked = all;
    if (!named && !isOccasion(all)) {
      const opening = openingDay(all);
      if (!opening || opening <= today || playedBefore(film.id)) continue;
      kind = "preview";
      picked = all.filter((s) => s.day < opening);
      if (!isOccasion(picked)) continue;
    }

    const screenings = picked
      .filter((s) => s.day >= today)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    if (screenings.length) groups.push({ filmId: film.id, kind, screenings });
  }

  return groups.sort((a, b) => a.screenings[0].startsAt.localeCompare(b.screenings[0].startsAt));
}
