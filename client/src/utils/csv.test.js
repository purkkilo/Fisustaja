import { describe, expect, it } from "vitest";
import { parseCsv, toCsv } from "./csv";

describe("toCsv", () => {
  const columns = [
    { key: "boat_number", title: "Nro" },
    { key: "captain_name", title: "Kapteeni" },
  ];

  it("writes a header and one line per row with semicolons", () => {
    expect(
      toCsv(
        [
          { boat_number: 1, captain_name: "Liisa" },
          { boat_number: 2, captain_name: "Matti" },
        ],
        columns,
      ),
    ).toBe("Nro;Kapteeni\r\n1;Liisa\r\n2;Matti");
  });

  it("quotes values containing separators, quotes or newlines", () => {
    expect(
      toCsv([{ boat_number: 3, captain_name: 'Ville "Vippa"; Oy' }], columns),
    ).toBe('Nro;Kapteeni\r\n3;"Ville ""Vippa""; Oy"');
  });

  it("leaves missing values empty", () => {
    expect(toCsv([{ boat_number: 4 }], columns)).toBe("Nro;Kapteeni\r\n4;");
  });
});

describe("names that look like formulas", () => {
  const columns = [{ key: "name", title: "Nimi" }];
  const cellOf = (name) => toCsv([{ name }], columns).split("\r\n")[1];
  const formulas = ["=1+1", "+358", "-2+3", "@SUM(A1)", "\t=1+1"];

  it("are written as text", () => {
    for (const name of formulas) expect(cellOf(name)).toBe(`'${name}`);
    expect(cellOf('=HYPERLINK("x";"y")')).toBe(`"'=HYPERLINK(""x"";""y"")"`);
  });

  it("leaves other values as they are", () => {
    for (const value of ["-", "Matti", "A-P", "'Vippa'", -5, 0]) {
      expect(cellOf(value)).toBe(String(value));
    }
  });

  it("are read back the same", () => {
    for (const name of [...formulas, "-", "'Vippa'"]) {
      expect(parseCsv(toCsv([{ name }], columns))[1]).toEqual([name]);
    }
  });
});

describe("parseCsv", () => {
  it("reads semicolon files with quotes, a BOM and CRLF", () => {
    const text =
      '\uFEFFNro;Nimi\r\n1;"Virtanen; Matti"\r\n2;"Sanoi ""moi"""\r\n\r\n';
    expect(parseCsv(text)).toEqual([
      ["Nro", "Nimi"],
      ["1", "Virtanen; Matti"],
      ["2", 'Sanoi "moi"'],
    ]);
  });

  it("reads comma separated files", () => {
    expect(parseCsv("a,b\n1,2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("reads back what toCsv writes", () => {
    const columns = [
      { key: "n", title: "Nro" },
      { key: "name", title: "Nimi" },
    ];
    const rows = [{ n: 1, name: 'A; "B"' }];
    expect(parseCsv(toCsv(rows, columns))).toEqual([
      ["Nro", "Nimi"],
      ["1", 'A; "B"'],
    ]);
  });
});
