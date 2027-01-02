import { beforeEach, describe, expect, it } from "vitest";
import { rememberLoaded, takeLoaded } from "./loadedCompetition";

describe("the competition that was loaded just now", () => {
  const boats = [{ _id: "b1", captain_name: "Anna" }];
  beforeEach(() => rememberLoaded({ _id: "c1", signees: boats }));

  it("is for the first page only", () => {
    expect(takeLoaded("c1").signees).toEqual(boats);
    expect(takeLoaded("c1")).toBeNull();
  });

  it("isn't given to another competition's page, or after it is forgotten", () => {
    expect(takeLoaded("c2")).toBeNull();
    expect(takeLoaded("c1")).toBeNull();
    rememberLoaded({ _id: "c1", signees: boats });
    rememberLoaded(null);
    expect(takeLoaded("c1")).toBeNull();
  });

  it("is a copy: changes to it don't show on the page", () => {
    takeLoaded("c1").signees[0].captain_name = "Bertta";
    expect(boats[0].captain_name).toBe("Anna");
  });
});
