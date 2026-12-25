// A finished competition is locked: nothing in it changes before it is
// opened again, except whether it is public.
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
const results = loadRouter("results");
const fishes = loadRouter("fishes");

const CATCH = [{ id: 0, weights: 1000 }];
let cookies, competition, id, weighed, onWater;
beforeEach(async () => {
  resetDb();
  const user_id = String((await addUser({ name: "matti" }))._id);
  cookies = await login("matti");
  competition = models.Competition.add({
    user_id,
    name: "Kisa",
    status: "final",
    fishes: [{ id: 0, name: "Hauki", multiplier: 1 }],
  });
  id = String(competition._id);
  const boat = (boat_number, fields) =>
    models.Result.add({
      competition_id: id,
      boat_number,
      captain_name: `Kippari ${boat_number}`,
      ...fields,
    });
  weighed = boat(1, { returned: true, fishes: CATCH });
  onWater = boat(2, { returned: false, fishes: [] });
  models.Fish.add({
    competition_id: id,
    boat_number: 1,
    fish_id: 0,
    weight: 900,
  });
});

const send = (router, method, path, params, body) =>
  call(router, method, path, { cookies, params, body });
const own = { id: () => ({ id }), of: (doc) => ({ id: String(doc._id) }) };
const weigh = (boat, body) =>
  send(results, "PUT", "/:id/weigh", own.of(boat), body);
const biggest = (weight) =>
  send(
    fishes,
    "PUT",
    "/biggest",
    {},
    {
      competition_id: id,
      boat_number: 1,
      fish_id: 0,
      weight,
    },
  );
const finish = (final) =>
  send(competitions, "PUT", "/:id/finish", own.id(), { final });
const stored = () =>
  JSON.stringify([
    models.Competition.all(),
    models.Result.all(),
    models.Fish.all(),
  ]);

const changes = {
  "signing a boat": () =>
    send(results, "POST", "/", {}, [
      { competition_id: id, boat_number: 3, captain_name: "Uusi" },
    ]),
  "editing a boat": () =>
    send(results, "PUT", "/:id/update", own.of(weighed), {
      $set: { captain_name: "Toinen" },
    }),
  "setting boats as returned": () =>
    send(
      results,
      "PUT",
      "/update-many",
      {},
      { ids: [String(onWater._id)], valueToSet: { $set: { returned: true } } },
    ),
  "deleting a boat": () => send(results, "DELETE", "/:id", own.of(weighed)),
  "weighing a boat": () => weigh(onWater, { fishes: CATCH }),
  "correcting a weighing": () =>
    weigh(weighed, { fishes: [{ id: 0, weights: 1001 }] }),
  "putting a boat back on the water": () => weigh(weighed, { returned: false }),
  "a biggest fish": () => biggest(950),
  "a changed setting": () =>
    send(competitions, "PUT", "/:id/update", own.id(), {
      $set: { isPublic: true, name: "Uusi" },
    }),
  "a removed setting": () =>
    send(competitions, "PUT", "/:id/update", own.id(), {
      $unset: { fishes: "" },
    }),
  "saving the settings": () =>
    send(competitions, "PUT", "/:id/replace", own.id(), { name: "Uusi" }),
  "deleting the competition": () =>
    send(competitions, "DELETE", "/:id", own.id()),
};

for (const [name, change] of Object.entries(changes)) {
  test(`a finished competition refuses ${name}`, async () => {
    const before = stored();
    const refused = await change();
    assert.equal(refused.statusCode, 409);
    assert.equal(refused.body.code, "competition-locked");
    assert.equal(stored(), before);

    assert.equal((await finish(false)).body.status, "weighing");
    assert.ok((await change()).statusCode < 300);
    assert.notEqual(stored(), before);
  });
}

test("a finished competition can be published and hidden", async () => {
  for (const isPublic of [true, false]) {
    const res = await send(competitions, "PUT", "/:id/update", own.id(), {
      $set: { isPublic },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(competition.isPublic, isPublic);
  }
});

test("what was saved before the lock may be sent again", async () => {
  const before = stored();
  const again = await weigh(weighed, { fishes: CATCH });
  assert.equal(again.statusCode, 200);
  assert.equal(again.body.status, "final");
  assert.equal(String(again.body.result._id), String(weighed._id));
  assert.equal((await biggest(900)).statusCode, 200);
  assert.equal(stored(), before);
});

test("a weighing in line behind the finishing is refused", async () => {
  await finish(false);
  const [finished, late] = await Promise.all([
    finish(true),
    weigh(onWater, { fishes: CATCH }),
  ]);
  assert.equal(finished.body.status, "final");
  assert.equal(late.statusCode, 409);
  assert.equal(onWater.returned, false);
});

test("a competition finished before `status` existed is locked too", async () => {
  competition.status = "weighing";
  competition.isFinished = true;
  assert.equal((await weigh(onWater, { fishes: CATCH })).statusCode, 409);
});
