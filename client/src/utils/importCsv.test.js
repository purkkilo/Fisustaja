import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";
import {
  boatsFromCsv,
  boatsToImport,
  gramsFrom,
  templateColumns,
} from "./importCsv";

const rowsOf = (text, competition) => boatsFromCsv(text, competition).rows;

describe("boatsFromCsv, signing in", () => {
  const existing = [{ boat_number: 3, captain_name: "Jo Täällä" }];

  it("reads the app's own export (Finnish headers)", () => {
    const text =
      "\uFEFFVeneen numero;Kapteeni;Varakapteeni;Seura/Paikkakunta;Lähtöpaikka\r\n" +
      "1;matti virtanen;;Lahti;A\r\n" +
      "2;Liisa;Pekka;Heinola;\r\n";
    const rows = rowsOf(text, { existing });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      line: 2,
      ok: true,
      signee: {
        boat_number: 1,
        captain_name: "Matti Virtanen",
        temp_captain_name: "-",
        locality: "Lahti",
        starting_place: "A",
      },
    });
    expect(rows[1].signee.temp_captain_name).toBe("Pekka");
  });

  it("finds English headers in any order", () => {
    const [row] = rowsOf("Locality,Captain name,Boat number\nKuopio,Eka,7");
    expect(row.signee).toMatchObject({
      boat_number: 7,
      captain_name: "Eka",
      locality: "Kuopio",
    });
  });

  it("uses the export's column order without a header", () => {
    const [row] = rowsOf("5;Viides;;Lahti");
    expect(row).toMatchObject({ line: 1, ok: true });
    expect(row.signee.boat_number).toBe(5);
  });

  it("flags missing fields, taken numbers and numbers twice in the file", () => {
    const rows = rowsOf(
      "Nro;Kapteeni;Paikkakunta\n;Ilman numeroa;Lahti\n3;Vie;Lahti\n8;Eka;Lahti\n8;Toka;Lahti",
      { existing },
    );
    expect(rows[0].errors).toEqual([{ key: "errors.missing-number" }]);
    expect(rows[1].clash).toBe(existing[0]);
    expect(rows[2].ok).toBe(true);
    expect(rows[3].duplicate).toBe(true);
    expect(rows.map((r) => r.ok)).toEqual([false, false, true, false]);
  });
});

const species = [
  { id: 0, name: "Hauki" },
  { id: 1, name: "Hauki +5kg" },
  { id: 2, name: "Muut kalat" },
];
const read = (text, over) => boatsFromCsv(text, { species, ...over });

describe("gramsFrom", () => {
  it("reads grams, and kilos when told", () => {
    expect(gramsFrom("12 500")).toBe(12500);
    expect(gramsFrom("12\u00a0500 g")).toBe(12500);
    expect(gramsFrom("2,35 kg")).toBe(2350);
    expect(gramsFrom("2.35", "kg")).toBe(2350);
    expect(gramsFrom("900 g", "kg")).toBe(900);
    expect(gramsFrom("0")).toBe(0);
    expect(gramsFrom("-")).toBe(0);
    expect(gramsFrom(" ")).toBe(null);
  });

  it("doesn't guess what a decimal means in a column of grams", () => {
    for (const cell of ["1.250", "1,25", "-5", "DNF", "1.250,5 kg", "."]) {
      expect(gramsFrom(cell), cell).toBeNaN();
    }
  });
});

