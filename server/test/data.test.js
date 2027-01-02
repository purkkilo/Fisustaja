// What is stored: no field is dropped, fields stored twice stay the same,
// two laptops can save at once, and a change takes few database calls.
const { test, beforeEach, afterEach } = require("node:test");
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
const { checkData } = require("../scripts/checkData");
const { inTurn, waiting } = require("../utils/inTurn");

const competitions = loadRouter("competitions");
const cups = loadRouter("cups");
const fishes = loadRouter("fishes");
const results = loadRouter("results");

const FISHES = [
  { id: 0, name: "Hauki", multiplier: 1 },
  { id: 1, name: "Kuha", multiplier: 2 },
];

let matti, liisa, userId, cup, other;
const restore = [];

beforeEach(async () => {
  resetDb();
  userId = String((await addUser({ name: "matti" }))._id);
  await addUser({ name: "liisa" });
  matti = await login("matti");
  liisa = await login("liisa");
  cup = models.Cup.add({ user_id: userId, name: "Cup", year: "2026" });
  other = models.Cup.add({ user_id: userId, name: "Other", year: "2026" });
});
afterEach(() => restore.splice(0).forEach((undo) => undo()));

function addCompetition(boats, extra = {}) {
  const competition = models.Competition.add({
    user_id: userId,
    name: "Kisa",
    fishes: FISHES,
    status: "weighing",
    isCupCompetition: !!extra.cup_id,
    ...extra,
  });
  const list = boats.map((grams, i) =>
    models.Result.add({
      competition_id: String(competition._id),
      cup_id: extra.cup_id,
      boat_number: i + 1,
      captain_name: `Kippari ${i + 1}`,
      returned: grams !== null,
      fishes: grams ? [{ id: 0, weights: grams }] : [],
    }),
  );
  return { competition, boats: list, id: String(competition._id) };
}
const put = (router, path, id, body, cookies = matti) =>
  call(router, "PUT", path, { cookies, params: { id: String(id) }, body });
const weigh = (boat, grams) =>
  put(results, "/:id/weigh", boat._id, { fishes: [{ id: 0, weights: grams }] });
const cupResults = async (cupId) =>
  (
    await call(results, "GET", "/", {
      cookies: matti,
      query: { cup_id: String(cupId) },
    })
  ).body.length;
const settings = (competition, changes) => ({
  ...JSON.parse(JSON.stringify(competition)),
  ...changes,
});

// ---- nothing is dropped ----------------------------------------------------

test("a cup keeps how many competitions count", async () => {
  const { body } = await call(cups, "POST", "/", {
    cookies: matti,
    body: [{ name: "New", year: "2026", meaningful_competitions: 4 }],
  });
  assert.equal(body.data.meaningful_competitions, 4);
  await put(cups, "/:id/update", body.data._id, {
    $set: { meaningful_competitions: 3 },
  });
  const { body: saved } = await call(cups, "GET", "/", {
    cookies: matti,
    query: { _id: String(body.data._id) },
  });
  assert.equal(saved.meaningful_competitions, 3);
  assert.equal(cup.meaningful_competitions, -1); // all of them
});

test("a boat keeps its starting place", async () => {
  const { id } = addCompetition([]);
  const { body } = await call(results, "POST", "/", {
    cookies: matti,
    body: [{ competition_id: id, boat_number: 1, starting_place: "Satama" }],
  });
  assert.equal(body.data.starting_place, "Satama");
  await put(results, "/:id/update", body.data._id, {
    $set: { starting_place: "Laituri" },
  });
  assert.equal(models.Result.all()[0].starting_place, "Laituri");
});

test("cup lists leave the boats out, one cup has them", async () => {
  cup.signees = [{ boat_number: 1, captain_name: "A" }];
  const list = await call(cups, "GET", "/", { cookies: matti });
  assert.equal(list.body.length, 2);
  assert.ok(list.body.every((c) => c.name && !("signees" in c)));
  const one = await call(cups, "GET", "/", {
    cookies: matti,
    query: { _id: String(cup._id) },
  });
  assert.equal(one.body.signees.length, 1);
});

