/**
 * Pod Sněžkou at Cinema City over its opening weekend, screening by screening.
 *
 * The one film this dashboard follows closely. Its presale sits weeks ahead of
 * the week view, so it gets a section of its own. That section is temporary
 * and switches itself off after `LAST_SHOWN_DAY`.
 */

import { normalizeTitle } from "@/core/match";
import type { Screening, State } from "@/store/types";

export type SpecialDay = { filmId: number; day: string; screenings: Screening[] };

const FOLLOWED_TITLE = /\bpod snezkou\b/;
const FROM_DAY = "2027-01-28";
const TO_DAY = "2027-01-31";
/** One day past the weekend, so its final numbers can still be read. */
const LAST_SHOWN_DAY = "2027-02-01";

export function findSpecials(state: State, today: string): SpecialDay[] {
  if (today > LAST_SHOWN_DAY) return [];

  const followed = new Set(
    state.films
      .filter((f) => FOLLOWED_TITLE.test(normalizeTitle(`${f.title} ${f.originalTitle ?? ""}`)))
      .map((f) => f.id),
  );

  const byDay = new Map<string, Screening[]>();
  for (const s of Object.values(state.screenings)) {
    if (s.chain !== "cinema_city" || !followed.has(s.filmId)) continue;
    // Days already over stay: how full they ended up is the point.
    if (s.day < FROM_DAY || s.day > TO_DAY) continue;
    const list = byDay.get(s.day);
    if (list) list.push(s);
    else byDay.set(s.day, [s]);
  }

  return [...byDay]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, screenings]) => ({
      filmId: screenings[0].filmId,
      day,
      screenings: screenings.sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    }));
}