describe("boatsFromCsv, catches", () => {
  it("finds the species' columns and tells which are left out", () => {
    const { rows, weights, unknown } = read(
      "Sija;Nro;Kapteeni;Seura;Hauki (g);hauki+5KG (kg);MUUT KALAT;Suurin hauki;Pisteet\n" +
        "1;4;Anna;Lahti;3000;6,2;;2100;99",
    );
    expect(weights).toEqual([
      "Hauki (g)",
      "hauki+5KG (kg)",
      "MUUT KALAT",
      "Suurin hauki",
    ]);
    expect(unknown).toEqual(["Sija", "Pisteet"]);
    expect(rows[0].ok).toBe(true);
    expect(rows[0].catch).toEqual({
      fishes: [
        { id: 0, name: "Hauki", weights: 3000 },
        { id: 1, name: "Hauki +5kg", weights: 6200 },
      ],
      biggest: [{ id: 0, name: "Hauki", weights: 2100 }],
    });
  });

  it("a species called the biggest is a species", () => {
    const { rows } = boatsFromCsv("Nro;Kapteeni;Seura;Hauki suurin\n1;A;B;5", {
      species: [{ id: 7, name: "Hauki suurin" }],
    });
    expect(rows[0].catch.fishes[0].id).toBe(7);
  });

  it("the same species twice: the first column counts", () => {
    const { rows, unknown } = read(
      "Nro;Kapteeni;Seura;Hauki;Hauki (g)\n1;A;B;5;6",
    );
    expect(rows[0].catch.fishes).toHaveLength(1);
    expect(unknown).toEqual(["Hauki (g)"]);
  });

  it("flags what isn't a weight and too heavy a fish", () => {
    const { rows } = read(
      "Nro;Kapteeni;Seura;Hauki;Suurin hauki\n1;A;B;x;\n2;A;B;900;1000\n3;A;B;900;900",
    );
    expect(rows.map((r) => r.errors.map((e) => e.key))).toEqual([
      ["import-page.bad-weight"],
      ["import-page.too-heavy"],
      [],
    ]);
    expect(rows[0].errors[0].params).toEqual({ fish: "Hauki", value: "x" });
  });

  it("a signed boat gets its catch by the number, a weighed one doesn't", () => {
    const existing = [
      { _id: "a", boat_number: 1, captain_name: "Anna", locality: "Lahti" },
      { _id: "b", boat_number: 2, captain_name: "Bertta", returned: true },
      { _id: "c", boat_number: 3, captain_name: "Cecilia" },
    ];
    const parsed = read("Nro;Kapteeni;Hauki\n1;;700\n2;;800\n3;Joku muu;900", {
      existing,
    });
    expect(parsed.rows.map((r) => [r.ok, r.known])).toEqual([
      [true, true],
      [false, false],
      [false, false],
    ]);
    expect(boatsToImport(parsed, true)).toEqual([
      {
        details: { boat_number: 1 },
        returned: true,
        fishes: [{ id: 0, weights: 700 }],
        biggest: [],
      },
    ]);
    // the number and the weights are enough of a header
    expect(read("Nro;Hauki\n1;700", { existing }).rows[0].ok).toBe(true);
  });
});

describe("boatsToImport", () => {
  const text = "Nro;Kapteeni;Seura;Hauki\n1;Anna;Lahti;\n2;Bertta;Lahti;0";

  it("boats without weights came back, or are only signed in", () => {
    const returned = (...args) =>
      boatsToImport(read(...args), args[2] ?? true).map((b) => b.returned);
    expect(returned(text, {})).toEqual([true, true]);
    expect(returned(text, {}, false)).toEqual([false, true]);
    // no columns for weights: nobody has been weighed
    expect(returned("Nro;Kapteeni;Seura\n1;Anna;Lahti", {})).toEqual([false]);
  });

  it("leaves out a signed boat that has nothing new", () => {
    const existing = [{ boat_number: 1, captain_name: "Anna" }];
    const parsed = read(text, { existing });
    expect(boatsToImport(parsed, false)).toHaveLength(1);
    expect(boatsToImport(parsed, true)).toHaveLength(2);
  });
});

describe("templateColumns", () => {
  it("the filled file is read back", () => {
    const names = {
      "boat-number": "Veneen numero",
      "captain-name": "Kapteeni",
      "temp-captain-name": "Varakapteeni",
      "locality-team": "Seura/Paikkakunta",
      "starting-place": "Lähtöpaikka",
      team: "Tiimi",
      "import-page.biggest": "Suurin",
    };
    const columns = templateColumns(
      { fishes: species, isTeamCompetition: true },
      (key) => names[key],
    );
    const filled = {
      boat_number: 1,
      captain_name: "Anna",
      locality: "Lahti",
      team: "Uistin",
      "weight-1": 6000,
      "biggest-1": 6000,
    };
    const { rows, unknown } = read(toCsv([filled], columns));
    expect(unknown).toEqual([]);
    expect(rows[0].ok).toBe(true);
    expect(rows[0].signee.team).toBe("Uistin");
    expect(rows[0].catch.biggest).toEqual([
      { id: 1, name: "Hauki +5kg", weights: 6000 },
    ]);
  });
});
