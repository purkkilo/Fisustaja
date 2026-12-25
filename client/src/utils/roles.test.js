import { describe, expect, it } from "vitest";
import { isOrganizer, isOwner, isShared } from "./roles";

describe("roles", () => {
  it("each role may do what the ones below it may", () => {
    const may = (role) =>
      [isOwner, isOrganizer, isShared].map((check) => check({ role }));
    expect(may("owner")).toEqual([true, true, false]);
    expect(may("organizer")).toEqual([false, true, true]);
    expect(may("weigher")).toEqual([false, false, true]);
    expect(may(undefined)).toEqual([false, false, false]);
    expect(isOrganizer(null)).toBe(false);
  });
});
