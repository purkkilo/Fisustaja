import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick } from "vue";
import { createPinia, setActivePinia } from "pinia";
import { useMainStore } from "@/store";
import CompetitionService from "@/services/CompetitionService";
import FishService from "@/services/FishService";
import ResultService from "@/services/ResultService";
import { useWeighting } from "./useWeighting";
import { useOutbox } from "./useOutbox";
import { fakeStorage } from "@/utils/fakeStorage";
import { rememberLoaded } from "@/utils/loadedCompetition";

vi.mock("@/services/CompetitionService", () => ({
  default: { getById: vi.fn() },
}));
vi.mock("@/services/FishService", () => ({
  default: { list: vi.fn(async () => []), saveBiggest: vi.fn() },
}));
vi.mock("@/services/ResultService", () => ({
  default: { list: vi.fn(), weigh: vi.fn() },
}));

vi.mock("@/i18n", () => ({ t: (key) => key }));

const boat = (n) => ({
  _id: `b${n}`,
  boat_number: n,
  captain_name: `Kippari ${n}`,
  competition_id: "c1",
  returned: false,
  fishes: [],
});

describe("useWeighting: changing the boat on the scale", () => {
  let weighing, scope;

  beforeEach(async () => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    vi.stubGlobal("localStorage", fakeStorage());
    CompetitionService.getById.mockResolvedValue({
      _id: "c1",
      fishes: [{ id: 0, name: "Hauki", multiplier: 1, minsize: "40" }],
    });
    ResultService.list.mockResolvedValue([boat(3), boat(4)]);
    ResultService.weigh.mockImplementation(async (id, { fishes }) => ({
      result: { returned: true, fishes },
      status: "weighing",
    }));
    await open();
  });
  afterEach(() => {
    scope.stop();
    useOutbox().setUser(null);
  });

  /** Opens the page, as after a reload when it was open already. */
  async function open() {
    useMainStore().setSession({ _id: "u1" });
    useOutbox().setUser("u1");
    scope = effectScope();
    weighing = scope.run(() => useWeighting());
    await weighing.start("c1");
  }

  it("asks only for the biggest fishes when the boats were loaded just now", async () => {
    const loaded = {
      _id: "c1",
      live_version: "v1",
      fishes: [{ id: 0, name: "Hauki", multiplier: 1 }],
      signees: [boat(3)],
    };
    const openAfterLayout = () => {
      vi.clearAllMocks();
      useMainStore().refreshCompetition(loaded);
      return weighing.start("c1");
    };
    FishService.list.mockResolvedValue([{ boat_number: 3, weight: 900 }]);
    rememberLoaded(loaded);
    const opening = openAfterLayout();
    expect(weighing.busy.value).toBe(true);
    await opening;
    expect(weighing.busy.value).toBe(false);
    expect(CompetitionService.getById).not.toHaveBeenCalled();
    expect(ResultService.list).not.toHaveBeenCalled();
    expect(weighing.biggestFishes.value).toHaveLength(1);
    expect(weighing.signees.value).toHaveLength(1);

    // from another page, a moment later
    await openAfterLayout();
    expect(CompetitionService.getById).toHaveBeenCalledTimes(1);
    expect(ResultService.list).toHaveBeenCalledTimes(1);
    FishService.list.mockResolvedValue([]);
  });

  const onList = (n) => weighing.signees.value.find((s) => s.boat_number === n);

  function typeForBoat3() {
    weighing.selectBoat(onList(3));
    weighing.weights.value[0].value = 1500;
    weighing.weights.value[0].parts = [1000, 500];
    weighing.biggestFishName.value = "Hauki";
    weighing.biggestFishWeight.value = "900";
  }

  it("kilos aren't saved as grams, and aren't lost either", async () => {
    weighing.selectBoat(onList(3));
    weighing.weights.value[0].value = "1,5";
    weighing.biggestFishName.value = "Hauki";
    weighing.biggestFishWeight.value = "1,5";
    expect(weighing.weightCheck.value.problem).toBe("not-grams");
    expect(weighing.totalPoints.value).toBe(0);
    expect(weighing.hasUnsaved.value).toBe(true);
    expect(weighing.isNewBiggest.value).toBe(false);

    weighing.weights.value[0].value = 1500;
    weighing.biggestFishWeight.value = "1500";
    expect(weighing.weightCheck.value).toEqual({ problem: null, heavy: [] });
  });

  it("starts the next boat with an empty form", () => {
    typeForBoat3();
    weighing.selectBoat(onList(4));
    expect(weighing.weights.value[0].value).toBeNull();
    expect(weighing.weights.value[0].parts).toEqual([]);
    expect(weighing.biggestFishName.value).toBeNull();
    expect(weighing.biggestFishWeight.value).toBeNull();
  });

  it("saves only the next boat's own catch", async () => {
    typeForBoat3();
    weighing.selectBoat(onList(4));
    weighing.weights.value[0].value = 300;
    await weighing.saveCatch();
    expect(ResultService.weigh).toHaveBeenCalledWith(
      "b4",
      expect.objectContaining({
        fishes: [{ id: 0, weights: 300 }],
        expected: [{ returned: false }],
      }),
    );
    expect(FishService.saveBiggest).not.toHaveBeenCalled();
  });

  it("knows when the boat has unsaved weights", async () => {
    weighing.selectBoat(onList(3));
    expect(weighing.hasUnsaved.value).toBe(false);
    weighing.weights.value[0].value = 700;
    expect(weighing.hasUnsaved.value).toBe(true);
    await weighing.saveCatch();
    expect(weighing.hasUnsaved.value).toBe(false);

    // a weighed boat opened again, nothing changed
    weighing.selectBoat(onList(3));
    expect(weighing.hasUnsaved.value).toBe(false);
    weighing.biggestFishWeight.value = "500";
    expect(weighing.hasUnsaved.value).toBe(true);
  });

  it("keeps the typed weights over a reload", async () => {
    typeForBoat3();
    await nextTick();
    // a reload doesn't close the page in order: nothing is cleaned up
    setActivePinia(createPinia());
    await open();
    expect(weighing.selectedBoat.value.boat_number).toBe(3);
    expect(weighing.weights.value[0]).toMatchObject({
      value: 1500,
      parts: [1000, 500],
    });
    expect(weighing.biggestFishWeight.value).toBe("900");
    expect(weighing.hasUnsaved.value).toBe(true);

    FishService.saveBiggest.mockResolvedValue({ boat_number: 3, fish_id: 0 });
    await weighing.saveCatch();
    await nextTick();
    await open();
    expect(weighing.selectedBoat.value).toBeNull();
  });

  it("forgets them when the page is left, but not when logged out", async () => {
    typeForBoat3();
    await nextTick();
    scope.stop(); // after the "unsaved" question
    await open();
    expect(weighing.selectedBoat.value).toBeNull();

    typeForBoat3();
    await nextTick();
    useMainStore().clearSession();
    scope.stop();
    await open();
    expect(weighing.weights.value[0].value).toBe(1500);
  });

  it("goes on with the next boat when there is no connection", async () => {
    ResultService.weigh.mockRejectedValue(new Error("timeout"));
    typeForBoat3();
    FishService.saveBiggest.mockRejectedValue(new Error("timeout"));
    const saved = await weighing.saveCatch();
    expect(saved).toMatchObject({ queued: true, boat: { boat_number: 3 } });
    expect(weighing.selectedBoat.value).toBeNull();
    const shown = () => ({
      returned: onList(3).returned,
      points: onList(3).total_points,
      biggest: weighing.biggestByName.value.Hauki,
    });
    const asSaved = {
      returned: true,
      points: 1500,
      biggest: { weight: 900, boat_number: 3 },
    };
    expect(shown()).toEqual(asSaved);

    // also in a list loaded before the server has it
    ResultService.list.mockResolvedValue([boat(3), boat(4)]);
    await weighing.refresh();
    expect(shown()).toEqual(asSaved);
  });

  it("keeps the weights in the form when the server refuses them", async () => {
    ResultService.weigh.mockRejectedValue({ response: { status: 400 } });
    weighing.selectBoat(onList(3));
    weighing.weights.value[0].value = 700;
    expect(await weighing.saveCatch()).toBeNull();
    expect(weighing.weights.value[0].value).toBe(700);
    expect(onList(3).returned).toBe(false);
  });

  it("shows the other laptop's weighing on a conflict", async () => {
    const theirs = { returned: true, fishes: [{ id: 0, weights: 5 }] };
    ResultService.weigh.mockRejectedValue({
      response: {
        status: 409,
        data: { code: "weighed-elsewhere", result: theirs },
      },
    });
    weighing.selectBoat(onList(3));
    weighing.weights.value[0].value = 700;
    expect(await weighing.saveCatch()).toBeNull();
    expect(onList(3)).toMatchObject(theirs);
    expect(useOutbox().items.value[0].state).toBe("conflict");
  });
});