// ---- fields stored twice ---------------------------------------------------

test("the boats follow their competition to another cup, and out of it", async () => {
  const { competition, id } = addCompetition([500, 400], {
    cup_id: String(cup._id),
  });
  models.Fish.add({ competition_id: id, boat_number: 1, fish_id: 0 });
  assert.equal(await cupResults(cup._id), 2);

  const move = (changes) =>
    put(competitions, "/:id/replace", id, settings(competition, changes));
  assert.equal(
    (await move({ cup_id: String(other._id), cup_name: "Cup" })).statusCode,
    200,
  );
  assert.equal(await cupResults(cup._id), 0);
  assert.equal(await cupResults(other._id), 2);
  assert.equal(models.Fish.all()[0].cup_id, String(other._id));
  assert.equal(models.Competition.all()[0].cup_name, "Other");

  await move({ isCupCompetition: false, cup_id: undefined });
  assert.equal(await cupResults(other._id), 0);
  assert.equal(models.Fish.all()[0].cup_id, "-");

  // and back, with an update
  await put(competitions, "/:id/update", id, {
    $set: { isCupCompetition: true, cup_id: String(cup._id) },
  });
  assert.equal(await cupResults(cup._id), 2);
});

test("a signed boat gets the competition's cup, whatever was sent", async () => {
  const { id } = addCompetition([], { cup_id: String(cup._id) });
  await call(results, "POST", "/", {
    cookies: matti,
    body: [{ competition_id: id, boat_number: 1, cup_id: "elsewhere" }],
  });
  assert.equal(models.Result.all()[0].cup_id, String(cup._id));
});

test("renaming a cup renames it in its competitions", async () => {
  const { competition } = addCompetition([], {
    cup_id: String(cup._id),
    cup_name: "Cup",
  });
  const outside = addCompetition([], {
    cup_id: String(other._id),
    cup_name: "Other",
  });
  await put(cups, "/:id/update", cup._id, { $set: { name: "Uusi" } });
  assert.equal(competition.cup_name, "Uusi");
  assert.equal(outside.competition.cup_name, "Other");
});

test("a boat's biggest fish follows its number and captain", async () => {
  const { id, boats } = addCompetition([500, 400]);
  const fish = models.Fish.add({
    competition_id: id,
    boat_number: 1,
    fish_id: 0,
    captain_name: "Kippari 1",
  });
  // left by a boat 7 that was deleted before fish were deleted with it
  models.Fish.add({ competition_id: id, boat_number: 7, fish_id: 0 });
  await put(results, "/:id/update", boats[0]._id, {
    $set: { captain_name: "Korjattu", boat_number: 7 },
  });
  assert.deepEqual(models.Fish.all(), [fish]);
  assert.equal(fish.captain_name, "Korjattu");
  assert.equal(fish.boat_number, 7);

  await call(results, "DELETE", "/:id", {
    cookies: matti,
    params: { id: String(boats[0]._id) },
  });
  assert.equal(models.Fish.all().length, 0);
});

test("a boat has one biggest fish per species", async () => {
  const { id } = addCompetition([500], { cup_id: String(cup._id) });
  const save = (body, cookies = matti) =>
    call(fishes, "PUT", "/biggest", {
      cookies,
      body: { competition_id: id, boat_number: 1, fish_id: 0, ...body },
    });
  assert.equal((await save({ weight: "900" })).body.weight, 900);
  await save({ weight: 1200 });
  await save({ weight: 300, fish_id: 1 });
  assert.deepEqual(
    models.Fish.all().map((f) => [f.name, f.weight, f.captain_name, f.cup_id]),
    [
      ["Hauki", 1200, "Kippari 1", String(cup._id)],
      ["Kuha", 300, "Kippari 1", String(cup._id)],
    ],
  );
  assert.equal((await save({ weight: 1.5 })).statusCode, 400);
  assert.equal((await save({ weight: 5, fish_id: 9 })).statusCode, 400);
  assert.equal((await save({ weight: 5, boat_number: 9 })).statusCode, 404);
  assert.equal((await save({ weight: 5 }, liisa)).statusCode, 403);
  assert.equal(models.Fish.all().length, 2);
});

