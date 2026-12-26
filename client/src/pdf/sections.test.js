import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../i18n", () => ({ default: {}, t: (key) => key }));
vi.mock("../utils/charts", () => ({}));
vi.mock("./helpers", () => ({
  addTitle: vi.fn(() => 48),
  addSectionTitle: vi.fn((doc, label, y) => y + 7),
  addAutoTable: vi.fn(),
}));

import { addAutoTable, addSectionTitle, addTitle } from "./helpers";
import {
  biggestOfSpecies,
  columnsTeam,
  rowsNormalFishes,
  rowsNormalPoints,
  rowsTeam,
  tableWriter,
} from "./sections";
import { calculateTeamResults } from "../utils/results";

describe("PDF rows", () => {
  it("prints the team results as they are calculated", () => {
    const teams = calculateTeamResults([
      { captain_name: "Matti", team: "Hauet", total_points: 100 },
      { captain_name: "Liisa", team: "Hauet", total_points: 50 },
    ]);
    const rows = rowsTeam(teams);
    expect(rows).toEqual([["1.", "Hauet", "Matti", "Liisa", "-", "150"]]);
    expect(rows[0]).toHaveLength(columnsTeam().length);
  });

  it("leaves the placement of a boat on the water empty", () => {
    const boat = { boat_number: 4, placement: null, total_points: 0 };
    expect(rowsNormalPoints([boat], {})[0][0]).toBe("–");
  });

  it("prints a dash for a species the boat didn't catch", () => {
    const boat = {
      placement: 1,
      boat_number: 4,
      captain_name: "Matti",
      total_points: 500,
      fishes: [
        { id: 0, weights: 500 },
        { id: 1, weights: "-" },
      ],
    };
    const fishes = [{ id: 0 }, { id: 1 }, { id: 2 }];
    expect(rowsNormalFishes([boat], { fishes })).toEqual([
      ["1.", "(4)", "Matti", "500", "-", "-", "500"],
    ]);
  });

  it("works out one species without touching the tables on screen", () => {
    const fishes = [
      { name: "Hauki", weight: 900, placement: 7 },
      { name: "Kuha", weight: 2000, placement: 1 },
      { name: "Hauki", weight: 1500, placement: 3 },
    ];
    const amounts = [
      { name: "Kuha", boat_number: 1, weight: 2000, placement: 5 },
    ];

    const hauki = biggestOfSpecies(fishes, amounts, "Hauki");
    expect(hauki.fishes.map((f) => [f.placement, f.weight])).toEqual([
      [1, 1500],
      [2, 900],
    ]);
    expect(hauki.amounts).toEqual([]);
    const kuha = biggestOfSpecies(fishes, amounts, "Kuha");
    expect(kuha.amounts.map((a) => a.placement)).toEqual([1]);

    expect(fishes.map((f) => f.placement)).toEqual([7, 1, 3]);
    expect(amounts[0].placement).toBe(5);
  });
});

describe("tableWriter", () => {
  let doc;
  beforeEach(() => {
    vi.clearAllMocks();
    doc = {
      addPage: vi.fn(),
      internal: { pageSize: { getHeight: () => 297 } },
      lastAutoTable: { finalY: 100 },
    };
  });
  const table = { heading: "A", columns: ["x"], rows: [["1"]] };

  it("starts a page for each table and skips empty ones", () => {
    const writer = tableWriter(doc, { title: "Kisa" });
    writer.table({ ...table, rows: [] });
    expect(writer.started).toBe(false);
    writer.table(table);
    expect(doc.addPage).not.toHaveBeenCalled();
    writer.table(table);
    expect(doc.addPage).toHaveBeenCalledTimes(1);
    expect(addAutoTable).toHaveBeenCalledTimes(2);
  });

  it("puts the same subject's next table under the last when it fits", () => {
    const writer = tableWriter(doc, { title: "Kisa" });
    writer.table(table);
    writer.table({ ...table, continues: true });
    expect(doc.addPage).not.toHaveBeenCalled();
    expect(addTitle).toHaveBeenCalledTimes(1);
    expect(addSectionTitle).toHaveBeenLastCalledWith(doc, "A", 114);

    doc.lastAutoTable.finalY = 240;
    writer.table({ ...table, continues: true });
    expect(doc.addPage).toHaveBeenCalledTimes(1);
  });
});
