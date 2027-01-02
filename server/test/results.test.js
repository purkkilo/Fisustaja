// Race-day safety of the results routes: one boat number per competition,
// and partial updates that leave the other fields alone.
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const {
  models,
  schemas,
  resetDb,
  loadRouter,
  call,
  addUser,
  login,
} = require("./helpers");

const results = loadRouter("results");

let matti, comp, other, boat1, boat2;

beforeEach(async () => {
  resetDb();
  const m = await addUser({ name: "matti" });
  matti = await login("matti");
  comp = models.Competition.add({
    user_id: String(m._id),
    name: "A",
    fishes: [{ id: 1, name: "Hauki", multiplier: 1 }],
  });
  other = models.Competition.add({ user_id: String(m._id), name: "B" });
  boat1 = models.Result.add({
    competition_id: String(comp._id),
    boat_number: 1,
    captain_name: "Eka",
    fishes: [],
    returned: false,
  });
  boat2 = models.Result.add({
    competition_id: String(comp._id),
    boat_number: 2,
    captain_name: "Toka",
    fishes: [],
    returned: false,
  });
});

const signee = (competition, boat_number) => ({
  competition_id: String(competition._id),
  boat_number,
  captain_name: `Kapteeni ${boat_number}`,
});

test("a boat number can't be signed in twice in the same competition", async () => {
  const taken = await call(results, "POST", "/", {
    cookies: matti,
    body: [signee(comp, 2)],
  });
  assert.equal(taken.statusCode, 409);
  assert.equal(taken.body.code, "boat-number-taken");
  assert.equal(taken.body.boat_number, 2);

  const sameBatch = await call(results, "POST", "/", {
    cookies: matti,
    body: [signee(comp, 7), signee(comp, 7)],
  });
  assert.equal(sameBatch.statusCode, 409);

  const otherComp = await call(results, "POST", "/", {
    cookies: matti,
    body: [signee(other, 2)],
  });
  assert.equal(otherComp.statusCode, 201);
  const free = await call(results, "POST", "/", {
    cookies: matti,
    body: [signee(comp, 3)],
  });
  assert.equal(free.statusCode, 201);
  assert.equal(models.Result.all().length, 4);
});

test("changing a boat's number to a taken one is a 409", async () => {
  const update = await call(results, "PUT", "/:id/update", {
    cookies: matti,
    params: { id: String(boat2._id) },
    body: { $set: { boat_number: 1 } },
  });
  assert.equal(update.statusCode, 409);

  const many = await call(results, "PUT", "/update-many", {
    cookies: matti,
    body: {
      ids: [String(boat1._id), String(boat2._id)],
      valueToSet: { $set: { boat_number: 9 } },
    },
  });
  assert.equal(many.statusCode, 400);

  // keeping its own number is fine
  const same = await call(results, "PUT", "/:id/update", {
    cookies: matti,
    params: { id: String(boat2._id) },
    body: { $set: { boat_number: 2, captain_name: "Uusi" } },
  });
  assert.equal(same.statusCode, 200);
  assert.equal(
    models.Result.all().find((r) => r._id === boat2._id).captain_name,
    "Uusi",
  );
});

test("a $set update changes only the fields it names", async () => {
  // weighing on one laptop...
  await call(results, "PUT", "/:id/update", {
    cookies: matti,
    params: { id: String(boat1._id) },
    body: {
      $set: { fishes: [{ id: 1, weights: 1200 }], returned: true },
    },
  });
  // ...and a signing edit from another laptop's older copy
  await call(results, "PUT", "/:id/update", {
    cookies: matti,
    params: { id: String(boat1._id) },
    body: { $set: { captain_name: "Korjattu", locality: "Kuopio" } },
  });
  const saved = models.Result.all().find((r) => r._id === boat1._id);
  assert.deepEqual(saved.fishes, [{ id: 1, weights: 1200 }]);
  assert.equal(saved.returned, true);
  assert.equal(saved.captain_name, "Korjattu");
});

test("the results model has a unique index on competition and boat number", () => {
  const unique = schemas.Result.indexes().find(
    ([fields]) => fields.competition_id && fields.boat_number,
  );
  assert.ok(unique, "index missing");
  assert.equal(unique[1].unique, true);
});

test("a catch that can't be read isn't saved", async () => {
  const params = { id: String(boat1._id) };
  const send = (method, path, body) =>
    call(results, method, path, { cookies: matti, params, body });
  const ids = [String(boat1._id)];
  const bad = [[null], "x", [{ id: 1, weights: "much" }], [{ id: 9 }]];
  for (const fishes of bad) {
    const shown = JSON.stringify(fishes);
    for (const res of [
      await send("PUT", "/:id/update", { $set: { fishes } }),
      await send("PUT", "/update-many", { ids, valueToSet: { fishes } }),
      await send("POST", "/", [{ ...signee(comp, 7), fishes }]),
    ]) {
      assert.equal(res.statusCode, 400, shown);
    }
  }
  for (const body of [
    { $set: { "fishes.0": null } },
    { $unset: { "fishes.0": "" } },
  ]) {
    assert.equal((await send("PUT", "/:id/update", body)).statusCode, 400);
  }
  assert.equal(models.Result.all().length, 2);
  assert.deepEqual(models.Result.all()[0].fishes, []);
});
