import { describe, expect, it } from "vitest";

import { isStalePage, mayRefresh, RETRY_AFTER_MS } from "@/lib/stale-page";

describe("a page file that is no longer there", () => {
  it("is recognised in each browser's wording", () => {
    for (const text of [
      "Failed to fetch dynamically imported module: https://x.test/assets/play-CytNJSOP.js",
      "error loading dynamically imported module: https://x.test/assets/play-CytNJSOP.js",
      "Importing a module script failed.",
    ])
      expect(isStalePage(new TypeError(text))).toBe(true);
  });
  it("is not confused with an ordinary failure", () => {
    expect(isStalePage(new TypeError("Failed to fetch"))).toBe(false);
    expect(isStalePage(undefined)).toBe(false);
  });
  it("refreshes once, then not again straight after", () => {
    expect(mayRefresh(null, 1_000)).toBe(true);
    expect(mayRefresh(1_000, 2_000)).toBe(false);
    expect(mayRefresh(1_000, 1_001 + RETRY_AFTER_MS)).toBe(true);
  });
});
