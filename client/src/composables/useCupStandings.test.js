import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useMainStore } from "@/store";
import CupService from "@/services/CupService";
import CompetitionService from "@/services/CompetitionService";
import ResultService from "@/services/ResultService";
import { useCupStandings } from "./useCupStandings";

const { empty } = vi.hoisted(() => ({
  empty: () => ({ default: { list: vi.fn(async () => []) } }),
}));
vi.mock("@/i18n", () => ({ t: (key) => key }));
vi.mock("@/services/CompetitionService", empty);
vi.mock("@/services/ResultService", empty);
vi.mock("@/services/FishService", empty);
vi.mock("@/services/CupService", () => ({ default: { getById: vi.fn() } }));

describe("useCupStandings: the sidebar's selected cup", () => {
  let store;
  beforeEach(() => {
    setActivePinia(createPinia());
    store = useMainStore();
  });

  async function openCup(owner) {
    const cup = { _id: "c", name: "Cup", user_id: owner, signees: [] };
    CupService.getById.mockResolvedValue(cup);
    const standings = useCupStandings({ publicOnly: true });
    await standings.load("c");
    expect(standings.cup.value._id).toBe("c");
    return store.cup?._id ?? null;
  }

  it("is one's own cup, never someone else's public one", async () => {
    store.setSession({ _id: "me" });
    expect(await openCup("other")).toBe(null);
    expect(await openCup("me")).toBe("c");
  });

  it("can be anyone's for an admin, and is none without a login", async () => {
    expect(await openCup(undefined)).toBe(null);
    store.setSession({ _id: "me", is_admin: true });
    expect(await openCup("other")).toBe("c");
  });
});

describe("useCupStandings: test competitions", () => {
  const competition = (_id, isTest) => ({
    _id,
    isTest,
    status: "final",
    start_date: "2026-06-01",
    end_date: "2026-06-01",
    fishes: [],
  });
  const result = (competition_id, boat_number) => ({
    competition_id,
    boat_number,
    captain_name: "A",
    returned: true,
    placement: 1,
    cup_points_total: 10,
  });
  async function load(cup, competitions) {
    CupService.getById.mockResolvedValue({ _id: "c", signees: [], ...cup });
    CompetitionService.list.mockResolvedValue(competitions);
    ResultService.list.mockResolvedValue([result("a", 1), result("b", 2)]);
    const standings = useCupStandings();
    await standings.load("c");
    return standings;
  }
  const ids = (list) => list.value.map((c) => c._id);
  beforeEach(() => setActivePinia(createPinia()));

  it("aren't counted in a real cup, nor are their boats", async () => {
    const cup = await load({}, [competition("a"), competition("b", true)]);
    expect(ids(cup.allCompetitions)).toEqual(["a"]);
    expect(ids(cup.testCompetitions)).toEqual(["b"]);
    expect(ids(cup.competitions)).toEqual(["a"]);
    expect(cup.allResults.value.map((r) => r.boat_number)).toEqual([1]);
    expect(cup.missingBoats.value).toEqual(["(1) - A"]);
  });

  it("are counted in a test cup", async () => {
    const cup = await load({ isTest: true }, [
      competition("a", true),
      competition("b", true),
    ]);
    expect(ids(cup.competitions)).toEqual(["a", "b"]);
    expect(cup.testCompetitions.value).toEqual([]);
  });
});
