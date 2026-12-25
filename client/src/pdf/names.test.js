import { describe, expect, it, vi } from "vitest";

vi.mock("../i18n", () => ({
  default: { global: { locale: { value: "fi" } } },
  t: (key) => key,
}));
vi.mock("../utils/charts", () => ({}));
vi.mock("./helpers", () => ({}));

import { resultsTable, weightTables, yearsOf } from "./names";

const row = (start_date, over = {}) => ({
  boat_number: 7,
  captain_name: "Ari Virtanen",
  placement: 2,
  boats: 64,
  total_points: 950,
  competition: {
    name: "Kisa",
    locality: "Kuopio",
    start_date,
    status: "final",
  },
  ...over,
});

describe("PDF of the picked results", () => {
  it("years", () => {
    const [a, b] = [row("2024-06-01"), row("2026-06-01")];
    expect(yearsOf([b])).toBe("2026");
    expect(yearsOf([b, a])).toBe("2024–2026");
  });

  it("one person's results have no captain column", () => {
    const { columns, body } = resultsTable([row("2026-06-01")], "Ari Virtanen");
    expect(body).toEqual([
      ["Kisa", "1.6.2026", "7", "Kuopio", "2\u00a0/\u00a064", "950"],
    ]);
    expect(columns).toHaveLength(body[0].length);
  });

  it("different people: the captain is named", () => {
    const { columns, body } = resultsTable([row("2026-06-01")], "");
    expect(body[0][3]).toBe("Ari Virtanen");
    const withMate = row("2026-06-01", { temp_captain_name: "Liisa Laine" });
    expect(resultsTable([withMate], "").body[0][3]).toBe(
      "Ari Virtanen\ntemp-captain-name: Liisa Laine",
    );
    expect(columns).toHaveLength(body[0].length);
  });

  describe("fish weights", () => {
    const caught = (...fishes) =>
      row("2026-06-01", {
        catch: fishes.map(([name, weights]) => ({ name, weights })),
      });
    const rows = [
      caught(["Hauki", 900], ["Kuha", 300]),
      caught(["Kuha", 200], ["Ahven", 50]),
    ];

    it("each competition has its species and total", () => {
      const [table, ...rest] = weightTables(rows, "Ari Virtanen", 5);
      expect(rest).toEqual([]);
      expect(table.columns.map((c) => c.title).slice(2)).toEqual([
        "Hauki (g)",
        "Kuha (g)",
        "Ahven (g)",
        "total-big (g)",
      ]);
      expect(table.body.map((r) => r.slice(2))).toEqual([
        ["900", "300", "–", "1\u00a0200"],
        ["–", "200", "50", "250"],
        ["900", "500", "50", "1\u00a0450"],
      ]);
      expect(table.totals).toBe(true);
    });

    it("species that don't fit go to another table, the total last", () => {
      const parts = weightTables(rows, "", 2);
      expect(parts.map((p) => p.columns.map((c) => c.title).slice(3))).toEqual([
        ["Hauki (g)", "Kuha (g)"],
        ["Ahven (g)", "total-big (g)"],
      ]);
      for (const { columns, body } of parts) {
        for (const line of body) expect(line).toHaveLength(columns.length);
      }
    });

    it("one result has no totals, no catch has no table", () => {
      expect(weightTables([rows[0]], "Ari", 5)[0].body).toHaveLength(1);
      expect(weightTables([row("2026-06-01")], "Ari", 5)).toEqual([]);
    });
  });

  it("an unfinished competition's placement is provisional", () => {
    const going = row("2026-06-01");
    going.competition.status = "weighing";
    const onWater = { ...going, placement: null };
    const { body } = resultsTable([going, onWater], "Ari Virtanen");
    expect(body.map((r) => r[4])).toEqual([
      "2\u00a0/\u00a064 (names-page.provisional)",
      "–",
    ]);
  });
});
