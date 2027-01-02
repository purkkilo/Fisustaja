import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useMainStore } from "@/store";
import CompetitionService from "@/services/CompetitionService";
import CupService from "@/services/CupService";
import ResultService from "@/services/ResultService";
import { fakeStorage } from "@/utils/fakeStorage";
import { rememberLoaded } from "@/utils/loadedCompetition";
import { useSigning } from "./useSigning";

vi.mock("@/i18n", () => ({ t: (key) => key }));
vi.mock("@/services/CompetitionService", () => ({
  default: { getById: vi.fn() },
}));
vi.mock("@/services/CupService", () => ({ default: { getById: vi.fn() } }));
vi.mock("@/services/ResultService", () => ({ default: { list: vi.fn() } }));

const race = { _id: "c1", isCupCompetition: true, cup_id: "cup1" };
const boat = (n, more) => ({
  _id: `b${n}`,
  boat_number: n,
  captain_name: `Kippari ${n}`,
  returned: false,
  fishes: [],
  ...more,
});

describe("useSigning: what it asks the server for", () => {
  let signing;
  const asked = () => [
    CompetitionService.getById.mock.calls.length,
    ResultService.list.mock.calls.length,
    CupService.getById.mock.calls.length,
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("localStorage", fakeStorage());
    setActivePinia(createPinia());
    rememberLoaded(null);
    CompetitionService.getById.mockImplementation(async () => ({ ...race }));
    CupService.getById.mockImplementation(async () => ({
      _id: "cup1",
      signees: [boat(9)],
    }));
    ResultService.list.mockResolvedValue([boat(1)]);
    signing = useSigning();
  });

  it("only the cup, when the boats were loaded just now", async () => {
    rememberLoaded({ ...race, signees: [boat(1)] });
    await signing.load("c1", { opening: true });
    expect(asked()).toEqual([0, 0, 1]);
    expect(useMainStore().competition.signees).toHaveLength(1);
    expect(signing.findFromCup(9).captain_name).toBe("Kippari 9");

    // the button asks for all of it
    await signing.load();
    expect(asked()).toEqual([1, 1, 2]);
  });

  it("everything, when they weren't", async () => {
    await signing.load("c1", { opening: true });
    expect(asked()).toEqual([1, 1, 1]);
  });

  it("the cup again only after the signed boats have changed", async () => {
    await signing.load("c1");
    ResultService.list.mockResolvedValue([
      boat(1, { returned: true, fishes: [{ id: 0, weights: 900 }] }),
    ]);
    await signing.refresh(); // weighed on another laptop
    expect(asked()).toEqual([2, 2, 1]);
    expect(useMainStore().competition.signees[0].returned).toBe(true);

    ResultService.list.mockResolvedValue([boat(1), boat(2)]);
    await signing.refresh();
    expect(asked()).toEqual([3, 3, 2]);
    ResultService.list.mockResolvedValue([
      boat(1, { captain_name: "Uusi" }),
      boat(2),
    ]);
    await signing.refresh();
    expect(asked()).toEqual([4, 4, 3]);
  });

  it("is busy while it loads", async () => {
    expect(signing.busy.value).toBe(false);
    const loading = signing.load("c1", { quiet: true });
    expect(signing.busy.value).toBe(true);
    await loading;
    expect(signing.busy.value).toBe(false);
  });
});
