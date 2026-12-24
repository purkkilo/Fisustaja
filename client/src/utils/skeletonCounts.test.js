import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rememberSkeletonCount, skeletonCount } from "./skeletonCounts";

describe("skeletonCounts", () => {
  let saved;
  beforeEach(() => {
    saved = {};
    vi.stubGlobal("localStorage", {
      getItem: (key) => saved[key] ?? null,
      setItem: (key, value) => (saved[key] = value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("uses the fallback until a count is remembered", () => {
    expect(skeletonCount("cups", { fallback: 2 })).toBe(2);
    rememberSkeletonCount("cups", 5);
    rememberSkeletonCount("boats", 9);
    expect(skeletonCount("cups", { fallback: 2 })).toBe(5);
    expect(skeletonCount("boats")).toBe(9);
  });

  it("stays between min and max", () => {
    rememberSkeletonCount("boats", 64);
    expect(skeletonCount("boats", { max: 10 })).toBe(10);
    rememberSkeletonCount("boats", 0);
    expect(skeletonCount("boats")).toBe(1);
    expect(skeletonCount("boats", { min: 0 })).toBe(0);
  });

  it("works with broken or blocked storage", () => {
    saved["skeleton-counts"] = "{oops";
    expect(skeletonCount("cups", { fallback: 3 })).toBe(3);
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    expect(() => rememberSkeletonCount("cups", 4)).not.toThrow();
    expect(skeletonCount("cups", { fallback: 3 })).toBe(3);
  });
});
