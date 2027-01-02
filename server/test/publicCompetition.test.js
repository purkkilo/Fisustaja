// What visitors get of one public competition is kept in memory until the
// competition changes, and the lists have only what they show.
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
const fishes = loadRouter("fishes");

let matti, cup, race, boat, id;

beforeEach(async () => {
  resetDb();
  const user_id = String((await addUser({ name: "matti" }))._id);
  matti = await login("matti");
  cup = models.Cup.add({ user_id, name: "Cup", isPublic: true, signees: [] });
  race = models.Competition.add({
    user_id,
    members: [{ user_id: "someone", role: "weigher" }],
    cup_id: String(cup._id),
    cup_name: "Cup",
    name: "Kisa",
    isPublic: true,
    status: "weighing",
    fishes: [{ id: 1, name: "Hauki", multiplier: 1 }],
  });
  id = String(race._id);
  boat = models.Result.add({
    competition_id: id,
    boat_number: 1,
    captain_name: "Anna",
    crew: ["Pekka"],
    returned: false,
    fishes: [],
  });
});

const visitor = { isPublic: "true" };
const ask = (router, query, cookies) =>
  call(router, "GET", "/", { query, cookies });
/** The three requests of a visitor's page. */
const page = async () => {
  const [one, boats, biggest] = await Promise.all([
    ask(competitions, { ...visitor, _id: id }),
    ask(results, { ...visitor, competition_id: id }),
    ask(fishes, { ...visitor, competition_id: id }),
  ]);
  return { status: one.statusCode, one: one.body, boats, biggest };
};
const change = async (router, method, path, body, params = { id }) => {
  const res = await call(router, method, path, {
    cookies: matti,
    params,
    body,
  });
  assert.ok(res.statusCode < 300, `${method} ${path}: ${res.statusCode}`);
};

/** How many times the database has been asked from now on. */
function countReads(t) {
  const reads = [
    t.mock.method(models.Competition, "findOne"),
    t.mock.method(models.Result, "find"),
    t.mock.method(models.Fish, "find"),
  ];
  return () => reads.reduce((sum, { mock }) => sum + mock.callCount(), 0);
}

test("many visitors are one read until something changes", async (t) => {
  const reads = countReads(t);
  await Promise.all([...Array(20)].map(page));
  assert.equal(reads(), 3);
  const before = await page();
  assert.equal(reads(), 3);
  assert.equal(before.boats.body[0].captain_name, "Anna");
  // nothing that isn't for everyone
  assert.equal(before.boats.body[0].crew, undefined);
  assert.equal(before.one.members, undefined);
  assert.equal(before.one.role, undefined);
  assert.deepEqual(boat.crew, ["Pekka"]);

  const params = { id: String(boat._id) };
  const caught = { fishes: [{ id: 1, weights: 1200 }] };
  await change(results, "PUT", "/:id/weigh", caught, params);
  const after = await page();
  assert.equal(after.boats.body[0].total_points, 1200);
  assert.notEqual(after.one.live_version, before.one.live_version);
});

test("every kind of change shows right away", async () => {
  const fish = { competition_id: id, boat_number: 1, fish_id: 1, weight: 900 };
  await page();
  await change(fishes, "PUT", "/biggest", fish);
  assert.equal((await page()).biggest.body[0].weight, 900);

  await change(competitions, "PUT", "/:id/update", { name: "Uusi" });
  assert.equal((await page()).one.name, "Uusi");

  const params = { id: String(cup._id) };
  await change(cups, "PUT", "/:id/update", { name: "Uusi cup" }, params);
  assert.equal((await page()).one.cup_name, "Uusi cup");

  const source = { source_note: "Lehti" };
  await change(competitions, "PUT", "/:id/source", source);
  assert.equal((await page()).one.source_note, "Lehti");

  await change(competitions, "PUT", "/:id/finish", { final: true });
  assert.equal((await page()).one.status, "final");
  await change(competitions, "PUT", "/:id/finish", { final: false });

  const own = { id: String(boat._id) };
  await change(results, "DELETE", "/:id", undefined, own);
  const { boats, biggest } = await page();
  assert.deepEqual([boats.body, biggest.body], [[], []]);
});

