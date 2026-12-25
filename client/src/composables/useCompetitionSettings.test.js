import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useMainStore } from "@/store";
import CompetitionService from "@/services/CompetitionService";
import CupService from "@/services/CupService";
import { scored } from "@/utils/serverScoring.testutil";
import { useCompetitionSettings } from "./useCompetitionSettings";

vi.mock("@/services/CompetitionService", () => ({
  default: { updateCompetition: vi.fn(), getById: vi.fn() },
}));
vi.mock("@/services/CupService", () => ({
  default: { list: vi.fn(async () => []), getById: vi.fn() },
}));

const t = (key) => key;
const catches = () => [
  {
    boat_number: 1,
    returned: true,
    fishes: [
      { id: 0, weights: 1000 },
      { id: 2, weights: 100 },
    ],
  },
];

describe("useCompetitionSettings: fish species", () => {
  let store;
  let settings;

  beforeEach(async () => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    store = useMainStore();
    store.refreshCompetition({
      _id: "c1",
      name: "Kisa",
      locality: "Lahti",
      isCupCompetition: false,
      start_date: "2026-06-01T05:00:00.000Z",
      end_date: "2026-06-01T11:00:00.000Z",
      start_time: "08:00",
      end_time: "14:00",
      fishes: [
        { id: 0, name: "Hauki", multiplier: 1, minsize: "40" },
        { id: 1, name: "Kuha", multiplier: 2, minsize: "42" },
        { id: 2, name: "Ahven", multiplier: 4, minsize: "0" },
      ],
      signees: catches(),
    });
    settings = useCompetitionSettings();
    await settings.load("c1");
  });

  // what the server would score with the species last saved
  const points = () => {
    const saved = CompetitionService.updateCompetition.mock.lastCall[1];
    return scored(saved, catches())[0].total_points;
  };

  it("keeps the points when saved again after deleting a species", async () => {
    settings.startEditing();
    settings.removeFish(1);
    expect(await settings.save(t)).toBe(true);
    expect(points()).toBe(1400);

    settings.startEditing();
    expect(await settings.save(t)).toBe(true);
    expect(points()).toBe(1400);
    expect(store.competition.fishes.map((f) => f.id)).toEqual([0, 2]);
  });

  it("keeps the points when saved again after reordering", async () => {
    settings.startEditing();
    settings.fishes.value.reverse();
    await settings.save(t);
    settings.startEditing();
    await settings.save(t);
    expect(points()).toBe(1400);
    expect(store.competition.fishes.map((f) => f.name)).toEqual([
      "Ahven",
      "Kuha",
      "Hauki",
    ]);
  });

  it("does not give a deleted species' catches to a new one", async () => {
    settings.startEditing();
    settings.removeFish(2);
    await settings.save(t);
    settings.startEditing();
    settings.addFish();
    expect(settings.fishes.value.at(-1).id).toBe(3);
  });

  it("a test is not public any more", async () => {
    store.competition.isPublic = true;
    settings.startEditing();
    settings.isTest.value = true;
    expect(settings.hasUnsaved.value).toBe(true);
    expect(await settings.save(t)).toBe(true);
    expect(store.competition).toMatchObject({ isTest: true, isPublic: false });
  });

  it("shows a competition that was finished on another laptop", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    CompetitionService.updateCompetition.mockRejectedValueOnce({
      response: { status: 409, data: { code: "competition-locked" } },
    });
    settings.startEditing();
    settings.name.value = "Toinen";
    expect(await settings.save(t)).toBe(false);
    expect(store.competition.status).toBe("final");
    // what was typed is there when the competition is opened
    expect(settings.name.value).toBe("Toinen");
  });

  it("keeps a cup that isn't shared with the user", async () => {
    Object.assign(store.competition, {
      isCupCompetition: true,
      cup_id: "theirs",
      role: "organizer",
    });
    CupService.list.mockResolvedValueOnce([
      { _id: "w", name: "W", year: "2027", role: "weigher" },
    ]);
    CupService.getById.mockResolvedValueOnce({ _id: "theirs", year: "2026" });
    settings = useCompetitionSettings();
    await settings.load("c1");
    expect(settings.cups.value.map((c) => c._id)).toEqual(["theirs"]);
    expect(settings.cup.value._id).toBe("theirs");
  });

  it("knows when the form has unsaved changes", () => {
    settings.startEditing();
    expect(settings.hasUnsaved.value).toBe(false);
    settings.name.value = "Toinen";
    expect(settings.hasUnsaved.value).toBe(true);
    settings.cancelEditing();
    expect(settings.hasUnsaved.value).toBe(false);
  });
});
