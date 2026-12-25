// Competitions and cups marked as tests: never public, and out of the way
// of the real cups.
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const {
  models,
  resetDb,
  loadRouter,
  call,
  addUser,
  login,
} = require("./helpers");

const competitions = loadRouter("competitions");
const cups = loadRouter("cups");
const results = loadRouter("results");

let cookies, cup, testCup;
beforeEach(async () => {
  resetDb();
  const user_id = String((await addUser({ name: "matti" }))._id);
  cookies = await login("matti");
  cup = models.Cup.add({ user_id, name: "Cup", year: "2026" });
  testCup = models.Cup.add({
    user_id,
    name: "Try",
    year: "2026",
    isTest: true,
  });
});

const send = async (router, method, path, body, id) => {
  const params = id ? { id: String(id) } : {};
  return call(router, method, path, { cookies, params, body });
};
async function create(fields) {
  const res = await send(competitions, "POST", "/", [
    { name: "Kisa", isCupCompetition: !!fields.cup_id, ...fields },
  ]);
  assert.equal(res.statusCode, 201);
  return res.body.data;
}
const update = (doc, $set, router = competitions) =>
  send(router, "PUT", "/:id/update", { $set }, doc._id);
const saved = (doc, model = models.Competition) => {
  const { isTest, isPublic } = model
    .all()
    .find((d) => String(d._id) === String(doc._id));
  return { isTest, isPublic };
};
const sign = (competition, boat_number, captain_name) =>
  send(results, "POST", "/", [
    { competition_id: String(competition._id), boat_number, captain_name },
  ]);
const listed = () => cup.signees.map((b) => b.captain_name);

test("a test is never public", async () => {
  const competition = await create({ isTest: true, isPublic: true });
  assert.deepEqual(saved(competition), { isTest: true, isPublic: false });
  const res = await update(competition, { isPublic: true });
  assert.equal(res.statusCode, 400);
  assert.deepEqual(saved(competition), { isTest: true, isPublic: false });

  await update(competition, { isTest: false });
  await update(competition, { isPublic: true });
  assert.deepEqual(saved(competition), { isTest: false, isPublic: true });
  // marking hides it again
  await update(competition, { isTest: true });
  assert.deepEqual(saved(competition), { isTest: true, isPublic: false });
});

test("saving the settings keeps a test private", async () => {
  const competition = await create({ isPublic: true });
  const body = { name: "Kisa", isTest: true, isPublic: true };
  await send(competitions, "PUT", "/:id/replace", body, competition._id);
  assert.deepEqual(saved(competition), { isTest: true, isPublic: false });
});

test("every competition of a test cup is a test", async () => {
  const cup_id = String(testCup._id);
  const made = await create({ cup_id, isPublic: true });
  assert.deepEqual(saved(made), { isTest: true, isPublic: false });
  // it can't be unmarked there, but can after it has left
  await update(made, { isTest: false });
  assert.equal(saved(made).isTest, true);
  await update(made, { isTest: false, cup_id: String(cup._id) });
  assert.equal(saved(made).isTest, false);

  const moved = await create({ isPublic: true });
  await update(moved, { cup_id, isCupCompetition: true });
  assert.deepEqual(saved(moved), { isTest: true, isPublic: false });
});

test("marking a cup marks its competitions", async () => {
  const own = await create({ cup_id: String(cup._id), isPublic: true });
  const other = await create({ isPublic: true });
  await update(cup, { isPublic: true }, cups);
  await update(cup, { isTest: true }, cups);
  assert.deepEqual(saved(cup, models.Cup), { isTest: true, isPublic: false });
  assert.deepEqual(saved(own), { isTest: true, isPublic: false });
  assert.deepEqual(saved(other), { isTest: false, isPublic: true });
  assert.equal((await update(cup, { isPublic: true }, cups)).statusCode, 400);

  await update(cup, { isTest: false }, cups);
  assert.deepEqual(saved(own), { isTest: false, isPublic: false });
});

test("a test's boats don't join a real cup before it is a real one", async () => {
  const cup_id = String(cup._id);
  const competition = await create({ cup_id, isTest: true });
  await sign(competition, 1, "Testi");
  assert.deepEqual(listed(), []);
  await update(competition, { isTest: false });
  assert.deepEqual(listed(), ["Testi"]);
});

test("a test cup has its own boats", async () => {
  const competition = await create({ cup_id: String(testCup._id) });
  await sign(competition, 1, "Testi");
  assert.equal(testCup.signees.length, 1);
});
