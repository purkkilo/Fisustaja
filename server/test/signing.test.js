// Saving a boat's signing details, also ones that waited for a connection:
// the same boat may be sent twice, and other laptops may have signed boats
// in or changed them meanwhile.
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const {
  models,
  resetDb,
  loadRouter,
  call,
  addUser,
  login,
  newId,
} = require("./helpers");

const results = loadRouter("results");
const boats = () => models.Result.all();

let cookies, competition;
beforeEach(async () => {
  resetDb();
  const user_id = String((await addUser({ name: "matti" }))._id);
  cookies = await login("matti");
  const cup = models.Cup.add({ user_id, name: "Cup", signees: [] });
  competition = models.Competition.add({
    user_id,
    name: "Kisa",
    fishes: [{ id: 0, name: "Hauki", multiplier: 1 }],
    isCupCompetition: true,
    cup_id: String(cup._id),
  });
});

const boat = (boat_number, changes = {}) => ({
  boat_number,
  captain_name: `Kippari ${boat_number}`,
  temp_captain_name: "-",
  crew: [],
  locality: "Kuopio",
  starting_place: "-",
  team: "-",
  ...changes,
});
const sign = (id, details, body = {}) =>
  call(results, "PUT", "/:id/sign", {
    cookies: body.cookies ?? cookies,
    params: { id },
    body: {
      competition_id: String(competition._id),
      create: true,
      details,
      expected: [],
      ...body,
    },
  });

test("a new boat is saved once, however many times it is sent", async () => {
  const id = newId();
  const first = await sign(id, boat(1, { crew: ["Apuri"] }));
  assert.equal(first.statusCode, 200);
  assert.equal(String(first.body.result._id), id);
  assert.equal(boats()[0].competition_id, String(competition._id));
  assert.equal(boats()[0].cup_id, competition.cup_id);
  assert.equal(models.Competition.all()[0].status, "signing");
  assert.equal(models.Cup.all()[0].signees[0].captain_name, "Kippari 1");

  const again = await sign(id, boat(1, { crew: ["Apuri"] }));
  assert.equal(again.statusCode, 200);
  assert.equal(boats().length, 1);
});

test("a boat corrected before its first answer came keeps the correction", async () => {
  const id = newId();
  await sign(id, boat(1));
  const corrected = boat(4, { captain_name: "Oikea" });
  const { statusCode } = await sign(id, corrected, { expected: [boat(1)] });
  assert.equal(statusCode, 200);
  assert.equal(boats().length, 1);
  assert.equal(boats()[0].boat_number, 4);
  assert.equal(boats()[0].captain_name, "Oikea");
});

test("a number taken meanwhile is refused with the boat that has it", async () => {
  await sign(newId(), boat(1));
  const taken = await sign(newId(), boat(1, { captain_name: "Toinen" }));
  assert.equal(taken.statusCode, 409);
  assert.equal(taken.body.code, "boat-number-taken");
  assert.equal(taken.body.result.captain_name, "Kippari 1");
  assert.equal(boats().length, 1);
});

test("newer details from another laptop aren't replaced", async () => {
  const id = newId();
  await sign(id, boat(1));
  const theirs = boat(1, { locality: "Joensuu" });
  await sign(id, theirs, { create: false, expected: [boat(1)] });

  const mine = boat(1, { captain_name: "Oma" });
  const refused = await sign(id, mine, { create: false, expected: [boat(1)] });
  assert.equal(refused.statusCode, 409);
  assert.equal(refused.body.code, "signed-elsewhere");
  assert.equal(refused.body.result.locality, "Joensuu");
  assert.equal(boats()[0].captain_name, "Kippari 1");

  // chosen after seeing it
  const chosen = await sign(id, mine, { create: false, expected: [theirs] });
  assert.equal(chosen.statusCode, 200);
  assert.equal(boats()[0].captain_name, "Oma");
});

test("changed details leave the catch alone and follow to the biggest fish", async () => {
  const id = newId();
  await sign(id, boat(1));
  Object.assign(boats()[0], {
    returned: true,
    fishes: [{ id: 0, weights: 900 }],
  });
  // saved before the optional details existed
  delete boats()[0].starting_place;
  delete boats()[0].team;
  models.Fish.add({
    competition_id: String(competition._id),
    boat_number: 1,
    captain_name: "Kippari 1",
    fish_id: 0,
    weight: 900,
  });
  const { body } = await sign(id, boat(7), {
    create: false,
    expected: [{ ...boat(1), starting_place: undefined, team: undefined }],
  });
  assert.equal(body.result.returned, true);
  assert.deepEqual(body.result.fishes, [{ id: 0, weights: 900 }]);
  assert.equal(models.Fish.all()[0].boat_number, 7);
});

test("a deleted boat isn't signed in again by an old change", async () => {
  const { statusCode } = await sign(newId(), boat(1), { create: false });
  assert.equal(statusCode, 404);
  assert.equal(boats().length, 0);
});

test("a finished competition accepts only what it already has", async () => {
  const id = newId();
  await sign(id, boat(1));
  models.Competition.all()[0].status = "final";
  assert.equal((await sign(id, boat(1))).statusCode, 200);
  for (const refused of [
    await sign(newId(), boat(2)),
    await sign(id, boat(2), { expected: [boat(1)] }),
  ]) {
    assert.equal(refused.statusCode, 409);
    assert.equal(refused.body.code, "competition-locked");
  }
  assert.equal(boats().length, 1);
});

test("others can't sign in, change or look at boats", async () => {
  const id = newId();
  await sign(id, boat(1));
  await addUser({ name: "vieras" });
  const stranger = await login("vieras");
  for (const refused of [
    await sign(newId(), boat(2), { cookies: stranger }),
    await sign(id, boat(1), { cookies: stranger }),
    await sign(id, boat(2), { cookies: stranger, expected: [boat(1)] }),
  ]) {
    assert.equal(refused.statusCode, 403);
    assert.equal(refused.body.result, undefined);
  }
  assert.equal(boats().length, 1);
});

test("incomplete details are refused", async () => {
  for (const details of [
    undefined,
    boat(0),
    boat("x"),
    boat(1, { captain_name: " " }),
    boat(1, { locality: "" }),
  ]) {
    assert.equal((await sign(newId(), details)).statusCode, 400);
  }
  assert.equal((await sign("x", boat(1))).statusCode, 400);
  assert.equal(boats().length, 0);
});
