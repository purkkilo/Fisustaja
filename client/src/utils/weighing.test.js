import { describe, expect, it } from "vitest";
import { catchChanges, weighingState } from "./weighing";

const now = new Date("2026-06-01T15:00:00Z");

describe("catchChanges", () => {
  const weights = [
    { id: 1, value: "1200" },
    { id: 2, value: null },
    { id: 3, value: "0" },
  ];

  it("returns only the fields a weighing changes", () => {
    const boat = { _id: "a", captain_name: "Eka", weighed_at: null };
    expect(catchChanges(boat, weights, { now })).toEqual({
      returned: true,
      fishes: [{ id: 1, weights: 1200 }],
      weighed_at: now.toISOString(),
    });
  });

  it("keeps the first weighing time when a catch is corrected", () => {
    const boat = { weighed_at: "2026-06-01T14:00:00.000Z" };
    expect(catchChanges(boat, weights, { now }).weighed_at).toBe(
      "2026-06-01T14:00:00.000Z",
    );
  });

  it("puts a boat back on the water with reset", () => {
    expect(
      catchChanges({ weighed_at: "x" }, weights, { reset: true, now }),
    ).toEqual({ returned: false, fishes: [], weighed_at: null });
  });

  it("does not change the boat it is given", () => {
    const boat = { returned: false, fishes: [], weighed_at: null };
    catchChanges(boat, weights, { now });
    expect(boat).toEqual({ returned: false, fishes: [], weighed_at: null });
  });
});

describe("weighingState", () => {
  const out = { returned: false };
  const back = { returned: true };

  it("is weighing while boats are on the water", () => {
    expect(weighingState({ state: "signing" }, [back, out])).toBe("weighting");
    expect(weighingState({ state: "weighting" }, [back, out])).toBe(null);
  });

  it("is all-finished when every boat is back", () => {
    expect(weighingState({ state: "weighting" }, [back, back])).toBe(
      "all-finished",
    );
  });

  it("leaves a finished competition alone", () => {
    expect(weighingState({ state: "ended", isFinished: true }, [back])).toBe(
      null,
    );
  });
});