test("the unique indexes: fish per boat and species, user name and email", () => {
  const unique = (name) =>
    schemas[name]
      .indexes()
      .filter(([, options]) => options.unique)
      .map(([fields]) => Object.keys(fields).join(" "));
  assert.deepEqual(unique("Fish"), ["competition_id boat_number fish_id"]);
  assert.deepEqual(unique("User"), ["name", "email"]);
});

// ---- saving at the same time -----------------------------------------------

/** Replace a model's method for one test: `wrap` gets the original. */
function replaceMethod(model, name, wrap) {
  const original = model[name];
  model[name] = wrap(original.bind(model));
  restore.push(() => (model[name] = original));
}

test("two laptops weighing at once leave the right placements", async () => {
  const { boats } = addCompetition([500, 400, 300, null, null]);
  // the first one's scores take longer to save than the second's
  let calls = 0;
  replaceMethod(models.Result, "bulkWrite", (write) => async (ops) => {
    if (calls++ === 0) await new Promise((r) => setTimeout(r, 40));
    return write(ops);
  });
  await Promise.all([
    weigh(boats[3], 900),
    new Promise((r) => setTimeout(r, 10)).then(() => weigh(boats[4], 350)),
  ]);
  assert.deepEqual(
    boats.map((b) => b.placement),
    [2, 3, 5, 1, 4],
  );
  await new Promise((r) => setImmediate(r));
  assert.equal(waiting(), 0); // nothing is left in the queue
});

test("a failed change doesn't block the next one", async () => {
  const order = [];
  const failing = inTurn("a", async () => {
    order.push("fails");
    throw new Error("no");
  });
  const next = inTurn("A", async () => order.push("next"));
  await assert.rejects(failing, /no/);
  await next;
  assert.deepEqual(order, ["fails", "next"]);
});

// ---- a weighing that waited for the connection -----------------------------

test("a late weighing doesn't replace a newer one from another laptop", async () => {
  const { boats } = addCompetition([null]);
  const [boat] = boats;
  const send = (grams, expected, extra = {}) =>
    put(results, "/:id/weigh", boat._id, {
      fishes: [{ id: 0, weights: grams }],
      expected,
      ...extra,
    });
  const onWater = { returned: false };
  const first = { fishes: [{ id: 0, weights: 500 }] };

  const hour = 60 * 60 * 1000;
  assert.equal((await send(500, [onWater], { waited: hour })).statusCode, 200);
  const ago = Date.now() - new Date(boat.weighed_at);
  assert.ok(ago >= hour && ago < hour + 5000);
  // the answer got lost: the same one again
  assert.equal((await send(500, [onWater])).statusCode, 200);
  // corrected on the same laptop, which knows about the first one
  assert.equal((await send(600, [onWater, first])).statusCode, 200);

  const late = await send(700, [onWater, first]);
  assert.equal(late.statusCode, 409);
  assert.equal(late.body.code, "weighed-elsewhere");
  assert.deepEqual(late.body.result.fishes, [{ id: 0, weights: 600 }]);
  assert.equal(boat.total_points, 600);

  // marked as returned with the others, but never weighed
  Object.assign(boat, { returned: true, fishes: [], weighed_at: null });
  assert.equal((await send(700, [onWater])).statusCode, 200);
});

test("more than a tonne of a species is refused", async () => {
  const { competition, boats } = addCompetition([null]);
  const weigh = (weights) =>
    put(results, "/:id/weigh", boats[0]._id, { fishes: [{ id: 0, weights }] });
  const biggest = (weight) =>
    call(fishes, "PUT", "/biggest", {
      cookies: matti,
      body: {
        competition_id: String(competition._id),
        boat_number: boats[0].boat_number,
        fish_id: 0,
        weight,
      },
    });
  for (const save of [weigh, biggest]) {
    assert.equal((await save(1000001)).statusCode, 400);
    assert.equal((await save(1000000)).statusCode, 200);
  }
});

