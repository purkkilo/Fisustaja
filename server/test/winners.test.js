// The public list of competitions with their winners and number of boats.
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { models, resetDb, loadRouter, call } = require("./helpers");

const competitions = loadRouter("competitions");

function addCompetition(name, fields, boats) {
  const { _id } = models.Competition.add({
    name,
    user_id: "someone",
    isPublic: true,
    status: "final",
    ...fields,
  });
  boats.forEach(([captain_name, placement, total_points], i) =>
    models.Result.add({
      competition_id: _id,
      boat_number: boats.length - i,
      captain_name,
      placement,
      total_points,
    }),
  );
}

const list = async (query) => {
  const { body } = await call(competitions, "GET", "/", {
    query: { isPublic: "true", ...query },
  });
  return Object.fromEntries(body.map((c) => [c.name, c]));
};

beforeEach(() => {
  resetDb();
  addCompetition("Valmis", {}, [
    ["Matti", 1, 900],
    ["Liisa", 2, 500],
  ]);
  addCompetition("Tasan", {}, [
    ["Matti", 1, 700],
    ["Liisa", 1, 700],
  ]);
  addCompetition("Ei saalista", {}, [["Matti", 1, 0]]);
  addCompetition("Kesken", { status: "weighing" }, [["Matti", 1, 900]]);
  addCompetition("Tyhjä", { status: "signing" }, []);
  addCompetition("Salainen", { isPublic: false }, [["Kalle", 1, 900]]);
});

test("the list has the winners and the number of boats", async () => {
  const found = await list({ winners: "true" });
  const summary = Object.fromEntries(
    Object.entries(found).map(([name, { boats, winners }]) => [
      name,
      [boats, winners.map((w) => w.captain_name)],
    ]),
  );
  assert.deepEqual(summary, {
    Valmis: [2, ["Matti"]],
    // by boat number after a tie
    Tasan: [2, ["Liisa", "Matti"]],
    "Ei saalista": [1, []],
    // no winner before the competition is finished
    Kesken: [1, []],
    Tyhjä: [0, []],
  });
  assert.deepEqual(found.Valmis.winners, [
    { boat_number: 2, captain_name: "Matti" },
  ]);
});

test("the winners come only when asked for", async () => {
  const { Valmis } = await list();
  assert.equal("winners" in Valmis || "boats" in Valmis, false);
});

test("the list tells which cups have a public page", async () => {
  const cup = (isPublic) =>
    String(models.Cup.add({ user_id: "someone", name: "Cup", isPublic })._id);
  const open = cup(true);
  addCompetition("Julkinen cup", { cup_id: open }, []);
  addCompetition("Ei cupissa", { cup_id: open, isCupCompetition: false }, []);
  addCompetition("Yksityinen cup", { cup_id: cup(false) }, []);
  const found = await list({ winners: "true" });
  assert.equal(found["Julkinen cup"].cup_public, true);
  assert.equal(found["Ei cupissa"].cup_public, false);
  assert.equal(found["Yksityinen cup"].cup_public, false);
  assert.equal(found.Valmis.cup_public, false);
});
