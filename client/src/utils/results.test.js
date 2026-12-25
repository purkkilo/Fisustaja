import { describe, expect, it } from "vitest";
import {
  calculateNormalResults,
  calculateTeamResults,
  rankByPoints,
  rankCatches,
} from "./results";
import { scored } from "./serverScoring.testutil";

const competition = {
  fishes: [{ id: 1, multiplier: 1 }],
  isCupCompetition: true,
  cup_participation_points: 2,
  // stored with the cup multiplier (2) already applied
  cup_points_multiplier: 2,
  cup_placement_points: [
    { placement: 1, points: 40 },
    { placement: 2, points: 30 },
  ],
};

const signee = (boat, total_points, extra = {}) => ({
  boat_number: boat,
  captain_name: `Captain ${boat}`,
  total_points,
  returned: true,
  fishes: total_points ? [{ id: 1, weights: total_points }] : [],
  ...extra,
});

describe("calculateNormalResults", () => {
  const { normal_points, normal_weights } = calculateNormalResults(
    competition,
    scored(competition, [
      signee(3, 100),
      signee(1, 500),
      signee(2, 500),
      signee(4, 0),
      signee(5, 0, { returned: false }),
    ]),
  );
  const byBoat = Object.fromEntries(
    normal_points.map((r) => [r.boat_number, r]),
  );

  it("sorts by points and shares placements on ties", () => {
    expect(normal_points.map((r) => [r.boat_number, r.placement])).toEqual([
      [1, 1],
      [2, 1],
      [3, 3],
      [4, 4],
      [5, null],
    ]);
  });

  it("uses the stored placement points as they are (no second multiplier)", () => {
    expect(byBoat[1].cup_placement_points).toBe(40);
    expect(byBoat[1].cup_points_total).toBe(42);
  });

  it("gives only participation points beyond the list or without a catch", () => {
    expect(byBoat[3].cup_points_total).toBe(2);
    expect(byBoat[4].cup_placement_points).toBe(0);
    expect(byBoat[4].cup_points_total).toBe(2);
  });

  it("gives a boat still on the water no placement or cup points", () => {
    expect(byBoat[5].placement).toBe(null);
    expect(byBoat[5].cup_points_total).toBe(0);
  });

  it("shows each boat's gap to the boat directly above", () => {
    expect(normal_points.map((r) => r.points_behind)).toEqual([
      null,
      0,
      400,
      100,
      null,
    ]);
  });

  it("adds per-fish columns for the weights table", () => {
    expect(normal_weights[0][1]).toBe(500);
    expect(normal_weights[0].placement).toBe(1);
  });
});

describe("rankByPoints", () => {
  it("ranks a copy without changing the input", () => {
    const input = [signee(1, 10), signee(2, 30), signee(3, 30)];
    const ranked = rankByPoints(input);
    expect(ranked.map((s) => [s.boat_number, s.placement])).toEqual([
      [2, 1],
      [3, 1],
      [1, 3],
    ]);
    expect(input[0].placement).toBeUndefined();
  });
});

describe("calculateTeamResults", () => {
  it("sums every member's points, best team first", () => {
    const teams = calculateTeamResults([
      signee(3, 70, { team: "Ahvenet" }),
      signee(1, 100, { team: "Hauet" }),
      signee(2, 50, { team: "Hauet" }),
      signee(4, 999, { team: "-" }),
      signee(5, 999, { team: null }),
      signee(6, 999),
    ]);
    expect(teams).toEqual([
      {
        placement: 1,
        name: "Hauet",
        captain_name_1: "Captain 1",
        captain_name_2: "Captain 2",
        captain_name_3: "-",
        total_points: 150,
      },
      {
        placement: 2,
        name: "Ahvenet",
        captain_name_1: "Captain 3",
        captain_name_2: "-",
        captain_name_3: "-",
        total_points: 70,
      },
    ]);
  });

  it("shares a placement on equal points and names every member", () => {
    const teams = calculateTeamResults([
      signee(1, 10, { team: "A" }),
      signee(2, 40, { team: "B" }),
      ...[3, 4, 5, 6].map((n) => signee(n, 10, { team: "C" })),
    ]);
    expect(teams.map((r) => [r.placement, r.name])).toEqual([
      [1, "B"],
      [1, "C"],
      [3, "A"],
    ]);
    expect(teams[1].captain_name_3).toBe("Captain 5, Captain 6");
  });
});

describe("rankCatches", () => {
  const caught = (name, boat_number, weight) => ({ name, boat_number, weight });
  const catches = [
    caught("Hauki", 1, 900),
    caught("Kuha", 1, 700),
    caught("Hauki", 2, 15425),
    caught("Kuha", 3, 900),
  ];
  const rows = (selected) =>
    rankCatches(catches, selected, ["Kuha", "Hauki", "Ahven"]).results.map(
      (r) => [r.placement, r.name, r.boat_number, r.weight],
    );

  it("ranks all of them, equal weights share a placement", () => {
    expect(rows(null)).toEqual([
      [1, "Hauki", 2, 15425],
      [2, "Hauki", 1, 900],
      [2, "Kuha", 3, 900],
      [4, "Kuha", 1, 700],
    ]);
    expect(catches[0].placement).toBeUndefined(); // the input stays as it was
  });

  it("ranks one species, or takes the best of each", () => {
    expect(rows("Kuha")).toEqual([
      [1, "Kuha", 3, 900],
      [2, "Kuha", 1, 700],
    ]);
    expect(rows("winners").map((r) => r.slice(1))).toEqual([
      ["Kuha", 3, 900],
      ["Hauki", 2, 15425],
    ]);
  });
});
