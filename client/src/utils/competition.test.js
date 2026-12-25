import { describe, expect, it } from "vitest";
import {
  findCups,
  newestCupsFirst,
  combineDateTime,
  competitionFieldErrors,
  cupFields,
  fromDateInput,
  latestCompetition,
  settingsFrom,
  toDateInput,
} from "./competition";

const valid = {
  name: "Kisa",
  locality: "Lahti",
  isCupCompetition: false,
  startDate: "2026-06-01",
  endDate: "2026-06-01",
  startTime: "08:00",
  endTime: "14:00",
};

describe("combineDateTime", () => {
  it("sets the local time on the date", () => {
    const d = combineDateTime("2026-06-01", "08:30");
    expect([d.getHours(), d.getMinutes()]).toEqual([8, 30]);
  });
});

describe("competitionFieldErrors", () => {
  it("accepts a complete competition", () => {
    expect(competitionFieldErrors(valid)).toEqual([]);
  });

  it("rejects an end before the start", () => {
    expect(competitionFieldErrors({ ...valid, endTime: "07:00" })).toEqual([
      "errors.invalid-times",
    ]);
  });

  it("requires the cup fields for cup competitions", () => {
    expect(
      competitionFieldErrors({ ...valid, isCupCompetition: true }),
    ).toEqual([
      "errors.cup-not-selected",
      "errors.missing-placement-points",
      "errors.missing-participation-points",
      "errors.missing-multiplier",
    ]);
  });

  it("rejects a multiplier below 0.1 but accepts 0 participation points", () => {
    expect(
      competitionFieldErrors({
        ...valid,
        isCupCompetition: true,
        cup: { _id: "c" },
        placementPoints: [{ points: 10 }],
        participationPoints: 0,
        pointsMultiplier: 0.05,
      }),
    ).toEqual(["errors.invalid-multiplier"]);
  });
});

describe("cupFields", () => {
  it("stores placement points with the multiplier applied once", () => {
    const fields = cupFields({
      cup: { _id: "c1", name: "Cup" },
      participationPoints: "2",
      pointsMultiplier: "1.5",
      placementPoints: [{ points: 20 }, { points: "10" }],
    });
    expect(fields).toEqual({
      cup_id: "c1",
      cup_name: "Cup",
      cup_participation_points: 2,
      cup_placement_points: [
        { placement: 1, points: 30 },
        { placement: 2, points: 15 },
      ],
      cup_points_multiplier: 1.5,
    });
  });
});

describe("date input helpers", () => {
  it("formats a Date as a local YYYY-MM-DD", () => {
    expect(toDateInput(new Date(2026, 5, 1, 23, 30))).toBe("2026-06-01");
    expect(toDateInput(null)).toBe("");
    expect(toDateInput("nonsense")).toBe("");
  });

  it("parses YYYY-MM-DD to local midnight", () => {
    const d = fromDateInput("2026-06-01");
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(5);
    expect(d.getDate()).toBe(1);
    expect(d.getHours()).toBe(0);
    expect(fromDateInput("")).toBeNull();
    expect(fromDateInput("1.6.2026")).toBeNull();
  });

  it("round-trips", () => {
    expect(toDateInput(fromDateInput("2026-12-31"))).toBe("2026-12-31");
  });
});

describe("latestCompetition", () => {
  it("picks the one that started last, skipping the given id", () => {
    const list = [
      { _id: "a", start_date: "2026-05-01" },
      { _id: "b", start_date: "2026-07-01" },
      { _id: "c", start_date: "2026-06-01" },
    ];
    expect(latestCompetition(list)._id).toBe("b");
    expect(latestCompetition(list, "b")._id).toBe("c");
    expect(latestCompetition([])).toBe(null);
  });
});

describe("settingsFrom", () => {
  it("copies species and cup points as base points", () => {
    const s = settingsFrom({
      isTeamCompetition: true,
      cup_points_multiplier: 2,
      cup_participation_points: 5,
      cup_placement_points: [
        { placement: 1, points: 60 },
        { placement: 2, points: 55 },
      ],
      fishes: [
        {
          id: 0,
          name: "Hauki",
          multiplier: 1,
          minsize: 40,
          color: "#f00",
          weights: 999,
        },
      ],
    });
    expect(s).toEqual({
      isTeamCompetition: true,
      participationPoints: 5,
      pointsMultiplier: 2,
      placementPoints: [
        { placement: 1, points: 30 },
        { placement: 2, points: 27.5 },
      ],
      fishes: [{ name: "Hauki", multiplier: 1, minsize: "40", color: "#f00" }],
    });
  });
});

describe("newestCupsFirst", () => {
  it("orders by year, then by when the cup was made", () => {
    const cups = [
      { name: "Vanha", year: "2019", createdAt: "2026-05-01" },
      { name: "B", year: "2026", createdAt: "2026-01-01" },
      { name: "A", year: "2026", createdAt: "2026-02-01" },
      { name: "C", year: 2026 },
    ];
    expect(newestCupsFirst(cups).map((c) => c.name)).toEqual([
      "A",
      "B",
      "C",
      "Vanha",
    ]);
  });
});

describe("findCups", () => {
  const cups = [
    { name: "Kallavesi Cup", year: 2026 },
    { name: "Kallavesi Cup", year: "2025" },
    { name: "Suvasvesi Cup", year: 2025 },
  ];

  it("finds by name and year in any order", () => {
    expect(findCups(cups, "2025 kalla")).toEqual([cups[1]]);
    expect(findCups(cups, "VESI")).toEqual(cups);
    expect(findCups(cups, "2019")).toEqual([]);
  });

  it("keeps every cup without a search", () => {
    expect(findCups(cups, "  ")).toEqual(cups);
    expect(findCups(cups, null)).toEqual(cups); // the cleared field
  });
});
