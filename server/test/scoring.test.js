// Server-side scoring, status and the weighing / finishing routes.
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
const {
  scoreCompetition,
  statusFromBoats,
  currentStatus,
} = require("../utils/scoring");
const { migrateCompetitions } = require("../utils/recompute");

const results = loadRouter("results");
const competitions = loadRouter("competitions");

const FISHES = [
  { id: 1, name: "Hauki", multiplier: 1 },
  { id: 2, name: "Ahven", multiplier: 2 },
];
const cupCompetition = (extra = {}) => ({
  name: "Kisa",
  fishes: FISHES,
  isCupCompetition: true,
  cup_placement_points: [
    { placement: 1, points: 25 },
    { placement: 2, points: 20 },
    { placement: 3, points: 15 },
  ],
  cup_participation_points: 5,
  ...extra,
});

// ---- pure scoring ------------------------------------------------------------

test("points, shared placements and cup points", () => {
  const rows = [
    { _id: "a", returned: true, fishes: [{ id: 1, weights: 1000 }] },
    { _id: "b", returned: true, fishes: [{ id: 2, weights: 500 }] },
    { _id: "c", returned: true, fishes: [{ id: 1, weights: 300 }] },
    { _id: "d", returned: true, fishes: [] },
    { _id: "e", returned: false, fishes: [] },
  ];
  const scores = scoreCompetition(cupCompetition(), rows);
  assert.deepEqual(scores.get("a"), {
    total_points: 1000,
    placement: 1,
    cup_placement_points: 25,
    cup_participation_points: 5,
    cup_points_total: 30,
  });
  // 500 g x 2 ties with 1000 g x 1
  assert.equal(scores.get("b").placement, 1);
  assert.equal(scores.get("b").cup_points_total, 30);
  assert.equal(scores.get("c").placement, 3);
  assert.equal(scores.get("c").cup_points_total, 20);
  // came back without fish: placed, participation points only
  assert.equal(scores.get("d").placement, 4);
  assert.equal(scores.get("d").cup_points_total, 5);
  // still on the water: not placed, no cup points
  assert.equal(scores.get("e").placement, null);
  assert.equal(scores.get("e").cup_points_total, 0);
});

test("a competition outside a cup gives no cup points", () => {
  const scores = scoreCompetition(
    { fishes: FISHES, isCupCompetition: false, cup_participation_points: 5 },
    [{ _id: "a", returned: true, fishes: [{ id: 1, weights: 10 }] }],
  );
  assert.equal(scores.get("a").cup_points_total, 0);
  assert.equal(scores.get("a").placement, 1);
});

test("status follows the boats unless final", () => {
  assert.equal(statusFromBoats([]), "draft");
  assert.equal(statusFromBoats([{ returned: false }]), "signing");
  assert.equal(
    statusFromBoats([{ returned: true }, { returned: false }]),
    "weighing",
  );
  assert.equal(statusFromBoats([{ returned: true }]), "all-in");
  assert.equal(currentStatus({ status: "final" }, []), "final");
  assert.equal(currentStatus({ state: "ended" }, []), "final");
  assert.equal(currentStatus({ isFinished: true, state: "x" }, []), "final");
  assert.equal(
    currentStatus({ isFinished: false, state: "weighting" }, [
      { returned: true },
    ]),
    "all-in",
  );
});

// ---- routes --------------------------------------------------------------------

let matti, comp, boat1, boat2;

beforeEach(async () => {
  resetDb();
  const m = await addUser({ name: "matti" });
  matti = await login("matti");
  comp = models.Competition.add({
    user_id: String(m._id),
    status: "signing",
    ...cupCompetition(),
  });
  boat1 = models.Result.add({
    competition_id: String(comp._id),
    boat_number: 1,
    captain_name: "Eka",
    fishes: [],
    returned: false,
    weighed_at: null,
  });
  boat2 = models.Result.add({
    competition_id: String(comp._id),
    boat_number: 2,
    captain_name: "Toka",
    fishes: [],
    returned: false,
    weighed_at: null,
  });
});

const weigh = (boat, body) =>
  call(results, "PUT", "/:id/weigh", {
    cookies: matti,
    params: { id: String(boat._id) },
    body,
  });