test("one that is no longer public is gone at once", async () => {
  assert.equal((await page()).status, 200);
  await change(competitions, "PUT", "/:id/update", { isPublic: false });
  const hidden = await page();
  assert.deepEqual(
    [hidden.status, hidden.boats.statusCode, hidden.biggest.statusCode],
    [404, 404, 404],
  );
  await change(competitions, "PUT", "/:id/update", { isPublic: true });
  assert.equal((await page()).status, 200);
  await change(cups, "PUT", "/:id/update", { isTest: true }, { id: cup._id });
  assert.equal((await page()).status, 404);
});

test("an answer read during a change isn't kept", async (t) => {
  let answer;
  const slow = t.mock.method(models.Result, "find", () => {
    const old = [{ ...boat }];
    return new Promise((resolve) => (answer = () => resolve(old)));
  });
  const asked = page();
  while (!answer) await new Promise((resolve) => setImmediate(resolve));
  slow.mock.restore();
  const params = { id: String(boat._id) };
  const caught = { fishes: [{ id: 1, weights: 1200 }] };
  await change(results, "PUT", "/:id/weigh", caught, params);
  answer();
  assert.equal((await asked).boats.body[0].returned, false);
  assert.equal((await page()).boats.body[0].returned, true);
});

test("a change made straight to the database shows in a minute", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date() });
  await page();
  race.name = "Skriptin nimi";
  t.mock.timers.tick(59 * 1000);
  assert.equal((await page()).one.name, "Kisa");
  t.mock.timers.tick(1000);
  assert.equal((await page()).one.name, "Skriptin nimi");
});

test("a failed read isn't kept", async (t) => {
  const broken = t.mock.method(models.Result, "find", () =>
    Promise.reject(new Error("no database")),
  );
  assert.equal((await page()).status, 500);
  broken.mock.restore();
  assert.equal((await page()).status, 200);
});

test("the organizers and other questions don't get the kept answer", async () => {
  await page();
  const own = await ask(results, { ...visitor, competition_id: id }, matti);
  assert.deepEqual(own.body[0].crew, ["Pekka"]);
  const mine = await ask(competitions, { ...visitor, _id: id }, matti);
  assert.equal(mine.body.role, "owner");
  const none = { ...visitor, competition_id: id, boat_number: "7" };
  assert.deepEqual((await ask(results, none)).body, []);
  assert.equal((await ask(results, { competition_id: id })).statusCode, 401);
  const bad = await ask(competitions, { ...visitor, _id: "nonsense" });
  assert.equal(bad.statusCode, 400);
});

test("the version is the same for everyone, and isn't saved", async () => {
  const mine = await ask(competitions, { _id: id }, matti);
  assert.equal(mine.body.live_version, (await page()).one.live_version);
  await change(competitions, "PUT", "/:id/replace", mine.body);
  assert.equal(models.Competition.all()[0].live_version, undefined);
  const next = await ask(competitions, { _id: id }, matti);
  assert.notEqual(next.body.live_version, mine.body.live_version);
});

test("a brief list has only what a list shows", async () => {
  const list = async (query, cookies) =>
    (await ask(competitions, { ...visitor, ...query }, cookies)).body[0];
  const whole = await list({});
  assert.equal(whole.fishes.length, 1);

  const brief = await list({ brief: "true", winners: "true" });
  for (const field of ["fishes", "teams", "cup_placement_points", "members"]) {
    assert.equal(brief[field], undefined, field);
  }
  const { name, status, cup_id, cup_name, cup_public, boats, winners } = brief;
  assert.deepEqual(
    { name, status, cup_id, cup_name, cup_public, boats, winners },
    {
      name: "Kisa",
      status: "weighing",
      cup_id: String(cup._id),
      cup_name: "Cup",
      cup_public: true,
      boats: 1,
      winners: [],
    },
  );
  assert.equal((await list({ brief: "true" }, matti)).role, "owner");
});
