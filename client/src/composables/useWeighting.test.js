import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useMainStore } from "@/store";
import CompetitionService from "@/services/CompetitionService";
import FishService from "@/services/FishService";
import ResultService from "@/services/ResultService";
import { useWeighting } from "./useWeighting";

vi.mock("@/services/CompetitionService", () => ({
  default: { getById: vi.fn() },
}));
vi.mock("@/services/FishService", () => ({
  default: { list: vi.fn(async () => []), insertFishes: vi.fn() },
}));
vi.mock("@/services/ResultService", () => ({
  default: { list: vi.fn(), weigh: vi.fn() },
}));

const boat = (n) => ({
  _id: `b${n}`,
  boat_number: n,
  captain_name: `Kippari ${n}`,
  competition_id: "c1",
  returned: false,
  fishes: [],
});

describe("useWeighting: changing the boat on the scale", () => {
  let weighing;

  beforeEach(async () => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    CompetitionService.getById.mockResolvedValue({
      _id: "c1",
      fishes: [{ id: 0, name: "Hauki", multiplier: 1, minsize: "40" }],
    });
    ResultService.list.mockResolvedValue([boat(3), boat(4)]);
    ResultService.weigh.mockImplementation(async (id, { fishes }) => ({
      result: { returned: true, fishes },
      status: "weighing",
    }));
    useMainStore();
    weighing = useWeighting();
    await weighing.start("c1");
  });

  const onList = (n) => weighing.signees.value.find((s) => s.boat_number === n);

  function typeForBoat3() {
    weighing.selectBoat(onList(3));
    weighing.weights.value[0].value = 1500;
    weighing.weights.value[0].parts = [1000, 500];
    weighing.biggestFishName.value = "Hauki";
    weighing.biggestFishWeight.value = "900";
  }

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
    expect(ResultService.weigh).toHaveBeenCalledWith("b4", {
      fishes: [{ id: 0, weights: 300 }],
    });
    expect(FishService.insertFishes).not.toHaveBeenCalled();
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
});
