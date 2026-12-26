import { describe, expect, it } from "vitest";
import {
  changedDetails,
  newBoatId,
  signingDetails,
  signeeToForm,
  emptySigneeForm,
  signeeFormChanged,
  boatNumberClash,
  nextBoatNumber,
  normalizeSignee,
  signeeSaveError,
  signeesFromCsv,
  matesText,
  normalizeCrew,
  teamNames,
  TEAM_MAX_LENGTH,
} from "./signees";

describe("signingDetails, newBoatId and changedDetails", () => {
  it("takes only what is typed when signing in", () => {
    const boat = { _id: "x", boat_number: 1, fishes: [], returned: true };
    const details = signingDetails(boat);
    expect(details.boat_number).toBe(1);
    expect(details).not.toHaveProperty("fishes");
    expect(details).not.toHaveProperty("_id");
  });

  it("makes ids in the database's form, never the same twice", () => {
    const ids = Array.from({ length: 50 }, newBoatId);
    ids.forEach((id) => expect(id).toMatch(/^[0-9a-f]{24}$/));
    expect(new Set(ids).size).toBe(50);
  });

  it("tells which details differ", () => {
    const mine = { boat_number: 1, captain_name: "A", crew: ["B", "C"] };
    const theirs = { boat_number: 1, captain_name: "A", team: "-", crew: [] };
    expect(changedDetails(mine, theirs)).toEqual([["crew", "B, C", "-"]]);
  });
});

describe("teamNames", () => {
  it("lists every team of the boats once", () => {
    const signees = [
      { team: "Uistin" },
      { team: "Ahti" },
      { team: "Uistin" },
      { team: "-" },
      {},
    ];
    expect(teamNames({ signees })).toEqual(["Ahti", "Uistin"]);
    expect(teamNames({ teams: ["Vanha"], signees: [] })).toEqual(["Vanha"]);
    expect(teamNames(null)).toEqual([]);
  });
});

describe("normalizeSignee", () => {
  it("trims, capitalizes and fills optional fields with '-'", () => {
    const { errors, signee } = normalizeSignee({
      boat_number: "7",
      captain_name: "  matti meikäläinen ",
      temp_captain_name: "",
      locality: "lahti",
      starting_place: " ",
      team: "",
    });
    expect(errors).toEqual([]);
    expect(signee).toEqual({
      boat_number: 7,
      captain_name: "Matti Meikäläinen",
      temp_captain_name: "-",
      crew: [],
      locality: "Lahti",
      starting_place: "-",
      team: "-",
    });
  });

  it("reports every missing required field", () => {
    expect(normalizeSignee({ boat_number: "0" }).errors).toEqual([
      "errors.missing-number",
      "errors.missing-captain",
      "errors.missing-locality",
    ]);
  });

  it("shortens a too long team name and reports it", () => {
    const { errors, signee } = normalizeSignee({
      boat_number: 1,
      captain_name: "a",
      locality: "b",
      team: "x".repeat(TEAM_MAX_LENGTH + 5),
    });
    expect(errors).toEqual(["errors.team-too-long"]);
    expect(signee.team).toHaveLength(TEAM_MAX_LENGTH);
  });
});

describe("crew", () => {
  it("is tidied like the captain's name, without empty or repeated names", () => {
    expect(
      normalizeCrew([" liisa aho ", "", "-", "Liisa Aho", "pekka", null]),
    ).toEqual(["Liisa Aho", "Pekka"]);
    expect(normalizeCrew(undefined)).toEqual([]);
    expect(normalizeCrew(["x".repeat(60)])[0]).toHaveLength(TEAM_MAX_LENGTH);
  });

  it("is searched together with the replacement captain", () => {
    const boat = { temp_captain_name: "Olli", crew: ["Liisa", "Pekka"] };
    expect(matesText(boat)).toBe("Olli Liisa Pekka");
    expect(matesText({ temp_captain_name: "-" })).toBe("-");
  });

  it("counts as an unsaved change, and editing leaves the saved boat alone", () => {
    const boat = { boat_number: 1, captain_name: "A", crew: ["Liisa"] };
    const saved = signeeToForm(boat);
    const form = signeeToForm(boat);
    expect(signeeFormChanged(form, saved, true)).toBe(false);
    form.crew.push("Pekka");
    expect(signeeFormChanged(form, saved, true)).toBe(true);
    expect(boat.crew).toEqual(["Liisa"]);
    // a boat saved before there was a crew
    const old = signeeToForm({ boat_number: 2, captain_name: "B" });
    expect(signeeFormChanged({ ...old }, old, true)).toBe(false);
  });
});

