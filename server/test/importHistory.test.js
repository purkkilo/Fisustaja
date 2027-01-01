// The clean-up of the old results. All the people here are made up.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  buildImport,
  similarNames,
  kindOf,
  nameBook,
  people,
} = require("../scripts/importHistory/clean");
const {
  correctApp,
  PLACEMENT_POINTS,
} = require("../scripts/importHistory/appCorrections");
const { cupDifferences } = require("../scripts/importHistory/review");

const KNOWN = ["Matti Virtanen", "Liisa Koski", "Olli Niemi", "Anna Laine"];
const FISH = [
  { id: 1, name: "HAUKI", multiplier: 1 },
  { id: 2, name: "Kuha", multiplier: 3 },
];

const boat = (competition_id, boat_number, captain_name, pike, more = {}) => ({
  competition_id,
  boat_number,
  captain_name,
  temp_captain_name: "",
  crew: [],
  locality: "Kitee",
  fishes: [{ id: 1, weights: pike }],
  total_points: pike,
  placement: null,
  ...more,
});
const competition = (_id, name, more = {}) => ({
  _id,
  name,
  locality: "Kitee",
  start_date: { $date: `${_id.slice(5, 9)}-06-09T00:00:00.000Z` },
  end_date: { $date: `${_id.slice(5, 9)}-06-09T00:00:00.000Z` },
  start_time: "",
  end_time: "",
  cup_placement_points: PLACEMENT_POINTS,
  cup_participation_points: 5,
  cup_points_multiplier: 1,
  fishes: FISH,
  ...more,
});
const row = (boat_number, text, points, total) => ({
  year: 2013,
  boat_number,
  text,
  points,
  total,
});
const ID = "comp-2013-01";
const APP = { competitions: [], cups: [], names: KNOWN };

function build({ app = APP, ...files } = {}) {
  return buildImport(
    {
      competitions: [competition(ID, "Kerimäki-uistelu")],
      results: [
        boat(ID, 1, "virtanen matti", 5000),
        boat(ID, 2, "KOSKI LIISA", 3000),
      ],
      fishes: [],
      cupTables: [],
      corrections: {},
      ...files,
    },
    app,
    "organizer",
  );
}
const captains = (plan) => plan.results.map((r) => r.captain_name);

test("names are turned to first name first, and get capitals", () => {
  assert.deepEqual(captains(build()), ["Matti Virtanen", "Liisa Koski"]);
  // an unknown name goes the way the rest of the competition does
  const plan = build({
    results: [
      boat(ID, 1, "Virtanen Matti", 1),
      boat(ID, 2, "Koski Liisa", 1),
      boat(ID, 3, "Outola Outi (vara)", 1),
    ],
  });
  assert.equal(captains(plan)[2], "Outi Outola");
  const corrected = build({
    corrections: { names: { "Liisa Koski": "Liisa Koskinen" } },
  });
  assert.equal(captains(corrected)[1], "Liisa Koskinen");
});

test("a misspelled captain is still found in the cup table", () => {
  const plan = build({
    results: [boat(ID, 1, "Koskki Liisa", 5000)],
    cupTables: [row(1, "Koskki Liisa Kitee", { [ID]: 5 }, 5)],
    corrections: { names: { "Liisa Koskki": "Liisa Koski" } },
  });
  assert.deepEqual(captains(plan), ["Liisa Koski"]);
  assert.equal(plan.tables.get(2013)[0].text, "Liisa Koski Kitee");
});

