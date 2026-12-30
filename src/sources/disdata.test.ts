import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { parseSeating } from "./disdata";

const html = readFileSync(new URL("./__fixtures__/disdata-legend.html", import.meta.url), "utf8");

describe("parseSeating", () => {
  it("counts sold and reserved seats against the whole hall", () => {
    expect(parseSeating(html)).toEqual({ sold: 44, total: 115 });
  });

  it("refuses a page without counts rather than reading an empty hall", () => {
    expect(parseSeating("<html>Runtime Error</html>")).toBeNull();
  });
});