// ---- the cup's boats --------------------------------------------------------

const cupBoats = (method, number, body, cookies = matti) =>
  call(cups, method, number ? "/:id/boats/:number" : "/:id/boats", {
    cookies,
    params: { id: String(cup._id), number: String(number) },
    body,
  });
const sign = (id, boat) =>
  call(results, "POST", "/", {
    cookies: matti,
    body: [{ competition_id: id, ...boat }],
  });
const inCup = () => cup.signees.map((b) => [b.boat_number, b.captain_name]);

test("boats added on several laptops at once all stay in the cup", async () => {
  const cup_id = String(cup._id);
  const first = addCompetition([], { cup_id });
  const second = addCompetition([], { cup_id });
  // the first list takes longer to save than the later ones
  let calls = 0;
  replaceMethod(models.Cup, "updateOne", (write) => async (...args) => {
    if (calls++ === 0) await new Promise((r) => setTimeout(r, 40));
    return write(...args);
  });
  const all = await Promise.all([
    sign(first.id, { boat_number: 1, captain_name: "A" }),
    sign(first.id, { boat_number: 2, captain_name: "B" }),
    sign(second.id, { boat_number: 3, captain_name: "C" }),
    cupBoats("POST", null, { boat_number: 4, captain_name: "D" }),
  ]);
  assert.deepEqual(
    all.map((res) => res.statusCode),
    [201, 201, 201, 201],
  );
  assert.deepEqual(inCup().sort(), [
    [1, "A"],
    [2, "B"],
    [3, "C"],
    [4, "D"],
  ]);
});

test("the cup follows a boat only from where it first signed in", async () => {
  const cup_id = String(cup._id);
  const first = addCompetition([], { cup_id });
  const second = addCompetition([], { cup_id });
  await sign(first.id, { boat_number: 1, captain_name: "A", crew: [] });
  await sign(second.id, { boat_number: 1, captain_name: "X", crew: ["Liisa"] });
  assert.deepEqual(inCup(), [[1, "A"]]);
  assert.deepEqual(cup.signees[0].crew, ["Liisa"]); // was missing

  const [own, elsewhere] = models.Result.all();
  await put(results, "/:id/update", elsewhere._id, {
    $set: { captain_name: "Y" },
  });
  assert.deepEqual(inCup(), [[1, "A"]]);
  await put(results, "/:id/update", own._id, {
    $set: { captain_name: "Aa", locality: "Kuopio" },
  });
  assert.deepEqual(inCup(), [[1, "Aa"]]);
  assert.equal(cup.signees[0].locality, "Kuopio");

  await sign(addCompetition([]).id, { boat_number: 9, captain_name: "N" });
  assert.deepEqual(inCup(), [[1, "Aa"]]); // not a cup competition
});

test("the cup's boats are changed one at a time, by its owner", async () => {
  await cupBoats("POST", null, { boat_number: 1, captain_name: "A" });
  const added = await cupBoats("POST", null, {
    boat_number: "2",
    captain_name: "B",
    competition_id: "x",
  });
  assert.deepEqual(added.body.data[1], { boat_number: 2, captain_name: "B" });

  const taken = await cupBoats("POST", null, {
    boat_number: 2,
    captain_name: "C",
  });
  assert.equal(taken.statusCode, 409);
  assert.equal(taken.body.code, "boat-number-taken");
  for (const wrong of [{ boat_number: 3 }, { captain_name: "C" }]) {
    assert.equal((await cupBoats("POST", null, wrong)).statusCode, 400);
  }

  await cupBoats("PUT", 2, { captain_name: "Bb", boat_number: 7 });
  assert.deepEqual(inCup(), [
    [1, "A"],
    [2, "Bb"],
  ]);
  assert.equal((await cupBoats("PUT", 9, { crew: [] })).statusCode, 404);
  assert.equal((await cupBoats("DELETE", 1)).body.data.length, 1);
  assert.equal((await cupBoats("DELETE", 1)).statusCode, 200);
  assert.equal((await cupBoats("DELETE", 2, {}, liisa)).statusCode, 403);

  const whole = await put(cups, "/:id/update", cup._id, {
    $set: { signees: [] },
  });
  assert.equal(whole.statusCode, 400);
  assert.deepEqual(inCup(), [[2, "Bb"]]);
});

