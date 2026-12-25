// The people a cup or a competition is shared with, and what each role may
// do. Leena owns the cup and its race, Olli organizes and Veera weighs.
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
const users = loadRouter("users");

const NAMES = ["leena", "olli", "veera", "vieras", "yllapito"];
const ids = {};
const cookies = {};
let cup, race, other, single, boat;

beforeEach(async () => {
  resetDb();
  for (const name of NAMES) {
    const user = await addUser({ name, is_admin: name === "yllapito" });
    ids[name] = String(user._id);
    cookies[name] = await login(name);
  }
  const people = [
    { user_id: ids.olli, role: "organizer" },
    { user_id: ids.veera, role: "weigher" },
  ];
  const own = { user_id: ids.leena, isPublic: false };
  cup = models.Cup.add({
    ...own,
    name: "Cup",
    year: "2030",
    members: [...people],
  });
  const competition = (fields) =>
    models.Competition.add({
      ...own,
      isCupCompetition: true,
      cup_id: String(cup._id),
      cup_name: "Cup",
      status: "weighing",
      fishes: [{ id: 0, name: "Hauki", multiplier: 1 }],
      ...fields,
    });
  race = competition({ name: "Race" });
  other = competition({ name: "Other" });
  // not in a cup, shared by itself
  single = competition({
    name: "Single",
    isCupCompetition: false,
    cup_id: undefined,
    members: [...people],
  });
  boat = models.Result.add({
    competition_id: String(race._id),
    cup_id: String(cup._id),
    boat_number: 1,
    captain_name: "Kippari",
    crew: ["Pekka"],
    fishes: [],
  });
});

const as = (name, router, method, path, params, body) =>
  call(router, method, path, { cookies: cookies[name], params, body });
const get = (name, router, query = {}) =>
  call(router, "GET", "/", { cookies: cookies[name], query });
const names = (res) => res.body.map((d) => d.name).sort();
const byId = (doc) => ({ id: String(doc._id) });

/** Which of the users may do it: "leena olli" */
async function allowed(change) {
  const may = [];
  for (const name of NAMES.slice(0, 4)) {
    const { statusCode } = await change(name);
    assert.ok([200, 201, 403].includes(statusCode), `${name}: ${statusCode}`);
    if (statusCode !== 403) may.push(name);
  }
  return may.join(" ");
}

test("a cup's people have their role in its competitions too", async () => {
  const seen = async (name) => {
    const comps = await get(name, competitions);
    const list = await get(name, cups);
    return [names(comps), names(list), comps.body[0]?.role];
  };
  const all = ["Other", "Race", "Single"];
  assert.deepEqual(await seen("leena"), [all, ["Cup"], "owner"]);
  assert.deepEqual(await seen("olli"), [all, ["Cup"], "organizer"]);
  assert.deepEqual(await seen("veera"), [all, ["Cup"], "weigher"]);
  assert.deepEqual(await seen("vieras"), [[], [], undefined]);

  for (const [name, role] of [
    ["olli", "organizer"],
    ["veera", "weigher"],
    ["yllapito", "owner"],
  ]) {
    const one = await get(name, competitions, { _id: String(race._id) });
    assert.equal(one.body.role, role);
  }
  const hidden = await get("vieras", competitions, { _id: String(race._id) });
  assert.equal(hidden.statusCode, 404);
});

test("the people see the boats with their crews, others nothing", async () => {
  for (const query of [{}, { competition_id: String(race._id) }]) {
    const seen = await get("veera", results, query);
    assert.deepEqual(seen.body[0].crew, ["Pekka"]);
    assert.deepEqual((await get("vieras", results, query)).body, []);
  }
});

test("who is in the list isn't told with the cups and competitions", async () => {
  race.isPublic = cup.isPublic = true;
  for (const router of [competitions, cups]) {
    for (const query of [{}, { isPublic: "true" }]) {
      const { body } = await get("leena", router, query);
      assert.ok(body.length);
      assert.ok(body.every((d) => !("members" in d)));
    }
  }
  const visitor = await call(competitions, "GET", "/", {
    query: { isPublic: "true" },
  });
  assert.equal(visitor.body[0].role, undefined);
  assert.equal(visitor.body[0].members, undefined);
});

test("an admin's own list has the shared ones, the full list all", async () => {
  assert.equal((await get("yllapito", competitions)).body.length, 3);
  const own = () =>
    get("yllapito", competitions, { user_id: ids.yllapito }).then(names);
  assert.deepEqual(await own(), []);
  single.members.push({ user_id: ids.yllapito, role: "weigher" });
  assert.deepEqual(await own(), ["Single"]);
});