test("weighing saves the catch, scores and status", async () => {
  const res = await weigh(boat1, {
    fishes: [
      { id: 1, weights: 1200 },
      { id: 2, weights: 0 },
    ],
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.status, "weighing");
  assert.deepEqual(res.body.result.fishes, [{ id: 1, weights: 1200 }]);
  assert.equal(res.body.result.returned, true);
  assert.equal(res.body.result.total_points, 1200);
  assert.equal(res.body.result.placement, 1);
  assert.equal(res.body.result.cup_points_total, 30);
  assert.ok(res.body.result.weighed_at);
  assert.equal(comp.status, "weighing");

  const last = await weigh(boat2, { fishes: [] });
  assert.equal(last.body.status, "all-in");
  assert.equal(last.body.result.placement, 2);
  assert.equal(last.body.result.cup_points_total, 5);
});

test("weighing again is idempotent and keeps the first weigh-in time", async () => {
  const body = { fishes: [{ id: 2, weights: 400 }] };
  const first = await weigh(boat1, body);
  // the in-memory model hands out live objects: keep a copy
  const saved = JSON.parse(JSON.stringify(first.body.result));
  await new Promise((resolve) => setTimeout(resolve, 5));
  const again = await weigh(boat1, body);
  assert.deepEqual(JSON.parse(JSON.stringify(again.body.result)), saved);
  assert.equal(again.body.status, first.body.status);
});

test("back on the water clears the catch and the placement", async () => {
  await weigh(boat1, { fishes: [{ id: 1, weights: 100 }] });
  const res = await weigh(boat1, { returned: false });
  assert.equal(res.body.result.returned, false);
  assert.equal(res.body.result.weighed_at, null);
  assert.equal(res.body.result.placement, null);
  assert.equal(res.body.status, "signing");
});

test("a weighing with unknown species or bad weights is refused", async () => {
  assert.equal(
    (await weigh(boat1, { fishes: [{ id: 9, weights: 1 }] })).statusCode,
    400,
  );
  assert.equal(
    (await weigh(boat1, { fishes: [{ id: 1, weights: -5 }] })).statusCode,
    400,
  );
  assert.equal(
    (await weigh(boat1, { fishes: [{ id: 1, weights: 1.5 }] })).statusCode,
    400,
  );
  assert.equal((await weigh(boat1, {})).statusCode, 400);
  assert.equal(boat1.returned, false);
});

test("clients can't write scores or the status directly", async () => {
  await call(results, "PUT", "/:id/update", {
    cookies: matti,
    params: { id: String(boat1._id) },
    body: { $set: { total_points: 99999, placement: 1 } },
  });
  assert.notEqual(boat1.total_points, 99999);
  await call(competitions, "PUT", "/:id/update", {
    cookies: matti,
    params: { id: String(comp._id) },
    body: { $set: { status: "final", name: "Uusi" } },
  });
  assert.equal(comp.status, "signing");
  assert.equal(comp.name, "Uusi");
});

test("finishing and reopening a competition", async () => {
  await weigh(boat1, { fishes: [] });
  const finish = (final) =>
    call(competitions, "PUT", "/:id/finish", {
      cookies: matti,
      params: { id: String(comp._id) },
      body: { final },
    });
  assert.equal((await finish(true)).body.status, "final");
  // weighing a correction keeps it final
  assert.equal((await weigh(boat2, { fishes: [] })).body.status, "final");
  assert.equal((await finish(false)).body.status, "all-in");
  assert.equal((await finish("yes")).statusCode, 400);
});

test("changing a multiplier recalculates the points", async () => {
  await weigh(boat1, { fishes: [{ id: 2, weights: 100 }] });
  assert.equal(boat1.total_points, 200);
  await call(competitions, "PUT", "/:id/update", {
    cookies: matti,
    params: { id: String(comp._id) },
    body: {
      $set: { fishes: [FISHES[0], { ...FISHES[1], multiplier: 3 }] },
    },
  });
  assert.equal(boat1.total_points, 300);
});

test("old competitions move from state/isFinished to status", async () => {
  const old = models.Competition.add({
    ...cupCompetition(),
    user_id: "x",
    state: "ended",
    isFinished: true,
  });
  const running = models.Competition.add({
    ...cupCompetition(),
    user_id: "x",
    state: "weighting",
    isFinished: false,
  });
  models.Result.add({
    competition_id: String(running._id),
    boat_number: 1,
    fishes: [{ id: 1, weights: 500 }],
    returned: true,
  });
  await migrateCompetitions();
  assert.equal(old.status, "final");
  assert.equal(old.state, undefined);
  assert.equal(old.isFinished, undefined);
  assert.equal(running.status, "all-in");
  const result = models.Result.all().find(
    (r) => r.competition_id === String(running._id),
  );
  assert.equal(result.total_points, 500);
  assert.equal(result.placement, 1);
});
