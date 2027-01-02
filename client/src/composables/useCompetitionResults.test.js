import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import CompetitionService from "@/services/CompetitionService";
import FishService from "@/services/FishService";
import ResultService from "@/services/ResultService";
import { toast } from "@/composables/useToast";
import { rememberLoaded } from "@/utils/loadedCompetition";
import { useCompetitionResults } from "./useCompetitionResults";

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock("vuetify", () => ({ useTheme: () => ({}) }));
vi.mock("@/composables/usePdfSettings", () => ({ usePdfSettings: () => ({}) }));
vi.mock("@/composables/useToast", () => ({
  showToast: vi.fn(),
  toast: { failed: vi.fn() },
}));
vi.mock("@/services/CompetitionService", () => ({
  default: { getById: vi.fn() },
}));
vi.mock("@/services/FishService", () => ({
  default: { list: vi.fn(async () => []) },
}));
vi.mock("@/services/ResultService", () => ({ default: { list: vi.fn() } }));

const race = (live_version) => ({
  _id: "c1",
  live_version,
  fishes: [{ id: 0, name: "Hauki", multiplier: 1 }],
});
const boats = (weights) => [
  {
    _id: "b1",
    boat_number: 1,
    captain_name: "Anna",
    returned: true,
    total_points: weights,
    fishes: [{ id: 0, weights }],
  },
];

describe("useCompetitionResults: what it asks the server for", () => {
  const asked = () =>
    [CompetitionService.getById, ResultService.list, FishService.list].map(
      ({ mock }) => mock.calls.length,
    );

  beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    rememberLoaded(null);
    CompetitionService.getById.mockImplementation(async () => race("v1"));
    ResultService.list.mockImplementation(async () => boats(900));
  });

  it("a refresh loads the results only after a change", async () => {
    const page = useCompetitionResults({ publicOnly: true });
    await page.load("c1");
    expect(asked()).toEqual([1, 1, 1]);
    page.lastUpdated.value = null;
    await page.load("c1", { quiet: true });
    expect(asked()).toEqual([2, 1, 1]);
    expect(page.lastUpdated.value).toBeInstanceOf(Date);
    expect(page.normal_points.value[0].total_points).toBe(900);

    CompetitionService.getById.mockImplementation(async () => race("v2"));
    ResultService.list.mockImplementation(async () => boats(1500));
    await page.load("c1", { quiet: true });
    expect(asked()).toEqual([3, 2, 2]);
    expect(page.normal_points.value[0].total_points).toBe(1500);

    await page.load("c1"); // asked for with the button
    expect(asked()).toEqual([4, 3, 3]);
  });

  it("the organizer's page uses the boats that were loaded just now", async () => {
    rememberLoaded({ ...race("v1"), signees: boats(900) });
    const page = useCompetitionResults();
    await page.load("c1", { opening: true });
    expect(asked()).toEqual([0, 0, 1]);
    expect(page.normal_points.value[0].total_points).toBe(900);
    await page.load("c1");
    expect(asked()).toEqual([1, 1, 2]);
  });

  it("tells when the competition isn't public", async () => {
    const page = useCompetitionResults({ publicOnly: true });
    const refused = (status) =>
      CompetitionService.getById.mockRejectedValue({ response: { status } });
    refused(404);
    await page.load("c1");
    expect(page.notFound.value).toBe(true);
    expect(toast.failed).not.toHaveBeenCalled();
    refused(500);
    await page.load("c1");
    expect(page.notFound.value).toBe(false);
    expect(toast.failed).toHaveBeenCalled();
  });
});
