import { describe, expect, it } from "vitest";

import { emptyHistory, emptyState, type Film, type State } from "@/store/types";

import { computeLive } from "./compute";
import { findSpecials } from "./specials";
import { pragueDate } from "@/lib/time";

const TODAY = "2026-12-26";

function add(state: State, film: Partial<Film> & { id: number; title: string }, days: Record<string, number>) {
  state.films.push({ matchKey: film.title, tightKey: film.title, originalTitle: null, ...film });
  for (const [day, count] of Object.entries(days)) {
    for (let i = 0; i < count; i++) {
      state.screenings[`cinestar:${film.id}-${day}-${i}`] = {
        chain: "cinestar", filmId: film.id, hallKey: `cinestar:h${i}`,
        startsAt: `${day}T18:00:00.000Z`, day, sold: 30, total: 100, at: `${TODAY}T10:00:00.000Z`,
        nextPollAt: null, formats: [], lang: null, soldOut: false, priceMin: null, priceMax: null,
      };
    }
  }
}

const find = (state: State, history = emptyHistory()) =>
  findSpecials(state, history, TODAY).map((g) => [g.filmId, g.kind, g.screenings.length]);

describe("findSpecials", () => {
  it("lists a film booked into a few halls, however far ahead", () => {
    const state = emptyState();
    add(state, { id: 1, title: "Josephine" }, { "2027-02-03": 4 });
    expect(find(state)).toEqual([[1, "special", 4]]);
  });

  it("takes only the previews of a film that then opens wide", () => {
    const state = emptyState();
    add(state, { id: 1, title: "Velký film" }, { "2026-12-29": 4, "2027-01-07": 60, "2027-01-08": 60 });
    expect(find(state)).toEqual([[1, "preview", 4]]);
  });

  it("does not mistake a quiet day of a film already playing for a preview", () => {
    const state = emptyState();
    add(state, { id: 1, title: "Duna" }, { "2026-12-27": 4, "2026-12-28": 60 });
    const history = emptyHistory();
    history.days["2026-12-14"] = {
      films: { "1": { sold: 1, capacity: 1, screenings: 200, gross: 1 } },
      coverage: { total: 200, final: 200, partial: 0, missed: 0 },
    };
    expect(find(state, history)).toEqual([]);
  });

  it("leaves out an ordinary release, a one-hall run and the tail of a run", () => {
    const state = emptyState();
    add(state, { id: 1, title: "Premiéra" }, { "2026-12-31": 40 });
    add(state, { id: 2, title: "Malý film" }, { "2026-12-27": 1, "2026-12-28": 1, "2026-12-29": 1, "2026-12-30": 1 });
    add(state, { id: 3, title: "Dobíhá" }, { "2026-12-20": 30, "2026-12-27": 1 });
    expect(find(state)).toEqual([]);
  });

  it("keeps a delegation preview the chain files among concerts, but not the concerts", () => {
    const state = emptyState();
    add(state, { id: 1, title: "Expedice - Předpremiéra s deleg", kind: "event" }, { "2027-01-06": 2 });
    add(state, { id: 2, title: "Koncert", kind: "event" }, { "2027-01-06": 2 });
    add(state, { id: 3, title: "Královská opera: Tosca" }, { "2027-01-06": 2 });
    expect(find(state)).toEqual([[1, "preview", 2]]);
  });

  it("drops days that are over", () => {
    const state = emptyState();
    add(state, { id: 1, title: "Josephine" }, { "2026-12-22": 2, "2026-12-28": 2 });
    expect(find(state)).toEqual([[1, "special", 2]]);
  });
});

describe("computeLive specials", () => {
  it("reports each hall and does not count an unread one as empty", () => {
    const state = emptyState();
    const day = pragueDate(new Date(Date.now() + 20 * 86_400_000));
    add(state, { id: 1, title: "Josephine" }, { [day]: 3 });
    const unread = state.screenings[`cinestar:1-${day}-2`];
    unread.sold = unread.total = unread.at = null;

    const [special] = computeLive(state, emptyHistory()).specials;
    expect(special).toMatchObject({ title: "Josephine", admissions: 60, capacity: 200 });
    expect(special.screenings.map((s) => s.measuredAt !== null)).toEqual([true, true, false]);
  });
});
