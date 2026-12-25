import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import CompetitionService from "@/services/CompetitionService";
import CupService from "@/services/CupService";
import { useCompetitionForm } from "./useCompetitionForm";

vi.mock("vue-i18n", async (original) => ({
  ...(await original()),
  useI18n: () => ({ t: (key) => key }),
}));
vi.mock("@/services/CompetitionService", () => ({
  default: { list: vi.fn(async () => []), insertCompetitions: vi.fn() },
}));
vi.mock("@/services/CupService", () => ({ default: { list: vi.fn() } }));

const CUPS = [
  { _id: "a", name: "Alku Cup", year: "2026", role: "owner" },
  { _id: "v", name: "Vanha Cup", year: "2019", role: "organizer" },
  { _id: "p", name: "Punnittava Cup", year: "2027", role: "weigher" },
];

describe("useCompetitionForm", () => {
  let form;
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    CupService.list.mockResolvedValue(CUPS.map((c) => ({ ...c })));
    form = useCompetitionForm();
  });

  it("chooses the newest cup, not the last one by name", async () => {
    await form.loadCups();
    expect(form.cup.value._id).toBe("a");
    // a weigher can't add competitions to the cup
    expect(form.cups.value.map((c) => c._id)).toEqual(["a", "v"]);
  });

  it("chooses the cup the link asks for", async () => {
    await form.loadCups("v");
    expect(form.cup.value._id).toBe("v");
  });

  it("has nothing unsaved until something is changed", async () => {
    expect(form.hasUnsaved.value).toBe(false);
    await form.loadCups();
    expect(form.hasUnsaved.value).toBe(false);
    form.name.value = "Kisa";
    expect(form.hasUnsaved.value).toBe(true);
    form.name.value = "";
    expect(form.hasUnsaved.value).toBe(false);
  });

  it("keeps noticing what was typed while the cups were loading", async () => {
    const loading = form.loadCups();
    form.name.value = "Kisa";
    await loading;
    expect(form.hasUnsaved.value).toBe(true);
  });

  it("returns the created competition, with nothing left unsaved", async () => {
    form.name.value = "Kisa";
    form.locked.value = { basic: true, species: true, specs: true };
    CompetitionService.insertCompetitions.mockRejectedValueOnce(new Error("x"));
    expect(await form.submit()).toBe(null);
    expect(form.hasUnsaved.value).toBe(true);
    CompetitionService.insertCompetitions.mockResolvedValue({ _id: "new" });
    expect(await form.submit()).toEqual({ _id: "new" });
    expect(form.hasUnsaved.value).toBe(false);
  });
});
