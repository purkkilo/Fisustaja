import { describe, expect, it } from "vitest";
import {
  browseGroups,
  competitionYears,
  cupProgress,
  cupsByYear,
  listRefreshMs,
  openingText,
  racesOfYear,
} from "./publicBrowse";

it("a link promises results only after the start", () => {
  const starts = (hours, status = "signing") => ({
    status,
    start_date: new Date(Date.now() + hours * 36e5),
    end_date: new Date(Date.now() + (hours + 2) * 36e5),
  });
  expect(openingText(starts(1))).toBe("public-page.open-race");
  expect(openingText(starts(-1))).toBe("public-page.open-results");
  expect(openingText(starts(1, "final"))).toBe("public-page.open-results");
});

const now = new Date(2026, 5, 13, 12, 0);
const at = (days, hours = 0) =>
  new Date(now.getTime() + (days * 24 + hours) * 3600e3);
const comp = (_id, startDays, endDays, extra = {}) => ({
  _id,
  start_date: at(startDays),
  end_date: at(endDays),
  status: "signing",
  ...extra,
});

describe("listRefreshMs", () => {
  const minutes = (...list) => listRefreshMs(browseGroups(list, now)) / 60000;
  it("is short only while something is on", () => {
    expect(minutes(comp("running", -0.1, 0.2))).toBe(1);
    expect(minutes(comp("late", -1, -0.5, { status: "weighing" }))).toBe(1);
    expect(minutes(comp("tomorrow", 1, 1.3))).toBe(15);
    expect(minutes(comp("over", -1, -0.5, { status: "final" }))).toBe(15);
    expect(minutes()).toBe(15);
  });
});

describe("browseGroups", () => {
  const list = [
    comp("running", -0.1, 0.2),
    comp("weighing-late", -1, -0.5, { status: "weighing" }),
    comp("final-today", -0.3, -0.1, { status: "final" }),
    comp("final-old", -100, -99, { status: "final" }),
    comp("last-week", -7, -6.8, { status: "final" }),
    comp("tomorrow", 1, 1.3),
    comp("next-month", 30, 30.2),
  ];
  const ids = (group) => group.map((c) => c._id);
  const groups = browseGroups(list, now);

  it("puts running and still-weighed competitions under live", () => {
    expect(ids(groups.live)).toEqual(["weighing-late", "running"]);
  });

  it("lists the next upcoming ones", () => {
    expect(ids(groups.upcoming)).toEqual(["tomorrow", "next-month"]);
    expect(browseGroups(list, now, { upcomingCount: 1 }).upcoming).toHaveLength(
      1,
    );
  });
});

describe("competitions by year", () => {
  const on = (_id, date, extra) => ({
    _id,
    start_date: new Date(`${date}T09:00`),
    status: "final",
    ...extra,
  });
  const list = [
    on("spring", "2026-05-02", { winners: [{ captain_name: "Matti" }] }),
    on("old", "2024-08-01"),
    on("june", "2026-06-10", { status: "signing" }),
    on("next", "2027-05-01", { status: "signing" }),
  ];

  it("opens the year of the latest competition that has started", () => {
    expect(competitionYears(list, now)).toEqual({
      years: [2027, 2026, 2024],
      latest: 2026,
    });
    expect(competitionYears([list[3]], now).latest).toBe(2027);
    expect(competitionYears([], now)).toEqual({ years: [], latest: null });
  });

  it("lists every competition of the year, the newest first", () => {
    const races = racesOfYear(list, 2026);
    expect(races.map((r) => [r._id, r.final, r.winners.length])).toEqual([
      ["june", false, 0],
      ["spring", true, 1],
    ]);
  });
});

describe("public cups", () => {
  it("counts the competitions of each cup", () => {
    expect(
      cupProgress([
        { cup_id: "a", status: "final" },
        { cup_id: "a", status: "signing" },
        { status: "final" },
      ]),
    ).toEqual({ a: { total: 2, done: 1 } });
  });

  it("groups cups by year, the newest first", () => {
    const cups = [
      { name: "B", year: "2025" },
      { name: "Ä", year: 2026 },
      { name: "A", year: "2026" },
    ];
    expect(
      cupsByYear(cups).map((g) => [g.year, g.cups.map((c) => c.name)]),
    ).toEqual([
      ["2026", ["A", "Ä"]],
      ["2025", ["B"]],
    ]);
  });
});
