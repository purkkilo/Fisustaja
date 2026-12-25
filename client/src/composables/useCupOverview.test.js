import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import CompetitionService from "@/services/CompetitionService";
import CupService from "@/services/CupService";
import ResultService from "@/services/ResultService";
import { useCupOverview } from "./useCupOverview";

const { empty } = vi.hoisted(() => ({
  empty: () => ({ default: { list: vi.fn(async () => []) } }),
}));
vi.mock("@/i18n", () => ({ t: (key) => key }));
vi.mock("@/services/CompetitionService", empty);
vi.mock("@/services/ResultService", empty);
vi.mock("@/services/FishService", empty);
vi.mock("@/services/CupService", () => ({
  default: {
    getById: vi.fn(),
    updateValues: vi.fn(),
    addBoat: vi.fn(),
    updateBoat: vi.fn(),
    deleteBoat: vi.fn(),
  },
}));

describe("useCupOverview: how many competitions count", () => {
  let cup;
  beforeEach(async () => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    CompetitionService.list.mockResolvedValue(
      ["a", "b", "c"].map((_id) => ({
        _id,
        name: _id,
        status: "final",
        start_date: "2026-06-01",
        end_date: "2026-06-01",
        fishes: [],
        cup_participation_points: 5,
      })),
    );
    ResultService.list.mockResolvedValue(
      [30, 20, 10].map((cup_points_total, i) => ({
        competition_id: "abc"[i],
        boat_number: 1,
        captain_name: "A",
        returned: true,
        placement: 1,
        cup_points_total,
      })),
    );
    CupService.getById.mockResolvedValue({
      _id: "cup",
      role: "owner",
      name: "Cup",
      year: "2026",
      signees: [],
      meaningful_competitions: -1,
    });
    cup = useCupOverview();
    await cup.load("cup");
  });
  const total = () => cup.standings.value[0].final_cup_points;

  it("is saved and counted right away", async () => {
    expect(total()).toBe(60);
    await cup.saveCupDetails({ name: "Cup", year: "2026", limit: 2 });
    expect(CupService.updateValues).toHaveBeenCalledWith("cup", {
      $set: { name: "Cup", year: "2026", meaningful_competitions: 2 },
    });
    expect(total()).toBe(30 + 20 + 5); // the worst one: participation points
    expect(cup.selectedCompetitions.value).toBe(2);

    await cup.saveCupDetails({ name: "Cup", year: "2026", limit: null });
    expect(total()).toBe(60);
  });

  it("a new test mark loads the cup's competitions again", async () => {
    const details = { name: "Cup", year: "2026", limit: null };
    CompetitionService.list.mockClear();
    await cup.saveCupDetails({ ...details, isTest: true });
    expect(CupService.updateValues.mock.calls[0][1].$set.isTest).toBe(true);
    expect(CompetitionService.list).toHaveBeenCalledTimes(1);
  });

  it("can be more than the competitions so far", async () => {
    await cup.saveCupDetails({ name: "Cup", year: "2026", limit: 5 });
    expect(cup.selectedCompetitions.value).toBe(3);
    expect(total()).toBe(60);
  });

  it("isn't saved when nothing changed or it isn't a number", async () => {
    await cup.saveCupDetails({ name: "Cup", year: 2026, limit: null });
    await cup.saveCupDetails({ name: "Cup", year: "2026", limit: 0 });
    await cup.saveCupDetails({ name: "Cup", year: "2026", limit: NaN });
    expect(CupService.updateValues).not.toHaveBeenCalled();
  });
});

describe("useCupOverview: the cup's boats", () => {
  const boat = (boat_number, captain_name) => ({ boat_number, captain_name });
  const form = { boat_number: 2, captain_name: "matti", locality: "lahti" };
  let cup;
  beforeEach(async () => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    CompetitionService.list.mockResolvedValue([]);
    ResultService.list.mockResolvedValue([]);
    CupService.getById.mockResolvedValue({
      _id: "cup",
      role: "owner",
      signees: [boat(1, "A")],
    });
    cup = useCupOverview();
    await cup.load("cup");
  });
  const numbers = () => cup.signees.value.map((b) => b.boat_number);

  it("sends one boat, and shows what others added too", async () => {
    CupService.addBoat.mockResolvedValue([
      boat(1, "A"),
      boat(3, "Other laptop"),
      boat(2, "Matti"),
    ]);
    expect(await cup.addSignee(form)).toBe(true);
    expect(CupService.addBoat).toHaveBeenCalledWith(
      "cup",
      expect.objectContaining({ boat_number: 2, captain_name: "Matti" }),
    );
    expect(numbers()).toEqual([1, 2, 3]);

    CupService.updateBoat.mockResolvedValue([boat(1, "Matti")]);
    await cup.editSignee(cup.signees.value[0], form);
    const [id, number, details] = CupService.updateBoat.mock.calls[0];
    expect([id, number]).toEqual(["cup", 1]);
    expect(details).not.toHaveProperty("boat_number");

    CupService.deleteBoat.mockResolvedValue([]);
    await cup.deleteSignee(boat(1));
    expect(CupService.deleteBoat).toHaveBeenCalledWith("cup", 1);
    expect(numbers()).toEqual([]);
  });

  it("shows the boat that took the number on another laptop", async () => {
    CupService.addBoat.mockRejectedValue({
      response: { status: 409, data: { code: "boat-number-taken" } },
    });
    CupService.getById.mockResolvedValue({
      signees: [boat(1, "A"), boat(2, "Other laptop")],
    });
    expect(await cup.addSignee(form)).toBe(false);
    expect(cup.signeeError.value).toBe("errors.number-used");
    expect(numbers()).toEqual([1, 2]);
    expect(cup.nextBoatNumber()).toBe(3);
  });
});