describe("boatNumberClash", () => {
  const signees = [
    { _id: "a", boat_number: "1", captain_name: "Matti" },
    { _id: "b", boat_number: 2, captain_name: "Liisa" },
  ];

  it("is free when no boat has the number", () => {
    expect(boatNumberClash(signees, 3)).toEqual({
      status: "free",
      clash: null,
    });
  });

  it("asks before overwriting when a new boat takes a used number", () => {
    // "1" (string) and 1 (number) are the same boat number
    const { status, clash } = boatNumberClash(signees, 1);
    expect(status).toBe("confirm-replace");
    expect(clash._id).toBe("a");
  });

  it("blocks editing a boat onto another boat's number", () => {
    expect(boatNumberClash(signees, "2", "a").status).toBe("blocked");
  });

  it("lets a boat keep its own number when edited", () => {
    expect(boatNumberClash(signees, 1, "a").status).toBe("free");
  });
});

describe("nextBoatNumber", () => {
  it("is one past the highest number in use", () => {
    expect(nextBoatNumber([{ boat_number: "3" }, { boat_number: 12 }])).toBe(
      13,
    );
  });

  it("starts from 1", () => {
    expect(nextBoatNumber([])).toBe(1);
    expect(nextBoatNumber(undefined)).toBe(1);
  });
});

describe("signeeToForm", () => {
  it("copies only the form fields, with empty defaults", () => {
    expect(
      signeeToForm({ _id: "x", boat_number: 5, captain_name: "A" }),
    ).toEqual({
      boat_number: 5,
      captain_name: "A",
      temp_captain_name: "",
      crew: [],
      locality: "",
      starting_place: "",
      team: "",
    });
  });
});

describe("signeeSaveError", () => {
  it("tells a taken boat number apart from other failures", () => {
    const taken = {
      response: { status: 409, data: { code: "boat-number-taken" } },
    };
    expect(signeeSaveError(taken)).toBe("errors.number-used");
    expect(signeeSaveError({ response: { status: 500 } })).toBe(
      "errors.in-saving",
    );
    expect(signeeSaveError(new Error("Network Error"))).toBe("errors.network");
  });
});

describe("signeesFromCsv", () => {
  const existing = [{ boat_number: 3, captain_name: "Jo Täällä" }];

  it("reads the app's own export (Finnish headers)", () => {
    const text =
      "\uFEFFVeneen numero;Kapteeni;Varakapteeni;Seura/Paikkakunta;Lähtöpaikka\r\n" +
      "1;matti virtanen;;Lahti;A\r\n" +
      "2;Liisa;Pekka;Heinola;\r\n";
    const rows = signeesFromCsv(text, existing);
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
    const [row] = signeesFromCsv(
      "Locality,Captain name,Boat number\nKuopio,Eka,7",
    );
    expect(row.signee).toMatchObject({
      boat_number: 7,
      captain_name: "Eka",
      locality: "Kuopio",
    });
  });

  it("uses the export's column order without a header", () => {
    const [row] = signeesFromCsv("5;Viides;;Lahti");
    expect(row).toMatchObject({ line: 1, ok: true });
    expect(row.signee.boat_number).toBe(5);
  });

  it("flags missing fields, taken numbers and numbers twice in the file", () => {
    const rows = signeesFromCsv(
      "Nro;Kapteeni;Paikkakunta\n;Ilman numeroa;Lahti\n3;Vie;Lahti\n8;Eka;Lahti\n8;Toka;Lahti",
      existing,
    );
    expect(rows[0].errors).toContain("errors.missing-number");
    expect(rows[1].clash).toBe(existing[0]);
    expect(rows[2].ok).toBe(true);
    expect(rows[3].duplicate).toBe(true);
    expect(rows.map((r) => r.ok)).toEqual([false, false, true, false]);
  });
});

describe("signeeFormChanged", () => {
  const empty = emptySigneeForm();
  const saved = signeeToForm({
    boat_number: 4,
    captain_name: "Matti",
    temp_captain_name: "-",
    locality: "Lahti",
    starting_place: "-",
  });

  it("ignores the number the page fills in for a new boat", () => {
    expect(signeeFormChanged({ ...empty, boat_number: 7 }, empty, false)).toBe(
      false,
    );
    expect(
      signeeFormChanged({ ...empty, captain_name: "M" }, empty, false),
    ).toBe(true);
  });

  it("notices any change to a saved boat, but not an emptied '-'", () => {
    expect(signeeFormChanged({ ...saved }, saved, true)).toBe(false);
    expect(
      signeeFormChanged({ ...saved, temp_captain_name: null }, saved, true),
    ).toBe(false);
    expect(signeeFormChanged({ ...saved, boat_number: 5 }, saved, true)).toBe(
      true,
    );
    expect(signeeFormChanged({ ...saved, locality: "" }, saved, true)).toBe(
      true,
    );
  });
});
