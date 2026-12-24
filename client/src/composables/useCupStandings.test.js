import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useMainStore } from "@/store";
import CupService from "@/services/CupService";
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
