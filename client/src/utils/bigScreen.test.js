import { describe, expect, it } from "vitest";
import {
  biggestBySpecies,
  latestWeighed,
  newlyWeighed,
  pageCount,
  pageRows,
  screenCounts,
  screenLeaderboard,
  weighedIds,
} from "./bigScreen";

const results = [
  {
    _id: "a",
    boat_number: 3,
    returned: true,
    placement: 2,
    weighed_at: "2026-06-13T12:10:00Z",
  },
  {
    _id: "b",
    boat_number: 1,
    returned: true,
    placement: 1,
    weighed_at: "2026-06-13T12:30:00Z",
  },
  {
    _id: "c",
    boat_number: 2,
    returned: true,
    placement: 2,
    weighed_at: "2026-06-13T12:20:00Z",
  },
  {
    _id: "d",
    boat_number: 4,
    returned: false,
    placement: null,
    weighed_at: null,
  },
];

describe("big screen data", () => {
  it("counts boats, boats on the water and weighed boats", () => {
    expect(screenCounts(results)).toEqual({ boats: 4, onWater: 1, weighed: 3 });
  });

  it("lists placed boats in placement order, ties by boat number", () => {
    expect(screenLeaderboard(results).map((r) => r._id)).toEqual([
      "b",
      "c",
      "a",
    ]);
  });

  it("shows the latest weighings first", () => {
    expect(latestWeighed(results, 2).map((r) => r._id)).toEqual(["b", "c"]);
  });

  it("keeps the heaviest fish of each species, in species order", () => {
    const fishes = [
      { name: "Hauki", weight: "2100", boat_number: 1 },
      { name: "Ahven", weight: 400, boat_number: 2 },
      { name: "Hauki", weight: 3200, boat_number: 3 },
    ];
    const species = [
      { name: "Ahven", color: "#0a0" },
      { name: "Hauki", color: "#a00" },
      { name: "Kuha", color: "#00a" },
    ];
    expect(biggestBySpecies(fishes, species)).toEqual([
      { name: "Ahven", weight: 400, boat_number: 2, color: "#0a0" },
      { name: "Hauki", weight: 3200, boat_number: 3, color: "#a00" },
    ]);
  });

  it("pages the leaderboard and wraps around", () => {
    const rows = [1, 2, 3, 4, 5];
    expect(pageCount(rows, 2)).toBe(3);
    expect(pageCount([], 2)).toBe(1);
    expect(pageRows(rows, 2, 2)).toEqual([5]);
    expect(pageRows(rows, 3, 2)).toEqual([1, 2]);
  });

  it("marks boats weighed since the last refresh", () => {
    expect(newlyWeighed(null, results).size).toBe(0);
    const before = weighedIds(results.slice(0, 2));
    expect([...newlyWeighed(before, results)]).toEqual(["c"]);
  });
});
