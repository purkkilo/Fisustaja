import { describe, expect, it } from "vitest";
import { browseGroups, cupProgress, cupsByYear } from "./publicBrowse";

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

  it("lists recently finished ones newest first, not old ones", () => {
    expect(ids(groups.recent)).toEqual(["final-today", "last-week"]);
  });

  it("lists the next upcoming ones", () => {
    expect(ids(groups.upcoming)).toEqual(["tomorrow", "next-month"]);
    expect(browseGroups(list, now, { upcomingCount: 1 }).upcoming).toHaveLength(
      1,
    );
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