test("names are corrected in the app's own results and cups too", () => {
  const wrong = { captain_name: "Matti Virtannen", crew: ["Olli Niemi"] };
  const cup = {
    _id: "cup",
    year: "2022",
    imported_year: 2022,
    meaningful_competitions: 5,
    signees: [{ boat_number: 1, ...wrong }],
  };
  const app = {
    competitions: [],
    cups: [cup],
    results: [
      { _id: "a", ...wrong },
      { _id: "b", captain_name: "Olli Niemi", temp_captain_name: "-" },
    ],
  };
  const changes = correctApp(app, new Map(), {
    "Matti Virtannen": "Matti Virtanen",
  });
  assert.deepEqual(
    changes.map((c) => [c.collection, c.id]),
    [
      ["cups", "cup"],
      ["results", "a"],
    ],
  );
  assert.deepEqual(changes[1].before, { captain_name: "Matti Virtannen" });
  assert.deepEqual(changes[1].after, { captain_name: "Matti Virtanen" });
  assert.deepEqual(changes[0].after.signees, [
    { boat_number: 1, captain_name: "Matti Virtanen", crew: ["Olli Niemi"] },
  ]);
});

test("a cup's list gets the captain who raced with the number", () => {
  const cup = {
    _id: "cup",
    year: "2022",
    imported_year: 2022,
    meaningful_competitions: 5,
    signees: [
      { boat_number: 1, captain_name: "Test Boat" },
      { boat_number: 2, captain_name: "Olli Niemi" },
      { boat_number: 3, captain_name: "Anna Laine" },
    ],
  };
  const raced = [
    { boat_number: 1, captain_name: "Matti Virtanen", competition_id: "c" },
    // a substitute: the table still has the list's captain
    { boat_number: 2, captain_name: "Liisa Koski", competition_id: "c" },
    // the table has it misspelled: nobody of that name raced
    { boat_number: 3, captain_name: "Anna Laine", competition_id: "c" },
  ];
  const tables = new Map([
    [
      2022,
      [
        row(1, "Virtanen Matti Kitee", {}, 0),
        row(2, "Niemi Olli Kitee", {}, 0),
        row(3, "Laihne Anna Kitee", {}, 0),
      ],
    ],
  ]);
  const [change] = correctApp(
    { competitions: [], cups: [cup] },
    new Map([["cup", raced]]),
    {},
    tables,
  );
  assert.deepEqual(
    change.after.signees.map((s) => s.captain_name),
    ["Matti Virtanen", "Olli Niemi", "Anna Laine"],
  );
});

test("a captain can be corrected in one competition only", () => {
  const second = "comp-2013-02";
  const plan = build({
    competitions: [
      competition(ID, "Kerimäki-uistelu"),
      competition(second, "Linnanveto"),
    ],
    results: [
      boat(ID, 1, "Matti Virtanen", 5000),
      boat(second, 1, "Matti Virtanen", 5000),
      boat(second, 2, "Liisa Koski", 4000),
    ],
    corrections: {
      captains: [{ competition: second, number: 1, name: "Mauri Virtanen" }],
    },
  });
  assert.deepEqual(captains(plan), [
    "Matti Virtanen",
    "Mauri Virtanen",
    "Liisa Koski",
  ]);
});

test("the review finds a wrong name with the right points", () => {
  const plan = build({
    competitions: [competition(ID, "Kerimäki-uistelu")],
    results: [boat(ID, 1, "Matti Virtanen", 5000)],
    cupTables: [row(1, "Virtanen Matti Kitee", { [ID]: 35 }, 35)],
  });
  const named = (captain_name) =>
    cupDifferences(plan.tables, {
      ...plan,
      cups: plan.cups.map((cup) => ({
        ...cup,
        signees: [{ boat_number: 1, captain_name }],
      })),
    }).map((c) => [c.wrong.length, c.names.map((n) => n.app)]);
  assert.deepEqual(named("Matti Virtanen"), [[0, []]]);
  assert.deepEqual(named("Test Boat"), [[0, ["Test Boat"]]]);
});

test("several people in one text are told apart", () => {
  const book = nameBook(KNOWN);
  const all = (text) => people(text, book);
  assert.deepEqual(all("Matti & Olli Niemi"), ["Matti Niemi", "Olli Niemi"]);
  assert.deepEqual(all("niemi olli ja matti"), ["niemi olli", "matti niemi"]);
  assert.deepEqual(all("Anna Laine, Olli Niemi (alle 18v.)"), [
    "Anna Laine",
    "Olli Niemi",
  ]);
  assert.deepEqual(all("Anna Laine Olli Niemi"), ["Anna Laine", "Olli Niemi"]);
});

