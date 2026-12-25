import { describe, expect, it } from "vitest";
import { fitTable } from "./fitTable";

// every letter is 2 wide, cells have 6 of padding
const fit = (head, body, width) =>
  fitTable(head, body, width, 6, (word) => word.length * 2);

describe("fitTable", () => {
  it("keeps the size when the longest words fit", () => {
    // 16 + 26: "Matti Hartikainen" wraps between the names
    const body = [["1.", "Matti Hartikainen"]];
    expect(fit(["Sijat", "Nimi"], body, 50)).toEqual({
      scale: 1,
      split: false,
    });
  });

  it("shrinks the text when they don't", () => {
    const { scale, split } = fit(["Sijoitus", "Kapteeni"], [["1.", "A"]], 40);
    expect(scale).toBeCloseTo((40 * 0.99) / 44);
    expect(split).toBe(false);
  });

  it("too wide even when small: goes on another page at full size", () => {
    const head = Array(10).fill("Leppävirta");
    expect(fit(head, [], 100)).toEqual({ scale: 1, split: true });
  });

  it("a number with a no-break space is one word", () => {
    expect(fit(["p"], [["15\u00a0780"]], 18).scale).toBeLessThan(1);
  });
});
