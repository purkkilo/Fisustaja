import { describe, expect, it } from "vitest";
import { fromPlace, placesOf, searchable, summaryOf } from "./nameSearch";

const row = (id, over = {}) => ({
  locality: "Kuopio",
  placement: 2,
  total_points: 100,
  competition: { _id: id, status: "final" },
  ...over,
});

describe("searchable", () => {
  it("needs three letters", () => {
    expect(searchable("Äö")).toBe(false);
    expect(searchable("a - b")).toBe(false);
    expect(searchable(undefined)).toBe(false);
    expect(searchable("Äijö")).toBe(true);
  });
});

describe("placesOf", () => {
  it("counts each place once, whatever the letter case", () => {
    const rows = [
      row("a", { locality: "Joensuu" }),
      row("b"),
      row("c", { locality: "kuopio " }),
      row("d", { locality: "-" }),
    ];
    expect(placesOf(rows)).toEqual([
      { name: "Kuopio", count: 2 },
      { name: "Joensuu", count: 1 },
    ]);
    expect(rows.filter((r) => fromPlace(r, "Kuopio"))).toHaveLength(2);
    expect(rows.filter((r) => fromPlace(r, null))).toHaveLength(4);
  });
});

describe("summaryOf", () => {
  it("counts competitions, the best placement and wins", () => {
    expect(
      summaryOf([
        row("a"),
        row("a", { placement: 5 }),
        row("b", { placement: 1 }),
      ]),
    ).toEqual({ competitions: 2, best: 1, wins: 1 });
  });

  it("leaves out unfinished competitions and boats without points", () => {
    expect(
      summaryOf([
        row("a", {
          placement: 1,
          competition: { _id: "a", status: "weighing" },
        }),
        row("b", { placement: 1, total_points: 0 }),
        row("c", { placement: null }),
      ]),
    ).toEqual({ competitions: 3, best: null, wins: 0 });
  });
});
