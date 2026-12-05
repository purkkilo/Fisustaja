import { describe, expect, it } from "vitest";
import {
  availableViews,
  biggestBySpecies,
  nextView,
  screenSettings,
  topFishesBySpecies,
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

describe("screen views", () => {
  it("offers the cup view only in a cup competition", () => {
    expect(availableViews({ isCupCompetition: false })).not.toContain("cup");
    expect(availableViews({ isCupCompetition: true })).toContain("cup");
  });

  it("checks saved settings and falls back to the defaults", () => {
    expect(screenSettings(null)).toEqual({
      views: ["overview", "standings", "biggest"],
      seconds: 30,
      cycle: true,
    });
    const available = availableViews({ isCupCompetition: false });
    expect(
      screenSettings(
        {
          views: ["cup", "catch", "nope", "overview"],
          seconds: 60,
          cycle: false,
        },
        available,
      ),
    ).toEqual({ views: ["overview", "catch"], seconds: 60, cycle: false });
    // nothing left to show: the first available view
    expect(screenSettings({ views: ["cup"], seconds: 7 }, available)).toEqual({
      views: ["overview"],
      seconds: 30,
      cycle: true,
    });
  });

  it("moves to the next or previous view, wrapping around", () => {
    const views = ["overview", "standings", "biggest"];
    expect(nextView(views, "overview")).toBe("standings");
    expect(nextView(views, "biggest")).toBe("overview");
    expect(nextView(views, "overview", -1)).toBe("biggest");
    expect(nextView(views, "catch")).toBe("overview");
  });

  it("lists the heaviest fish of each species", () => {
    const fishes = [
      { name: "Hauki", weight: 2100 },
      { name: "Hauki", weight: "3200" },
      { name: "Hauki", weight: 900 },
      { name: "Hauki", weight: 1500 },
      { name: "Ahven", weight: 0 },
    ];
    const species = [{ name: "Ahven" }, { name: "Hauki", color: "#a00" }];
    const [pike, ...rest] = topFishesBySpecies(fishes, species);
    expect(rest).toEqual([]);
    expect(pike.color).toBe("#a00");
    expect(pike.fishes.map((f) => f.weight)).toEqual([3200, 2100, 1500]);
  });
});
