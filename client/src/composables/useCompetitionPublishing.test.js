import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import CompetitionService from "@/services/CompetitionService";
import ResultService from "@/services/ResultService";
import { confirm } from "@/plugins/alerts";
import { useMainStore } from "@/store";
import { useCompetitionPublishing } from "./useCompetitionPublishing";

vi.mock("@/i18n", () => ({ t: (key) => key }));
vi.mock("@/plugins/alerts", () => ({ confirm: vi.fn() }));
vi.mock("@/services/CompetitionService", () => ({
  default: { setFinal: vi.fn() },
}));
vi.mock("@/services/ResultService", () => ({ default: { list: vi.fn() } }));

describe("finishing and opening a competition", () => {
  let store, setFinished;
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.resetAllMocks();
    store = useMainStore();
    store.refreshCompetition({ _id: "c1", status: "weighing" });
    ({ setFinished } = useCompetitionPublishing());
    CompetitionService.setFinal.mockImplementation(async (id, final) =>
      final ? "final" : "all-in",
    );
    ResultService.list.mockResolvedValue([{ returned: true }]);
  });

  it("doesn't ask when every boat has been weighed", async () => {
    expect(await setFinished(true)).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    expect(store.competition.status).toBe("final");
  });

  it("asks when a boat hasn't been weighed", async () => {
    ResultService.list.mockResolvedValue([{ returned: true }, {}]);
    confirm.mockRejectedValueOnce();
    expect(await setFinished(true)).toBe(false);
    expect(CompetitionService.setFinal).not.toHaveBeenCalled();
    confirm.mockResolvedValueOnce(true);
    expect(await setFinished(true)).toBe(true);
  });

  it("always asks before opening", async () => {
    store.competition.status = "final";
    confirm.mockRejectedValueOnce();
    expect(await setFinished(false)).toBe(false);
    expect(store.competition.status).toBe("final");
    confirm.mockResolvedValueOnce(true);
    expect(await setFinished(false)).toBe(true);
    expect(store.competition.status).toBe("all-in");
  });
});