test("signing in and weighing are for everyone in the list", async () => {
  const everyone = "leena olli veera";
  let number = 10;
  const id = byId(boat);
  const may = {
    "sign in": (name) =>
      as(name, results, "POST", "/", {}, [
        {
          competition_id: String(race._id),
          boat_number: number++,
          captain_name: "Uusi",
        },
      ]),
    edit: (name) =>
      as(name, results, "PUT", "/:id/update", id, {
        $set: { captain_name: "K" },
      }),
    weigh: (name) =>
      as(name, results, "PUT", "/:id/weigh", id, {
        fishes: [{ id: 0, weights: 500 }],
      }),
    "biggest fish": (name) =>
      as(
        name,
        fishes,
        "PUT",
        "/biggest",
        {},
        {
          competition_id: String(race._id),
          boat_number: 1,
          fish_id: 0,
          weight: 500,
        },
      ),
  };
  for (const [what, change] of Object.entries(may)) {
    assert.equal(await allowed(change), everyone, what);
  }
});

test("organizers change, publish and finish; owners delete", async () => {
  const update = ($set) => (name) =>
    as(name, competitions, "PUT", "/:id/update", byId(race), { $set });
  assert.equal(await allowed(update({ name: "Uusi" })), "leena olli");
  assert.equal(await allowed(update({ isPublic: true })), "leena olli");
  const replace = (name) =>
    as(name, competitions, "PUT", "/:id/replace", byId(race), {
      name: "Tallennettu",
      cup_id: String(cup._id),
      isCupCompetition: true,
      members: [],
      user_id: ids[name],
    });
  assert.equal(await allowed(replace), "leena olli");
  const saved = await models.Competition.findById(race._id);
  assert.equal(saved.user_id, ids.leena);
  const finish = (final) => (name) =>
    as(name, competitions, "PUT", "/:id/finish", byId(race), { final });
  assert.equal(await allowed(finish(true)), "leena olli");
  assert.equal(await allowed(finish(false)), "leena olli");

  const remove = (name) => as(name, competitions, "DELETE", "/:id", byId(race));
  for (const name of ["olli", "veera", "vieras"]) {
    assert.equal((await remove(name)).statusCode, 403);
  }
  assert.equal((await remove("leena")).statusCode, 200);
});

test("saving the settings keeps the people", async () => {
  await as("olli", competitions, "PUT", "/:id/replace", byId(single), {
    name: "S",
    members: [{ user_id: ids.vieras, role: "organizer" }],
  });
  await as("olli", competitions, "PUT", "/:id/update", byId(single), {
    $set: { members: [], "members.0.role": "weigher" },
  });
  const saved = await models.Competition.findById(single._id);
  assert.deepEqual(
    saved.members.map((m) => m.user_id),
    [ids.olli, ids.veera],
  );
});

test("the cup's details, boats and new competitions are the organizers'", async () => {
  const id = byId(cup);
  let number = 20;
  const may = {
    details: (name) =>
      as(name, cups, "PUT", "/:id/update", id, { $set: { year: "2031" } }),
    "adding a boat": (name) =>
      as(name, cups, "POST", "/:id/boats", id, {
        boat_number: number++,
        captain_name: "K",
      }),
    "a new competition": (name) =>
      as(name, competitions, "POST", "/", {}, [
        { name: "Uusi", cup_id: String(cup._id) },
      ]),
  };
  for (const [what, change] of Object.entries(may)) {
    assert.equal(await allowed(change), "leena olli", what);
  }
  // Olli's own competition in the cup is Leena's to manage as well
  const made = models.Competition.all().find((c) => c.user_id === ids.olli);
  const seen = await get("leena", competitions, { _id: String(made._id) });
  assert.equal(seen.body.role, "owner");
});

test("only the owner moves a competition to another cup", async () => {
  const ollisCup = models.Cup.add({ user_id: ids.olli, name: "Ollin" });
  const move = (name, fields) =>
    as(name, competitions, "PUT", "/:id/update", byId(single), {
      $set: fields,
    });
  const toOlli = { cup_id: String(ollisCup._id), isCupCompetition: true };
  assert.equal((await move("olli", toOlli)).statusCode, 403);
  const replaced = await as(
    "olli",
    competitions,
    "PUT",
    "/:id/replace",
    byId(single),
    { name: "S", ...toOlli },
  );
  assert.equal(replaced.statusCode, 403);
  // Leena has no role in Olli's cup
  assert.equal((await move("leena", toOlli)).statusCode, 403);
  const own = { cup_id: String(cup._id), isCupCompetition: true };
  assert.equal((await move("leena", own)).statusCode, 200);

  const out = { isCupCompetition: false };
  const leave = (name) =>
    as(name, competitions, "PUT", "/:id/update", byId(race), { $set: out });
  assert.equal((await leave("olli")).statusCode, 403);
  assert.equal((await leave("leena")).statusCode, 200);
});

