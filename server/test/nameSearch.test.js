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
