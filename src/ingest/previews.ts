/**
 * Pod Sněžkou screenings with the filmmakers, outside the tracked chains.
 *
 * The preview tour plays independent cinemas and a music club, none of which
 * is in any feed we read, so the stops are listed by hand. Add a line when a
 * new one is announced.
 *
 * Readings live in `state.previews`, apart from `state.screenings`: two halls
 * of one cinema do not belong in the chains' totals or in their coverage.
 */

import { nextPollAt } from "@/core/schedule";
import { rateLimited } from "@/lib/http";
import { fetchSeating } from "@/sources/disdata";
import type { State } from "@/store/types";

export type PreviewStop = {
  id: string;
  cinema: string;
  hall: string;
  /** ISO instant. */
  startsAt: string;
  note: string;
  /** DISdata event id. Absent when the seller does not let occupancy be read. */
  disdataId?: string;
};

export const PREVIEW_STOPS: PreviewStop[] = [
  {
    id: "semily-2026-12-31", cinema: "Kino Jitřenka Semily", hall: "",
    startsAt: "2026-12-31T14:00:00.000Z", note: "silvestrovská předpremiéra",
    disdataId: "UQ6sgjEones4yu7n1SIpOQ",
  },
  {
    // The club announces only when its doors open.
    id: "pec-2027-01-08", cinema: "KlonDike Pec pod Sněžkou", hall: "",
    startsAt: "2027-01-08T18:00:00.000Z", note: "otevření klubu, s delegací",
  },
  {
    // Sold through Enigoo, which answers automated requests with a challenge.
    id: "jilemnice-2027-01-15", cinema: "Kino 70 Jilemnice", hall: "",
    startsAt: "2027-01-15T16:00:00.000Z", note: "beseda s tvůrci",
  },
  {
    id: "semily-2027-01-16", cinema: "Kino Jitřenka Semily", hall: "",
    startsAt: "2027-01-16T17:30:00.000Z", note: "s delegací",
    disdataId: "icdXwuztwxWKyPa1EQAKmA",
  },
  {
    id: "jicin-2027-01-29", cinema: "Biograf Český ráj Jičín", hall: "",
    startsAt: "2027-01-29T18:00:00.000Z", note: "s tvůrci a herci",
  },
];

export async function pollPreviews(
  state: State,
  opts: { deadline: number; now?: Date },
): Promise<{ polled: number; errors: string[] }> {
  const result = { polled: 0, errors: [] as string[] };
  const now = opts.now ?? new Date();
  const readings = (state.previews ??= {});

  const due = PREVIEW_STOPS.filter((stop) => {
    if (!stop.disdataId || new Date(stop.startsAt) <= now) return false;
    const next = readings[stop.id]?.nextPollAt;
    return !next || new Date(next) <= now;
  });

  await rateLimited(
    due,
    async (stop) => {
      const { sold, total } = await fetchSeating(stop.disdataId!);
      readings[stop.id] = {
        sold,
        total,
        at: now.toISOString(),
        nextPollAt: nextPollAt(new Date(stop.startsAt), now)?.toISOString() ?? null,
      };
      result.polled += 1;
    },
    {
      minIntervalMs: 1000,
      deadline: opts.deadline,
      onError: (stop, err) => result.errors.push(`preview ${stop.id}: ${String(err)}`),
    },
  );
  return result;
}
