import { describe, expect, it } from "vitest";
import {
  boatToOpen,
  changedWeights,
  crewFound,
  filterBoats,
  typedCatch,
  undoWeighing,
} from "./weighing";

describe("changedWeights", () => {
  it("lists the species that differ, also one missing from a catch", () => {
    const fishes = ["Hauki", "Kuha", "Ahven"].map((name, id) => ({ id, name }));
    const mine = [
      { id: 0, weights: 500 },
      { id: 1, weights: 900 },
    ];
    const theirs = [
      { id: 0, weights: "500" },
      { id: 2, weights: 70 },
    ];
    expect(changedWeights(mine, theirs, { fishes })).toEqual([
      { name: "Kuha", grams: [900, 0] },
      { name: "Ahven", grams: [0, 70] },
    ]);
  });
});

describe("typedCatch", () => {
  it("sends whole grams and leaves empty species out", () => {
    expect(
      typedCatch([
        { id: 1, value: "1200" },
        { id: 2, value: null },
        { id: 3, value: "0" },
        { id: 4, value: "350.7" },
      ]),
    ).toEqual([
      { id: 1, weights: 1200 },
      { id: 4, weights: 350 },
    ]);
  });
});

describe("undoWeighing", () => {
  it("puts a weighed boat's catch back", () => {
    const boat = { returned: true, fishes: [{ id: 1, weights: 900 }] };
    const undo = undoWeighing(boat);
    expect(undo).toEqual({ fishes: [{ id: 1, weights: 900 }] });
    boat.fishes[0].weights = 1;
    expect(undo.fishes[0].weights).toBe(900);
  });

  it("puts a boat that was on the water back there", () => {
    expect(undoWeighing({ returned: false, fishes: [] })).toEqual({
      returned: false,
    });
  });
});

describe("filterBoats", () => {
  const boats = [
    { boat_number: 1, captain_name: "Matti", temp_captain_name: "-" },
    { boat_number: 12, captain_name: "Liisa", temp_captain_name: "Päivi" },
    { boat_number: 21, captain_name: "Pekka" },
  ];
  const numbers = (list) => list.map((b) => b.boat_number);

  it("keeps boats whose number starts with what is typed", () => {
    expect(numbers(filterBoats(boats, "1"))).toEqual([1, 12]);
    expect(numbers(filterBoats(boats, "21"))).toEqual([21]);
  });

  it("also finds captains by name", () => {
    expect(numbers(filterBoats(boats, "lii"))).toEqual([12]);
  });

  it("finds replacement captains by name", () => {
    expect(numbers(filterBoats(boats, "PÄIV"))).toEqual([12]);
    // "-" means there is none
    expect(filterBoats(boats, "-")).toEqual([]);
  });

  it("finds the crew by name, and tells who was found", () => {
    const crewed = {
      boat_number: 5,
      captain_name: "A",
      crew: ["Olli", "Eeva"],
    };
    expect(numbers(filterBoats([...boats, crewed], "eev"))).toEqual([5]);
    expect(crewFound(crewed, "eev")).toBe("Eeva");
    expect(crewFound(crewed, "")).toBe("");
    expect(crewFound(boats[0], "eev")).toBe("");
  });

  it("shows every boat when nothing is typed", () => {
    expect(filterBoats(boats, " ")).toBe(boats);
  });
});

describe("boatToOpen", () => {
  const boats = [
    { boat_number: 12, captain_name: "Matti Virtanen", temp_captain_name: "-" },
    {
      boat_number: 7,
      captain_name: "Liisa Aho",
      temp_captain_name: "Pekka Virta",
    },
    { boat_number: 8, captain_name: "Kaisa", temp_captain_name: "Olli" },
  ];

  it("opens a boat by its whole number only", () => {
    expect(boatToOpen(boats, " 12 ").boat).toBe(boats[0]);
    expect(boatToOpen(boats, "1")).toEqual({ boat: null, several: false });
  });

  it("opens the only boat with a matching captain or replacement", () => {
    expect(boatToOpen(boats, "aho").boat).toBe(boats[1]);
    expect(boatToOpen(boats, "olli").boat).toBe(boats[2]);
  });

  it("lets the user choose when several boats match", () => {
    expect(boatToOpen(boats, "virta")).toEqual({ boat: null, several: true });
    expect(boatToOpen(boats, "nobody")).toEqual({ boat: null, several: false });
    expect(boatToOpen(boats, "")).toEqual({ boat: null, several: false });
  });
});