test("people of one competition can read its cup's boats, not change them", async () => {
  models.Competition.all()
    .find((c) => c.name === "Race")
    .members.push({ user_id: ids.vieras, role: "organizer" });
  cup.signees = [{ boat_number: 1, captain_name: "K", crew: ["Pekka"] }];
  const read = await get("vieras", cups, { _id: String(cup._id) });
  assert.deepEqual(read.body.signees[0].crew, ["Pekka"]);
  assert.equal(read.body.role, undefined);
  assert.deepEqual((await get("vieras", cups)).body, []);
  assert.deepEqual(names(await get("vieras", competitions)), ["Race"]);
  const save = await as("vieras", cups, "PUT", "/:id/update", byId(cup), {
    $set: { name: "X" },
  });
  assert.equal(save.statusCode, 403);
  // but its settings can be saved, though it is in Leena's cup
  const settings = await as(
    "vieras",
    competitions,
    "PUT",
    "/:id/replace",
    byId(race),
    { name: "Race", cup_id: String(cup._id), isCupCompetition: true },
  );
  assert.equal(settings.statusCode, 200);
});

test("the owner adds, changes and removes people", async () => {
  const people = (res) => res.body.members.map((m) => `${m.name} ${m.role}`);
  const put = (by, body) =>
    as(by, competitions, "PUT", "/:id/members", byId(single), body);
  const added = await put("leena", { name: " Vieras ", role: "weigher" });
  assert.deepEqual(people(added), [
    "olli organizer",
    "veera weigher",
    "vieras weigher",
  ]);
  assert.deepEqual(added.body.owner, { user_id: ids.leena, name: "leena" });
  assert.equal(added.body.cup, null);
  assert.equal((await get("vieras", competitions)).body[0].role, "weigher");

  const changed = await put("leena", { name: "vieras", role: "organizer" });
  assert.equal(people(changed)[2], "vieras organizer");
  assert.equal(changed.body.members.length, 3);

  const remove = (by) =>
    as(by, competitions, "DELETE", "/:id/members/:userId", {
      ...byId(single),
      userId: ids.vieras,
    });
  assert.equal((await remove("vieras")).statusCode, 403);
  assert.equal(people(await remove("leena")).length, 2);
  assert.deepEqual((await get("vieras", competitions)).body, []);
});

test("what can't be added is refused with a reason", async () => {
  const put = async (by, body) => {
    const res = await as(by, cups, "PUT", "/:id/members", byId(cup), body);
    return [res.statusCode, res.body.code];
  };
  const role = "organizer";
  assert.deepEqual(await put("olli", { name: "vieras", role }), [
    403,
    undefined,
  ]);
  for (const name of ["kuka", "", ".*", { $ne: "" }]) {
    assert.deepEqual(await put("leena", { name, role }), [404, "unknown-user"]);
  }
  assert.deepEqual(await put("leena", { name: "leena", role }), [
    409,
    "already-owner",
  ]);
  for (const bad of ["owner", undefined, { $ne: "" }]) {
    assert.equal((await put("leena", { name: "vieras", role: bad }))[0], 400);
  }
  assert.equal(cup.members.length, 2);
});

test("a competition's list has its cup's people as well", async () => {
  const list = (name) =>
    as(name, competitions, "GET", "/:id/members", byId(race));
  const { body } = await list("olli");
  assert.deepEqual(body.members, []);
  assert.equal(body.cup.name, "Cup");
  assert.deepEqual(
    body.cup.members.map((m) => m.name),
    ["olli", "veera"],
  );
  assert.equal((await list("veera")).statusCode, 403);
  assert.equal((await list("vieras")).statusCode, 403);
});

test("a removed account is no longer in the lists", async () => {
  await as("yllapito", users, "DELETE", "/:id", { id: ids.olli });
  assert.deepEqual(
    [cup, single].map((d) => d.members.map((m) => m.user_id)),
    [[ids.veera], [ids.veera]],
  );
});
