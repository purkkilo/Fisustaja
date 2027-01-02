import { beforeEach, describe, expect, it, vi } from "vitest";

const pdf = vi.hoisted(() => ({}));
vi.mock("../i18n", () => ({ t: (key) => key }));
vi.mock("./helpers", () => ({
  createPdfDoc: async (orientation) => (pdf.orientation = orientation),
  addTitle: (doc, title, subtitle) => Object.assign(pdf, { title, subtitle }),
  addAutoTable: (doc, { head, body }) => Object.assign(pdf, { head, body }),
  addFooter: () => {},
  openPdfOnNewTab: (doc, name) => (pdf.name = name),
}));
import { boatRows, saveCupBoatsPdf, saveCupStandingsPdf } from "./cup";

const cup = { name: "Uistelucup", year: 2026 };
const race = (day, status) => ({
  key_name: `race-${day}`,
  name: `Race ${day}`,
  locality: "Kuopio",
  start_date: new Date(2026, 5, day),
  status,
});
const boat = (boat_number, more) => ({
  boat_number,
  captain_name: `Captain ${boat_number}`,
  temp_captain_name: "-",
  locality: "Kuopio",
  ...more,
});
beforeEach(() => Object.keys(pdf).forEach((key) => delete pdf[key]));

describe("the cup's standings as a PDF", () => {
  const standings = [
    boat(4, {
      final_placement: 1,
      cup_results: { "race-1": { points: 50.5, placement: 1 }, total: 50.5 },
    }),
  ];
  const options = {
    cup,
    standings,
    headers: [{ title: "placement", translate: true }, { title: "Kuopio" }],
    counted: 1,
  };

  it("has a boat's points in each competition and together", async () => {
    await saveCupStandingsPdf({
      ...options,
      competitions: [race(1, "final"), race(2, "final")],
      showCounted: true,
    });
    expect(pdf).toMatchObject({
      orientation: "portrait",
      title: "Uistelucup (2026)",
      subtitle: "results · 2.6.2026 · 1/2 comp.count taken-into-account",
      head: [["placement", "Kuopio"]],
      name: "2026_Cup_Tulokset.pdf",
    });
    expect(pdf.body).toEqual([
      ["1.", "(4)", "Captain 4", "Kuopio", "50,5p (1.)", "-", "50,5p"],
    ]);
  });

  it("tells when a competition isn't finished", async () => {
    const competitions = [race(1, "final"), race(2, "signing")];
    await saveCupStandingsPdf({
      ...options,
      competitions,
      showUnfinished: true,
    });
    expect(pdf.subtitle).toBe(
      "situation · 1.6.2026 · Race 1 (Kuopio) (1 comp.count not-finished)",
    );
  });
});

describe("the cup's boats as a PDF", () => {
  it("has every number, and empty rows for new boats", () => {
    const rows = boatRows([boat(1), boat(4)]);
    expect(rows.slice(0, 5)).toEqual([
      ["1", "Captain 1", "-", "Kuopio"],
      ["2*", "", "", ""],
      ["3*", "", "", ""],
      ["4", "Captain 4", "-", "Kuopio"],
      [5, "", "", ""],
    ]);
    expect(rows).toHaveLength(4 + 31);
    expect(boatRows([])).toHaveLength(20);
  });

  it("is made sideways when asked", async () => {
    await saveCupBoatsPdf({
      cup,
      competitions: [race(1, "final")],
      boats: [boat(1)],
      isLandscape: true,
    });
    expect(pdf).toMatchObject({
      orientation: "landscape",
      subtitle: "cup.to signees-signed",
      name: "2026_Cup_Ilmoittautuneet.pdf",
    });
  });
});
