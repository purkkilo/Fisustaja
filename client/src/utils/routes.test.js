import { describe, expect, it } from "vitest";
import { competitionPath, cupPath, legacyRedirect } from "./routes";

describe("routes", () => {
  it("builds competition and cup addresses", () => {
    expect(competitionPath("abc")).toBe("/c/abc/overview");
    expect(competitionPath("abc", "weighing")).toBe("/c/abc/weighing");
    expect(competitionPath("abc", "results", { tab: "stats" })).toEqual({
      path: "/c/abc/results",
      query: { tab: "stats" },
    });
    expect(cupPath("x1")).toBe("/cups/x1");
  });

  it("sends old addresses to the last competition", () => {
    expect(legacyRedirect("/weighting", "abc")).toBe("/c/abc/weighing");
    expect(legacyRedirect("/comp-settings", "abc")).toBe("/c/abc/settings");
    expect(legacyRedirect("/weighting", null)).toBe("/dashboard");
  });
});