test("the first of the crew is the replacement captain", () => {
  const plan = build({
    results: [
      boat(ID, 1, "Matti Virtanen", 1, { crew: ["Anna Laine", "Olli Niemi"] }),
      boat(ID, 2, "Liisa Koski", 1),
    ],
  });
  assert.deepEqual(
    plan.results.map((r) => [r.temp_captain_name, r.crew]),
    [
      ["Anna Laine", ["Olli Niemi"]],
      ["-", []],
    ],
  );
});

test("points, placements and cup points follow the app's rules", () => {
  const { results } = build();
  assert.deepEqual(
    results.map((r) => [r.total_points, r.placement, r.cup_points_total]),
    [
      [5000, 1, 35],
      [3000, 2, 33],
    ],
  );
});

test("a competition the app has is left out", () => {
  const app = {
    ...APP,
    competitions: [{ name: "KERIMÄKI-UISTELU", start_date: "2013-06-01" }],
  };
  assert.equal(build({ app }).competitions.length, 0);
});

test("without catches the total points are kept, as points", () => {
  const plan = build({
    competitions: [competition(ID, "Pajari-uistelu", { fishes: [] })],
    results: [boat(ID, 1, "Matti Virtanen", 0, { total_points: 4321 })],
  });
  assert.equal(plan.competitions[0].fishes[0].unit, "p");
  assert.equal(plan.results[0].total_points, 4321);
});

test("a missing date is temporary and said so in the name", () => {
  const competitions = [
    competition(ID, "Pajari-uistelu", { start_date: null, end_date: null }),
  ];
  const missing = build({ competitions });
  assert.match(missing.competitions[0].name, /päivä puuttuu/);
  assert.equal(missing.open.dates.length, 1);
  const dates = (day) =>
    build({ competitions, corrections: { dates: { [ID]: day } } });
  const likely = dates("2013-06-15?");
  assert.equal(likely.open.dates.length, 1);
  assert.equal(likely.competitions[0].name, "Pajari-uistelu");
  const known = dates("2013-06-15");
  assert.equal(known.competitions[0].name, "Pajari-uistelu");
  assert.equal(
    known.competitions[0].start_date.toISOString(),
    "2013-06-15T09:00:00.000Z",
  );
});

test("boats without a catch come from the cup table", () => {
  const plan = build({
    cupTables: [
      row(1, "Virtanen Matti Kitee", { [ID]: 35 }, 35),
      row(2, "Koski Liisa Kitee", { [ID]: 33 }, 33),
      row(7, "Niemi Olli Joensuu", { [ID]: 5 }, 5),
      row(8, "Laine Anna Joensuu", { [ID]: 0 }, 0),
    ],
  });
  const added = plan.results.find((r) => r.boat_number === 7);
  assert.equal(plan.results.length, 3);
  assert.equal(added.captain_name, "Olli Niemi");
  assert.equal(added.locality, "Joensuu");
  assert.equal(added.cup_points_total, 5);
  assert.deepEqual(
    cupDifferences(plan.tables, {
      ...plan,
      cups: plan.cups,
    }).map((c) => [c.rows, c.wrong.length]),
    [[4, 0]],
  );
});

test("every boat gets a number of its own", () => {
  const second = "comp-2013-02";
  const plan = build({
    competitions: [
      competition(ID, "Kerimäki-uistelu"),
      competition(second, "Linnanveto"),
    ],
    results: [
      boat(ID, 1, "Matti Virtanen", 5000),
      boat(ID, 2, "Liisa Koski", 4000),
      // the same number twice in the table: the lower one moves
      boat(second, 5, "Olli Niemi", 5000),
      boat(second, 5, "Anna Laine", 4000),
      boat(second, null, "Matti Virtanen", 3000),
      boat(second, null, "Outi Outola", 2000),
    ],
    cupTables: [
      row(5, "Niemi Olli Kitee", { [second]: 35 }, 35),
      row(5, "Laine Anna Kitee", { [second]: 33 }, 33),
    ],
  });
  const numbers = plan.results.slice(2).map((r) => r.boat_number);
  assert.deepEqual(numbers, [5, 105, 1, 901]);
  assert.deepEqual(
    plan.open.numbers.filter((n) => !n.sure).map((n) => n.captain),
    ["Outi Outola"],
  );
});

