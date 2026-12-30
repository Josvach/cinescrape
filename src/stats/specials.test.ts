import { describe, expect, it } from "vitest";

import { emptyState, type Chain, type State } from "@/store/types";

import { findSpecials } from "./specials";

function add(state: State, id: number, title: string, days: Record<string, number>, chain: Chain = "cinema_city") {
  if (!state.films.some((f) => f.id === id)) {
    state.films.push({ id, title, matchKey: title, tightKey: title, originalTitle: null });
  }
  for (const [day, count] of Object.entries(days)) {
    for (let i = 0; i < count; i++) {
      state.screenings[`${chain}:${id}-${day}-${i}`] = {
        chain, filmId: id, hallKey: `${chain}:h${i}`,
        startsAt: `${day}T18:00:00.000Z`, day, sold: 30, total: 100, at: null,
        nextPollAt: null, formats: [], lang: null, soldOut: false, priceMin: null, priceMax: null,
      };
    }
  }
}

const find = (state: State, today = "2026-12-30") =>
  findSpecials(state, today).map((g) => [g.day, g.screenings.length]);

describe("findSpecials", () => {
  it("lists only Pod Sněžkou at Cinema City on 28–31 January", () => {
    const state = emptyState();
    add(state, 1, "Josephine", { "2027-01-28": 2 });
    add(state, 2, "Pod Sněžkou", { "2027-01-16": 1, "2027-01-28": 13, "2027-01-31": 12, "2027-02-01": 5 });
    add(state, 2, "Pod Sněžkou", { "2027-01-28": 4 }, "cinestar");
    expect(find(state)).toEqual([["2027-01-28", 13], ["2027-01-31", 12]]);
  });

  it("keeps the finished days through 1 February and is gone on the 2nd", () => {
    const state = emptyState();
    add(state, 2, "Pod Sněžkou", { "2027-01-28": 13 });
    expect(find(state, "2027-02-01")).toEqual([["2027-01-28", 13]]);
    expect(find(state, "2027-02-02")).toEqual([]);
  });
});
