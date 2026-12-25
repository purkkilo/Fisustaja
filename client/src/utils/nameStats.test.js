import { describe, expect, it } from "vitest";
import {
  biggestBySpecies,
  catchBySpecies,
  decodeIds,
  encodeIds,
  gramsOf,
  keyNumbers,
  placementsInOrder,
  sharedName,
} from "./nameStats";

const row = (id, placement, over = {}) => ({
  placement,
  total_points: 100,
  catch: [],
  biggest: [],
  competition: { _id: id, status: "final", start_date: "2026-01-01" },
  ...over,
});
const rows = [
  row("a", 1, {
    catch: [
      { name: "Kuha", weights: 3000 },
      { name: "Hauki", weights: 500 },
    ],
    biggest: [{ name: "Kuha", weight: 1500 }],
    competition: { _id: "a", status: "final", start_date: "2026-06-01" },
  }),
  row("b", 6, {
    catch: [{ name: "kuha ", weights: 1000 }],
    biggest: [{ name: "Kuha", weight: 1800 }],
    competition: { _id: "b", status: "final", start_date: "2025-06-01" },
  }),
  // still going on: the catch counts, the placement doesn't
  row("c", 1, {
    catch: [{ name: "Hauki", weights: 700 }],
    competition: { _id: "c", status: "weighing", start_date: "2026-07-01" },
  }),
];

describe("name stats", () => {
  it("key numbers", () => {
    expect(keyNumbers(rows)).toEqual({
      competitions: 3,
      placed: 2,
      wins: 1,
      topThree: 1,
      best: 1,
      average: 3.5,
      grams: 5200,
    });
  });

  it("no placements: no best or average", () => {
    const nobodyScored = row("d", 1, { total_points: 0 });
    expect(keyNumbers([rows[2], nobodyScored])).toMatchObject({
      placed: 0,
      wins: 0,
      best: null,
      average: null,
    });
  });

  it("a finished competition without a catch counts in the average", () => {
    const empty = row("d", 9, { total_points: 0 });
    expect(keyNumbers([rows[0], empty]).average).toBe(5);
  });

  it("catch by species, whatever the letter case", () => {
    expect(catchBySpecies(rows)).toEqual([
      { name: "Kuha", grams: 4000, competitions: 2 },
      { name: "Hauki", grams: 1200, competitions: 2 },
    ]);
  });

  it("grams of one species in one result", () => {
    expect(gramsOf(rows[1], "Kuha")).toBe(1000);
    expect(gramsOf(rows[1], "Hauki")).toBe(0);
  });

  it("the heaviest fish of each species and where it was caught", () => {
    const [kuha, ...rest] = biggestBySpecies(rows);
    expect([kuha.weight, kuha.competition._id]).toEqual([1800, "b"]);
    expect(rest).toEqual([]);
  });

  it("placements from the oldest to the newest", () => {
    expect(placementsInOrder(rows).map((r) => r.placement)).toEqual([6, 1]);
  });

  it("the shared name is the one searched for, captain or not", () => {
    const boat = (captain_name, temp_captain_name) => ({
      captain_name,
      temp_captain_name,
    });
    const mate = [
      boat("Matti Laine", "Ari Virtanen"),
      boat("Ari virtanen", "-"),
    ];
    expect(sharedName(mate, "virtanen ari")).toBe("Ari Virtanen");
    expect(sharedName(mate, "vir")).toBe("Ari Virtanen");
    const two = [boat("Ari Virtanen", "-"), boat("Kari Virtanen", "-")];
    expect(sharedName(two, "virtanen")).toBe("");
    // both have the name on every row: can't tell which
    const family = [boat("Ari Virtanen", "Liisa Virtanen")];
    expect(sharedName(family, "virtanen")).toBe("");
    expect(sharedName([boat("Anna-Liisa Laine", "")], "liisa")).toBe(
      "Anna-Liisa Laine",
    );
  });

  it("ids survive the address", () => {
    const ids = ["665e652954728ad48eff6aa0", "00ffbe3e54728ad48eff6bfb"];
    const text = encodeIds(ids);
    expect(text).toMatch(/^[\w-]{32}$/);
    expect(encodeIds(ids.toReversed())).toBe(text);
    expect(decodeIds(text)).toEqual(ids.toSorted());
    expect(decodeIds(undefined)).toEqual([]);
    expect(decodeIds("<nonsense>")).toEqual([]);
  });
});
