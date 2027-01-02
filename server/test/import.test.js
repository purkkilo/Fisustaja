// Importing boats and finished results from a file.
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

const results = loadRouter("results");
const boats = () =>
  models.Result.all().toSorted((a, b) => a.boat_number - b.boat_number);

let cookies, competition;
beforeEach(async () => {
  resetDb();
  const user_id = String((await addUser({ name: "matti" }))._id);
  cookies = await login("matti");
  const cup = models.Cup.add({ user_id, name: "Cup", signees: [] });
  competition = models.Competition.add({
    user_id,
    name: "Kisa",
    fishes: [
      { id: 0, name: "Hauki", multiplier: 1 },
      { id: 1, name: "Kuha", multiplier: 2 },
    ],
    isCupCompetition: true,
    cup_id: String(cup._id),
    cup_placement_points: [{ placement: 1, points: 50 }],
    cup_participation_points: 5,
  });
});

const row = (boat_number, weights, over = {}) => ({
  details: {
    boat_number,
    captain_name: `Kippari ${boat_number}`,
    locality: "Kuopio",
  },
  returned: !!weights,
  fishes: (weights || []).map((w, id) => ({ id, weights: w })),
  biggest: [],
  ...over,
});
const send = (list, over = {}) =>
  call(results, "POST", "/import", {
    cookies,
    body: { competition_id: String(competition._id), boats: list, ...over },
  });

test("finished results are scored like weighed ones", async () => {
  const res = await send([
    row(1, [1000, 0]),
    row(2, [0, 2000], { biggest: [{ id: 1, weights: 1500 }] }),
    row(3, []),
  ]);
  assert.equal(res.statusCode, 201);
  assert.deepEqual(res.body.data, { added: 3, weighed: 3 });
  assert.deepEqual(
    boats().map((b) => [b.placement, b.total_points, b.cup_points_total]),
    [
      [2, 1000, 5],
      [1, 4000, 55],
      [3, 0, 5],
    ],
  );
  assert.equal(boats()[0].weighed_at, null);
  assert.equal(boats()[0].cup_id, competition.cup_id);
  assert.equal(models.Competition.all()[0].status, "all-in");
  assert.equal(models.Cup.all()[0].signees.length, 3);
  const [fish] = models.Fish.all();
  assert.deepEqual(
    [fish.name, fish.weight, fish.captain_name, fish.boat_number],
    ["Kuha", 1500, "Kippari 2", 2],
  );
});

test("without a catch the boats are only signed in", async () => {
  await send([row(1), row(2)]);
  assert.equal(models.Competition.all()[0].status, "signing");
  assert.ok(boats().every((b) => !b.returned));
});

test("a signed boat gets its catch, a weighed one stays", async () => {
  await send([row(1), row(2)]);
  const before = String(boats()[0]._id);
  const numberOnly = row(1, [700, 0], { details: { boat_number: 1 } });
  const res = await send([numberOnly, row(3, [100, 0])]);
  assert.deepEqual(res.body.data, { added: 1, weighed: 2 });
  assert.equal(String(boats()[0]._id), before);
  assert.equal(boats()[0].captain_name, "Kippari 1");
  assert.equal(boats()[0].total_points, 700);

  const again = await send([row(1, [900, 0])]);
  assert.equal(again.statusCode, 409);
  assert.equal(again.body.code, "boat-number-taken");
  assert.equal(again.body.boat_number, 1);
  assert.equal(boats()[0].total_points, 700);
  // signing in a number that is in use isn't a catch for it
  assert.equal((await send([row(2)])).statusCode, 409);
});

test("one bad row: nothing is saved", async () => {
  const bad = [
    [row(2, [1.5, 0])],
    [row(2, [-1, 0])],
    [row(2, [], { fishes: [{ id: 7, weights: 1 }] })],
    [row(2, [], { biggest: [{ id: 7, weights: 1 }] })],
    [row(2, [], { details: { boat_number: 2 } })],
    [row(2, [5, 0], { returned: false })],
    [row(1, [])], // the number twice
  ];
  for (const rows of bad) {
    const res = await send([row(1, [1000, 0]), ...rows]);
    assert.ok([400, 409].includes(res.statusCode), JSON.stringify(rows));
    assert.equal(boats().length, 0);
  }
  for (const list of [undefined, [], "x"]) {
    assert.equal((await send(list)).statusCode, 400);
  }
  assert.equal((await send([null])).statusCode, 400);
});

test("only the competition's people, and not after it is finished", async () => {
  await addUser({ name: "vieras" });
  const mine = cookies;
  cookies = await login("vieras");
  assert.equal((await send([row(1, [1, 0])])).statusCode, 403);
  cookies = {};
  assert.equal((await send([row(1, [1, 0])])).statusCode, 401);
  cookies = mine;
  models.Competition.all()[0].status = "final";
  const res = await send([row(1, [1, 0])]);
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.code, "competition-locked");
  assert.equal(boats().length, 0);
});
