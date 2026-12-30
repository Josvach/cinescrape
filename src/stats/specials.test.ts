import { describe, expect, it } from "vitest";

import { emptyHistory, emptyState, type Film, type State } from "@/store/types";

import { computeLive } from "./compute";
import { findSpecials } from "./specials";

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

const find = (state: State) =>
  findSpecials(state, TODAY).map((g) => [g.filmId, g.kind, g.screenings.length]);

describe("findSpecials", () => {
  it("lists only the followed film, previews apart from the regular run", () => {
    const state = emptyState();
    add(state, { id: 1, title: "Josephine" }, { "2027-01-10": 2 });
    add(state, { id: 2, title: "Pod Sněžkou" }, { "2027-01-08": 1, "2027-01-28": 13, "2027-01-29": 13 });
    expect(find(state)).toEqual([[2, "preview", 1], [2, "release", 26]]);
  });

  it("joins a delegation screening sold under its own title, even among concerts or after release", () => {
    const state = emptyState();
    add(state, { id: 1, title: "Pod Sněžkou - Předpremiéra s deleg", kind: "event" }, { "2027-01-16": 1 });
    add(state, { id: 2, title: "Pod Sněžkou" }, { "2027-01-28": 3 });
    add(state, { id: 3, title: "Pod Sněžkou: projekce s delegací" }, { "2027-01-29": 1 });
    expect(find(state)).toEqual([[2, "preview", 2], [2, "release", 3]]);
  });

  it("drops days that are over", () => {
    const state = emptyState();
    add(state, { id: 1, title: "Pod Sněžkou" }, { "2026-12-22": 2, "2026-12-31": 1 });
    expect(find(state)).toEqual([[1, "preview", 1]]);
  });
});

describe("computeLive specials", () => {
  it("adds the hand-listed tour to the previews and does not count an unread hall", () => {
    const state = emptyState();
    state.previews = {
      "semily-2027-01-16": { sold: 44, total: 115, at: "2027-01-01T10:00:00.000Z", nextPollAt: null },
    };
    const [preview] = computeLive(state, emptyHistory()).specials;
    expect(preview).toMatchObject({ title: "Pod Sněžkou", kind: "preview", admissions: 44, capacity: 115 });
    const pec = preview.screenings.find((s) => s.cinema.startsWith("KlonDike"));
    expect(pec).toMatchObject({ measuredAt: null, unreadable: true });
  });
});
