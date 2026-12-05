import { describe, expect, it } from "vitest";
import { filterBoats, typedCatch, undoWeighing } from "./weighing";

describe("typedCatch", () => {
  it("sends whole grams and leaves empty species out", () => {
    expect(
      typedCatch([
        { id: 1, value: "1200" },
        { id: 2, value: null },
        { id: 3, value: "0" },
        { id: 4, value: "350.7" },
      ]),
    ).toEqual([
      { id: 1, weights: 1200 },
      { id: 4, weights: 350 },
    ]);
  });
});

describe("undoWeighing", () => {
  it("puts a weighed boat's catch back", () => {
    const boat = { returned: true, fishes: [{ id: 1, weights: 900 }] };
    const undo = undoWeighing(boat);
    expect(undo).toEqual({ fishes: [{ id: 1, weights: 900 }] });
    boat.fishes[0].weights = 1;
    expect(undo.fishes[0].weights).toBe(900);
  });

  it("puts a boat that was on the water back there", () => {
    expect(undoWeighing({ returned: false, fishes: [] })).toEqual({
      returned: false,
    });
  });
});

describe("filterBoats", () => {
  const boats = [
    { boat_number: 1, captain_name: "Matti" },
    { boat_number: 12, captain_name: "Liisa" },
    { boat_number: 21, captain_name: "Pekka" },
  ];
  const numbers = (list) => list.map((b) => b.boat_number);

  it("keeps boats whose number starts with what is typed", () => {
    expect(numbers(filterBoats(boats, "1"))).toEqual([1, 12]);
    expect(numbers(filterBoats(boats, "21"))).toEqual([21]);
  });

  it("also finds captains by name", () => {
    expect(numbers(filterBoats(boats, "lii"))).toEqual([12]);
  });

  it("shows every boat when nothing is typed", () => {
    expect(filterBoats(boats, " ")).toBe(boats);
  });
});
