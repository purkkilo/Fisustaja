import { describe, expect, it } from "vitest";
import { phoneLeaderboardRows } from "./phoneLeaderboard";

const rows = [
  {
    placement: 1,
    boat_number: 2,
    captain_name: "Liisa",
    locality: "Lahti",
    temp_captain_name: "Pekka",
    total_points: 1600,
    cup_points_total: 30,
  },
  {
    placement: 2,
    boat_number: 1,
    captain_name: "Matti",
    locality: "Kuopio",
    temp_captain_name: "-",
    total_points: 0,
    cup_points_total: 5,
  },
  {
    placement: null,
    boat_number: 3,
    captain_name: "Vesillä",
    locality: "Lahti",
    total_points: 0,
    cup_points_total: 0,
  },
];
const weights = [{ boat_number: 2, 0: 800, 1: 400 }];
const fishes = [
  { id: 0, name: "Ahven" },
  { id: 1, name: "Hauki" },
];

describe("phoneLeaderboardRows", () => {
  it("shows each boat's catch in the fishes view", () => {
    const [first, second, third] = phoneLeaderboardRows(rows, {
      view: "fishes",
      weights,
      fishes,
    });
    expect(first.details).toEqual([
      { text: "Ahven 800 g" },
      { text: "Hauki 400 g" },
    ]);
    expect(second.details).toEqual([{ key: "phone-board.no-catch" }]);
    expect(third.details).toEqual([{ key: "public-page.on-water" }]);
  });

  it("shows cup points in the points view", () => {
    const [first] = phoneLeaderboardRows(rows, {
      view: "points",
      showCup: true,
    });
    expect(first.details).toEqual([
      { key: "phone-board.cup", params: { n: 30 } },
    ]);
    expect(phoneLeaderboardRows(rows, { view: "points" })[0].details).toEqual(
      [],
    );
  });

  it("shows locality and replacement captain in the signees view", () => {
    const [first, second] = phoneLeaderboardRows(rows, {
      view: "signees-signed",
    });
    expect(first.details).toEqual([
      { text: "Lahti" },
      { key: "phone-board.temp", params: { name: "Pekka" } },
    ]);
    expect(second.details).toEqual([{ text: "Kuopio" }]);
  });

  it("shows points as points when the weights aren't known", () => {
    const [first] = phoneLeaderboardRows(
      [{ boat_number: 1, captain_name: "A", placement: 1, total_points: 900 }],
      {
        weights: [{ boat_number: 1, 1: 900 }],
        fishes: [{ id: 1, name: "Kokonaispisteet", unit: "p" }],
      },
    );
    expect(first.details[0].text).toMatch(/^Kokonaispisteet 900 p$/);
  });

  it("filters by the search box like the table", () => {
    const boats = (search) =>
      phoneLeaderboardRows(rows, { search }).map((r) => r.boat);
    expect(boats("lahti")).toEqual([2, 3]);
    expect(boats("matt")).toEqual([1]);
    expect(boats("3")).toEqual([3]);
    expect(boats("pekka")).toEqual([2]);
    expect(boats("")).toEqual([2, 1, 3]);
  });
});
