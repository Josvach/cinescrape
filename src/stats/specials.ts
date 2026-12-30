/**
 * Every screening of the one film this dashboard follows closely, hall by hall.
 *
 * Its previews with the filmmakers are what matters: a few halls each, weeks
 * ahead of the week view. The regular run is kept apart from them, because
 * fifty barely-opened presales would otherwise bury a handful of previews.
 */

import { normalizeTitle } from "@/core/match";
import type { Screening, State } from "@/store/types";

export type SpecialKind = "preview" | "release";

export type SpecialGroup = { filmId: number; kind: SpecialKind; screenings: Screening[] };

/** Matched anywhere in the title: chains sell a preview under its own, longer title. */
const FOLLOWED_TITLE = /\bpod snezkou\b/;
/** First day of the regular run, per the distributor (Bontonfilm). */
const RELEASE_DAY = "2027-01-28";
/** A visit by the filmmakers is an occasion even once the run has started. */
const OCCASION_TITLE = /\b(predpremier\w*|delegac\w*|s tvurci)\b/;

export function findSpecials(state: State, today: string): SpecialGroup[] {
  // One film can be several catalogue entries, since a preview's own title does
  // not match the plain one. `kind` is ignored on purpose: CineStar files
  // delegation previews among the concerts.
  const occasionByFilm = new Map<number, boolean>();
  let filmId: number | null = null;
  for (const film of state.films) {
    const names = normalizeTitle(`${film.title} ${film.originalTitle ?? ""}`);
    if (!FOLLOWED_TITLE.test(names)) continue;
    const occasion = OCCASION_TITLE.test(names);
    occasionByFilm.set(film.id, occasion);
    if (filmId === null || !occasion) filmId = film.id;
  }
  if (filmId === null) return [];

  const groups: Record<SpecialKind, Screening[]> = { preview: [], release: [] };
  for (const s of Object.values(state.screenings)) {
    const occasion = occasionByFilm.get(s.filmId);
    if (occasion === undefined || s.day < today) continue;
    groups[occasion || s.day < RELEASE_DAY ? "preview" : "release"].push(s);
  }

  return (["preview", "release"] as const)
    .filter((kind) => groups[kind].length > 0)
    .map((kind) => ({
      filmId: filmId!,
      kind,
      screenings: groups[kind].sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    }));
}