// ---- few database calls ----------------------------------------------------

test("saving takes a handful of database calls, however many boats", async () => {
  let calls = [];
  for (const [name, model] of Object.entries(models)) {
    for (const method of Object.getOwnPropertyNames(model)) {
      if (!/^(find|exists|update|insert|replace|delete|bulk)/.test(method))
        continue;
      replaceMethod(model, method, (original) => (...args) => {
        calls.push(`${name}.${method}`);
        return original(...args);
      });
    }
  }
  const { boats, id } = addCompetition([
    ...Array.from({ length: 50 }, (_, i) => 1000 + i),
    ...Array(10).fill(null),
  ]);
  await weigh(boats[50], 1);
  const run = (start, most) => {
    calls = [];
    return start().then((res) => {
      assert.ok(res.statusCode < 300, JSON.stringify(res.body));
      assert.ok(calls.length <= most, `${calls.length}: ${calls.join(", ")}`);
    });
  };
  await run(() => weigh(boats[51], 99999), 6); // everyone moves down
  await run(
    () =>
      put(results, "/:id/update", boats[0]._id, {
        $set: { locality: "Kuopio" },
      }),
    5,
  );
  await run(
    () => put(competitions, "/:id/update", id, { $set: { isPublic: true } }),
    3,
  );
  await run(
    () =>
      call(results, "PUT", "/update-many", {
        cookies: matti,
        body: {
          ids: boats.filter((b) => !b.returned).map((b) => String(b._id)),
          valueToSet: { $set: { returned: true } },
        },
      }),
    8,
  );
  const empty = addCompetition([]);
  await run(
    () =>
      call(results, "POST", "/", {
        cookies: matti,
        body: Array.from({ length: 60 }, (_, i) => ({
          competition_id: empty.id,
          boat_number: i + 1,
        })),
      }),
    7,
  );
  await run(
    () =>
      call(results, "GET", "/", {
        cookies: matti,
        query: { competition_id: id },
      }),
    3,
  );
});

// ---- npm run check-data and fix-data ----------------------------------------------------

test("check-data reports old mistakes, and fix-data repairs them", async () => {
  const { competition, boats, id } = addCompetition([500, 400], {
    cup_id: String(cup._id),
    cup_name: "Old name",
  });
  boats[0].cup_id = undefined;
  const fish = (weight, extra = {}) =>
    models.Fish.add({
      competition_id: id,
      cup_id: String(cup._id),
      boat_number: 1,
      fish_id: 0,
      name: "Hauki",
      captain_name: "Kippari 1",
      weight,
      ...extra,
    });
  fish(700);
  fish(900, { captain_name: "Vanha" });
  const lines = [];
  const log = (line) => lines.push(line);

  // a double boat number has to be sorted out by hand
  models.Result.add({ ...boats[1], _id: "copy" });
  const before = JSON.stringify([
    models.Fish.all(),
    models.Result.all(),
    models.Competition.all(),
  ]);
  assert.deepEqual(await checkData({ log }), { fixable: 4, manual: 1 });
  assert.equal(
    JSON.stringify([
      models.Fish.all(),
      models.Result.all(),
      models.Competition.all(),
    ]),
    before,
  );

  await checkData({ fix: true, log });
  assert.equal(competition.cup_name, "Cup");
  assert.equal(boats[0].cup_id, String(cup._id));
  assert.deepEqual(
    models.Fish.all().map((f) => [f.weight, f.captain_name]),
    [[900, "Kippari 1"]],
  );
  assert.deepEqual(await checkData({ log }), { fixable: 0, manual: 1 });
  assert.match(lines.at(-1), /boat number 2 is used 2 times/);
});