test("a missing place comes from the captain's other results", () => {
  const second = "comp-2013-02";
  const none = { locality: "" };
  const plan = build({
    competitions: [
      competition(ID, "Kerimäki-uistelu"),
      competition(second, "Linnanveto"),
    ],
    results: [
      boat(ID, 1, "Matti Virtanen", 1),
      boat(second, 1, "Matti Virtanen", 1, none),
      boat(second, 2, "Liisa Koski", 1, none),
    ],
  });
  assert.deepEqual(
    plan.results.map((r) => r.locality),
    ["Kitee", "Kitee", "-"],
  );
});

test("two captains with the same name keep their own places", () => {
  const second = "comp-2013-02";
  const plan = build({
    competitions: [
      competition(ID, "Kerimäki-uistelu"),
      competition(second, "Linnanveto"),
    ],
    results: [
      boat(ID, 1, "Matti Virtanen", 1),
      boat(ID, 2, "Matti Virtanen", 1, { locality: "Imatra" }),
      boat(second, 1, "Matti Virtanen", 1, { locality: "" }),
      boat(second, 2, "Matti Virtanen", 1, { locality: "" }),
      boat(second, 3, "Matti Virtanen", 1, { locality: "" }),
    ],
  });
  assert.deepEqual(
    plan.results.map((r) => r.locality),
    ["Kitee", "Imatra", "Kitee", "Imatra", "-"],
  );
});

test("the same data always gets the same ids", () => {
  const ids = (plan) => plan.results.map((r) => r._id);
  assert.deepEqual(ids(build()), ids(build()));
  assert.match(ids(build())[0], /^[0-9a-f]{24}$/);
});

test("names a letter apart are listed, most certain with the boat", () => {
  const results = [
    { captain_name: "Matti Virtanen", boat_number: 1 },
    { captain_name: "Matti Virtanen", boat_number: 1 },
    { captain_name: "Matti Virtamen", boat_number: 1 },
    { captain_name: "Liisa Koski", boat_number: 2 },
  ];
  const [pair, ...rest] = similarNames(results, () => 2013);
  assert.equal(rest.length, 0);
  assert.equal(pair.rare, "Matti Virtamen");
  assert.equal(pair.sameBoat, true);
});

test("competitions are recognised from their different names", () => {
  assert.equal(kindOf("Puruveden Syysuistelu #2"), "Puruveden syysuistelu II");
  assert.equal(kindOf("Puruveden Syysuistelu II"), "Puruveden syysuistelu II");
  assert.equal(kindOf("Puruveden Syysuistelu I"), "Puruveden syysuistelu I");
  assert.equal(kindOf("Paasivesi uistelu"), "Suur-Saimaan lohimestaruus");
  assert.equal(kindOf("Anttola Open"), undefined);
});

test("the app's own cup keeps its boats and gets the new ones", () => {
  const cup = {
    _id: "cup",
    year: "2125",
    isPublic: false,
    imported_year: 2025,
    signees: [{ boat_number: 1, captain_name: "Matti Virtanen" }],
  };
  const boats = [
    { boat_number: 1, captain_name: "Somebody Else" },
    { boat_number: 2, captain_name: "Liisa Koski" },
  ];
  const [change, ...rest] = correctApp(
    { competitions: [], cups: [cup] },
    new Map([["cup", boats]]),
  );
  assert.equal(rest.length, 0);
  assert.deepEqual(change.before, {
    year: "2125",
    isPublic: false,
    meaningful_competitions: null,
    signees: cup.signees,
  });
  assert.equal(change.after.year, "2025");
  assert.equal(change.after.isPublic, true);
  assert.equal(change.after.meaningful_competitions, 5);
  assert.deepEqual(
    change.after.signees.map((s) => s.captain_name),
    ["Matti Virtanen", "Liisa Koski"],
  );
});

