import { describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { useCupStats } from "./useCupStats";

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key) => key }) }));

describe("useCupStats", () => {
  const props = {
    // only the counted competitions
    competitions: [
      {
        _id: "done",
        name: "Kesäkisa",
        fishes: [{ id: 0, name: "Hauki", color: "#EF5350" }],
      },
    ],
    all_signees: [
      { competition_id: "done", fishes: [{ id: 0, weights: 3000 }] },
    ],
    // of every competition of the cup, biggest first
    biggest_fishes: [
      { competition_id: "running", name: "Hauki", weight: 9000 },
      { competition_id: "done", name: "Hauki", weight: 2000 },
    ],
    biggest_amounts: [
      { competition_id: "running", name: "Hauki", weight: 9900 },
      { competition_id: "done", name: "Hauki", weight: 3000 },
    ],
  };
  const stats = useCupStats(props, ref({ primary: "#000000" }));

  it("leaves the competitions that aren't counted out", () => {
    const [fish] = stats.cup_biggest_fishes.value;
    expect([fish.weight, fish.competition_name]).toEqual([2000, "Kesäkisa"]);
    expect(stats.cup_biggest_amounts.value.map((a) => a.weight)).toEqual([
      3000,
    ]);
  });

  it("draws a species in its own colour", () => {
    const [set] = stats.total_fishes_chart_data.value.datasets;
    expect(set.backgroundColor).toEqual(["#EF5350"]);
  });
});
