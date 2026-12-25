// Searching the public results by name.
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { models, resetDb, loadRouter, call } = require("./helpers");

const results = loadRouter("results");
const search = (name) => call(results, "GET", "/by-name", { query: { name } });
const captains = (res) => res.body.results.map((r) => r.captain_name);

function addCompetition(name, start_date, isPublic, boats) {
  const competition = models.Competition.add({
    name,
    start_date,
    isPublic,
    locality: "Kuopio",
    status: "final",
    user_id: "organizer",
  });
  boats.forEach((boat, i) =>
    models.Result.add({
      competition_id: String(competition._id),
      boat_number: i + 1,
      temp_captain_name: "-",
      locality: "Kuopio",
      crew: [],
      returned: true,
      placement: i + 1,
      total_points: 100 - i,
      ...boat,
    }),
  );
  return competition;
}

beforeEach(() => {
  resetDb();
  addCompetition("Old", "2024-06-01", true, [
    { captain_name: "Päivi Öhman" },
    { captain_name: "Ari Virtanen", crew: ["Salla Salainen"] },
  ]);
  addCompetition("New", "2026-06-01", true, [
    { captain_name: "Marianne Virtanen", temp_captain_name: "Ari Virtanen" },
    { captain_name: "Ari Pitkäniemi-Hartikainen" },
    { captain_name: "Olli Korhonen" },
  ]);
  addCompetition("Private", "2025-06-01", false, [
    { captain_name: "Ari Virtanen" },
  ]);
});

test("finds the name in public competitions, newest first", async () => {
  const res = await search("Ari Virtanen");
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.total, 2);
  assert.deepEqual(
    res.body.results.map((r) => [r.competition.name, r.placement, r.boats]),
    [
      ["New", 1, 3], // as the replacement captain
      ["Old", 2, 2],
    ],
  );
});

test("word order, letter case and the end of a word don't matter", async () => {
  for (const name of ["virtanen ari", "ARI VIRT", "  ari   virtanen "]) {
    assert.equal((await search(name)).body.total, 2, name);
  }
  assert.deepEqual(captains(await search("öhman")), ["Päivi Öhman"]);
  assert.deepEqual(captains(await search("PÄIVI")), ["Päivi Öhman"]);
  // the second half of a double name, but not the middle of a word
  assert.equal((await search("hartikainen")).body.total, 1);
  assert.equal((await search("tanen")).body.total, 0);
});

test("both words have to be in the same person's name", async () => {
  assert.equal((await search("Marianne Ari")).body.total, 0);
});

test("crew names are not found and not told", async () => {
  assert.equal((await search("Salainen")).body.total, 0);
  const res = await search("Ari Virtanen");
  assert.ok(!JSON.stringify(res.body).includes("Salla"));
  assert.ok(!JSON.stringify(res.body).includes("organizer"));
});

test("too short, too long or strange searches are refused", async () => {
  for (const name of [undefined, "", "ar", "a. -", ".*", "x".repeat(61)]) {
    assert.equal((await search(name)).statusCode, 400, String(name));
  }
  assert.equal((await search({ $ne: "" })).statusCode, 400);
  // pattern characters are just characters
  assert.equal((await search("ari .*")).body.total, 0);
  assert.equal((await search("ari (((")).body.total, 0);
});

test("each result has the boat's catch and its biggest fishes", async () => {
  const c = addCompetition("Fishes", "2026-07-01", true, [
    {
      captain_name: "Tero Testi",
      fishes: [
        { id: 0, weights: 4200 },
        { id: 1, weights: 0 },
      ],
    },
    { captain_name: "Olli Toinen", fishes: [] },
  ]);
  c.fishes = [
    { id: 0, name: "Kuha", multiplier: 2 },
    { id: 1, name: "Hauki", multiplier: 1 },
  ];
  const addFish = (captain_name, name, weight, over = {}) =>
    models.Fish.add({
      competition_id: String(c._id),
      boat_number: 1,
      captain_name,
      name,
      weight,
      ...over,
    });
  addFish("Tero Testi", "Kuha", 2100);
  addFish("Tero Tseti", "Hauki", 900); // the name was corrected later
  addFish("Olli Toinen", "Kuha", 5000); // the boats changed numbers later
  addFish("Tero Testi", "Kuha", 7000, { boat_number: 2 });
  addFish("Tero Testi", "Kuha", 8000, { competition_id: "another" });

  const [row] = (await search("Tero Testi")).body.results;
  assert.deepEqual(row.catch, [{ name: "Kuha", weights: 4200 }]);
  assert.deepEqual(row.biggest, [
    { name: "Kuha", weight: 2100 },
    { name: "Hauki", weight: 900 },
  ]);
});

test("points of the oldest results are not told as grams", async () => {
  const competition = addCompetition("Imported", "2013-06-01", true, [
    {
      captain_name: "Vanha Tulos",
      fishes: [
        { id: 1, weights: 21000 },
        { id: 2, weights: 500 },
      ],
    },
  ]);
  competition.fishes = [
    { id: 1, name: "Kokonaispisteet", multiplier: 1, unit: "p" },
    { id: 2, name: "Hauki", multiplier: 1 },
  ];
  const res = await search("Vanha Tulos");
  assert.deepEqual(res.body.results[0].catch, [
    { name: "Hauki", weights: 500 },
  ]);
});