test("mistakes of the printed cup table can be corrected", () => {
  const cupTables = [
    row(9, "Virtanen Matti Kitee", { [ID]: 35 }, 35),
    row(9, "Koski Liisa Kitee", { [ID]: 5 }, 5),
    row(7, "Niemi Olli Kitee", { [ID]: 5 }, 10),
    row(7, "Niemi Olli Kitee", { [ID]: 5 }, 5),
  ];
  const results = [boat(ID, 4, "Virtanen Matti", 5000)];
  const boats = (corrections) =>
    build({ results, cupTables, corrections })
      .results.map((r) => `${r.boat_number} ${r.captain_name}`)
      .sort();
  assert.deepEqual(boats({}), [
    "107 Olli Niemi",
    "109 Liisa Koski",
    "7 Olli Niemi",
    "9 Matti Virtanen",
  ]);
  const cupRows = [
    { year: 2013, number: 9, total: 35, right: 4 },
    { year: 2013, number: 7, total: 5, twice: true },
  ];
  assert.deepEqual(boats({ cupRows }), [
    "4 Matti Virtanen",
    "7 Olli Niemi",
    "9 Liisa Koski",
  ]);
});

test("points that went to the wrong row of the cup table are corrected", () => {
  const cupTables = [
    row(1, "Virtanen Matti Kitee", { [ID]: 0 }, 20),
    row(2, "Koski Liisa Kitee", { [ID]: 10 }, 30),
  ];
  const cupRows = [
    { year: 2013, number: 1, total: 20, points: { [ID]: 10 } },
    { year: 2013, number: 2, total: 30, points: { [ID]: 0 } },
  ];
  const plan = build({ cupTables, corrections: { cupRows } });
  assert.deepEqual(
    plan.tables.get(2013).map((r) => [r.boat_number, r.points[ID], r.total]),
    [
      [1, 10, 30],
      [2, 0, 20],
    ],
  );
});

test("a biggest fish is kept when only total points were printed", () => {
  const plan = build({
    competitions: [competition(ID, "Pajari-uistelu", { fishes: [] })],
    results: [boat(ID, 1, "Matti Virtanen", 0, { total_points: 4321 })],
    fishes: [
      {
        competition_id: ID,
        boat_number: null,
        captain_name: "Matti Virtanen",
        fish_id: null,
        name: "Hauki",
        weight: 3210,
      },
    ],
  });
  const [fish] = plan.fishes;
  assert.deepEqual(
    [fish.boat_number, fish.name, fish.weight],
    [1, "Hauki", 3210],
  );
  assert.ok(!plan.competitions[0].fishes.some((f) => f.id === fish.fish_id));
});

test("a boat of the cup table alone can be corrected", () => {
  const files = {
    cupTables: [
      row(1, "Virtanen Matti Kitee", { [ID]: 35 }, 35),
      row(3, "Virtanen Anna-Matti Imatra", { [ID]: 5 }, 5),
    ],
  };
  const added = (corrections) => {
    const plan = build({ ...files, corrections });
    const { captain_name, locality } = plan.results.find(
      (r) => r.boat_number === 3,
    );
    const [signee] = [...plan.signees.values()][0].filter(
      (s) => s.boat_number === 3,
    );
    assert.equal(signee.captain_name, captain_name);
    return [captain_name, locality];
  };
  // taken for the captain who raced
  assert.deepEqual(added({}), ["Matti Virtanen", "Kitee"]);
  const right = { captain_name: "Anna-Matti Virtanen", locality: "Imatra" };
  assert.deepEqual(
    added({ addedBoats: [{ competition: ID, number: 3, ...right }] }),
    ["Anna-Matti Virtanen", "Imatra"],
  );
});
