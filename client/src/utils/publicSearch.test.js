import { describe, expect, it } from "vitest";
import { markSearch, matchesSearch } from "./publicSearch";

describe("matchesSearch", () => {
  const text = "Syysuistelu 6.9.2026 Kerimäki Järvicup";
  it("finds every word, in any order and case", () => {
    expect(matchesSearch(text, "kerimäki")).toBe(true);
    expect(matchesSearch(text, "KERI 2026 ")).toBe(true);
    expect(matchesSearch(text, "järvicup syys")).toBe(true);
    expect(matchesSearch(text, "kerimäki 2025")).toBe(false);
  });
  it("shows everything before anything is typed", () => {
    expect(matchesSearch(text, "")).toBe(true);
    expect(matchesSearch(text, null)).toBe(true);
  });
});

describe("markSearch", () => {
  it("marks what was typed", () => {
    expect(markSearch("Kerimäki", "mäki")).toEqual([
      { text: "Keri", hit: false },
      { text: "mäki", hit: true },
    ]);
    expect(markSearch("Anttola", "t an")).toEqual([
      { text: "Antt", hit: true },
      { text: "ola", hit: false },
    ]);
  });
  it("keeps the text as it is without a hit", () => {
    expect(markSearch("Kerimäki", "")).toEqual([
      { text: "Kerimäki", hit: false },
    ]);
    expect(markSearch(undefined, "a")).toEqual([]);
  });
});
