import { describe, expect, it } from "vitest";
import {
  COLUMN_GAP,
  availableViews,
  biggestBySpecies,
  catchBySpecies,
  catchColumns,
  caughtSpecies,
  columnsOf,
  fitColumns,
  nextView,
  numberWidth,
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

  it("shows every placement only when it is turned on", () => {
    expect(availableViews({})).toContain("all");
    expect(screenSettings(null).views).not.toContain("all");
    expect(screenSettings({ views: ["all", "overview"] }).views).toEqual([
      "overview",
      "all",
    ]);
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

describe("every placement at once", () => {
  const laptop = { width: 1204, height: 495, text: 20.5 };
  const tv = { width: 1805, height: 770, text: 30.7 };
  const phone = { width: 350, height: 500, text: 16 };

  it("shows a normal field on one page, with room for the names", () => {
    for (const room of [laptop, tv]) {
      for (const count of [1, 9, 24, 40, 64]) {
        const fit = fitColumns(count, room);
        expect(fit.pages).toBe(1);
        expect(fit.columns * fit.rows).toBeGreaterThanOrEqual(count);
        // the columns are even, not full ones and a short last one
        expect(fit.rows).toBe(Math.ceil(count / fit.columns));
        // the rows and their labels stay inside the area
        expect((fit.rows + 1) * 1.4 * fit.text).toBeLessThanOrEqual(
          room.height,
        );
        const gaps = (fit.columns - 1) * COLUMN_GAP;
        const column = (room.width / fit.text - gaps) / fit.columns;
        expect(column).toBeGreaterThanOrEqual(20);
      }
    }
  });

  it("shows a normal field with its fish on one page", () => {
    for (const room of [laptop, tv]) {
      for (const species of [1, 3, 5]) {
        const fit = fitColumns(54, room, species * 4);
        expect(fit.pages).toBe(1);
        expect(fit.rows).toBe(Math.ceil(54 / fit.columns));
        const gaps = (fit.columns - 1) * COLUMN_GAP;
        const column = (room.width / fit.text - gaps) / fit.columns;
        expect(column - species * 4).toBeGreaterThanOrEqual(17.5);
      }
    }
  });

  it("tightens the columns of a large field before turning pages", () => {
    for (const room of [laptop, tv]) {
      expect(fitColumns(120, room).pages).toBe(1);
      expect(fitColumns(200, room).pages).toBe(2);
    }
  });

  it("uses larger text for fewer boats", () => {
    const sizes = [9, 24, 64].map((n) => fitColumns(n, tv).text);
    expect(sizes[0]).toBeGreaterThan(sizes[1]);
    expect(sizes[1]).toBeGreaterThan(sizes[2]);
  });

  it("turns pages instead of using unreadable text", () => {
    const fit = fitColumns(64, phone);
    expect(fit.columns).toBe(1);
    expect(fit.text).toBeGreaterThanOrEqual(12);
    expect(fit.pages).toBe(Math.ceil(64 / fit.rows));
  });

  it("gives a usable layout before the screen is measured", () => {
    const fit = fitColumns(64, { width: 0, height: 0, text: 16 });
    expect(fit.rows).toBeGreaterThan(0);
    expect(fit.columns).toBeGreaterThan(0);
  });

  it("lists a boat's catch in the columns of the species caught", () => {
    const species = [
      { id: 0, name: "Hauki" },
      { id: 1, name: "Kuha" },
      { id: 2, name: "Ahven" },
    ];
    const boats = [
      { fishes: [{ id: "2", weights: 300 }] },
      {
        fishes: [
          { id: 2, weights: 150 },
          { id: 0, weights: 4100 },
          { id: 1, weights: 0 },
        ],
      },
      { fishes: [] },
      {},
    ];
    const caught = caughtSpecies(boats, species);
    expect(caught.map((s) => s.name)).toEqual(["Hauki", "Ahven"]);
    expect(boats.map((b) => catchBySpecies(b, caught))).toEqual([
      [0, 300],
      [4100, 150],
      [0, 0],
      [0, 0],
    ]);
    expect(caughtSpecies([], species)).toEqual([]);
  });

  it("sizes the catch columns by their longest number or label", () => {
    const species = [
      { id: 0, name: "Hauki", color: "#227722" },
      { id: 1, name: "Kuha" },
      { id: 2, name: "Harmaanieriä" },
    ];
    const boat = (...weights) => ({
      fishes: weights.map((w, id) => ({ id, weights: w })),
    });
    const small = catchColumns([boat(900, 5, 10), boat(80, 0, 0)], species);
    const large = catchColumns([boat(412340, 5, 10)], species);
    expect(small[0]).toMatchObject({ name: "Hauki", color: "#227722" });
    expect(large[0].width).toBeGreaterThan(small[0].width);
    expect(large[0].width).toBeGreaterThan(numberWidth(412340));
    expect(large[1].width).toBe(small[1].width);
    expect(small[2].width).toBe(6); // a long name is cut
    expect(catchColumns([], species)).toEqual([]);
  });

  it("fills the columns from top to bottom", () => {
    expect(columnsOf([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(columnsOf([], 2)).toEqual([]);
  });
});
