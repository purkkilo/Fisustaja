import { describe, expect, it } from "vitest";
import { typedCatch, undoWeighing } from "./weighing";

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
