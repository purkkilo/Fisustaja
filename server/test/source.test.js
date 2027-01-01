// Where the results are from: saving the link and the remark, and the
// command that fills them in for the Savo-Karjala Cup.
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
const { addSources } = require("../scripts/addSources");

const competitions = loadRouter("competitions");
const cups = loadRouter("cups");

const ids = {};
const cookies = {};
let cup, race;

beforeEach(async () => {
  resetDb();
  for (const name of ["leena", "olli", "veera", "vieras"]) {
    ids[name] = String((await addUser({ name }))._id);
    cookies[name] = await login(name);
  }
  const own = {
    user_id: ids.leena,
    members: [
      { user_id: ids.olli, role: "organizer" },
      { user_id: ids.veera, role: "weigher" },
    ],
  };
  cup = models.Cup.add({ ...own, name: "Cup", year: "2019" });
  race = models.Competition.add({
    ...own,
    name: "Kerimäki-uistelu",
    status: "final",
    start_date: new Date("2019-06-08T06:00:00Z"),
    cup_id: cup._id,
    cup_name: "Cup",
    isCupCompetition: true,
    fishes: [
      { id: 0, name: "Ahven", multiplier: 3 },
      { id: 1, name: "Hauki", multiplier: 1 },
    ],
  });
});

const put = (router, path, doc, body, user = "leena") =>
  call(router, "PUT", path, {
    cookies: cookies[user],
    params: { id: String(doc._id) },
    body,
  });
const setSource = (router, doc, body, user) =>
  put(router, "/:id/source", doc, body, user);
const LINK = "https://example.com/tulokset.pdf";
const stored = (Model) => {
  const { source_url, source_note } = Model.all()[0];
  return { source_url, source_note };
};

test("organizers save the source, also of a locked competition", async () => {
  const body = { source_url: ` ${LINK} `, source_note: " Vain osa " };
  const clean = { source_url: LINK, source_note: "Vain osa" };
  for (const [router, doc, Model] of [
    [competitions, race, models.Competition],
    [cups, cup, models.Cup],
  ]) {
    const res = await setSource(router, doc, body, "olli");
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, clean);
    assert.deepEqual(stored(Model), clean);
    await setSource(router, doc, {});
    assert.deepEqual(stored(Model), { source_url: "", source_note: "" });
  }
});

test("others can't save it", async () => {
  for (const [router, doc] of [
    [competitions, race],
    [cups, cup],
  ]) {
    const statuses = [];
    for (const user of ["veera", "vieras", undefined]) {
      const res = await call(router, "PUT", "/:id/source", {
        cookies: cookies[user] ?? {},
        params: { id: String(doc._id) },
        body: { source_url: LINK },
      });
      statuses.push(res.statusCode);
    }
    assert.deepEqual(statuses, [403, 403, 401]);
  }
  assert.equal(stored(models.Competition).source_url, undefined);
});

test("only a web address is a link", async () => {
  for (const body of [
    { source_url: "javascript:alert(1)" },
    { source_url: "tulokset.pdf" },
    { source_url: { $ne: 1 } },
    { source_url: `https://example.com/${"a".repeat(500)}` },
    { source_note: "a".repeat(301) },
    { source_note: ["a"] },
  ]) {
    const res = await setSource(competitions, race, body);
    assert.equal(res.statusCode, 400, JSON.stringify(body).slice(0, 60));
  }
  assert.equal(stored(models.Competition).source_url, undefined);
});

test("saving the settings keeps the source and can't change it", async () => {
  await setSource(competitions, race, { source_url: LINK });
  await setSource(cups, cup, { source_url: LINK });
  const bad = { source_url: "javascript:alert(1)" };
  models.Competition.all()[0].status = "weighing";
  const { _id, ...settings } = models.Competition.all()[0];
  const replaced = await put(competitions, "/:id/replace", race, {
    ...settings,
    ...bad,
    name: "Uusi nimi",
  });
  assert.equal(replaced.statusCode, 200);
  assert.equal(models.Competition.all()[0].name, "Uusi nimi");
  await put(competitions, "/:id/update", race, { $set: bad });
  await put(cups, "/:id/update", cup, { ...bad, name: "Uusi" });
  assert.equal(models.Cup.all()[0].name, "Uusi");
  assert.equal(stored(models.Competition).source_url, LINK);
  assert.equal(stored(models.Cup).source_url, LINK);

  for (const [router, item] of [
    [competitions, { name: "Uusi", ...bad }],
    [cups, { name: "Uusi", year: "2030", ...bad }],
  ]) {
    const res = await call(router, "POST", "/", {
      cookies: cookies.leena,
      body: [item],
    });
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.data.source_url, undefined);
  }
});

// ---- npm run add-sources ---------------------------------------------------

const run = async (answer = true) => {
  const lines = [];
  const changed = await addSources({
    confirm: async () => answer,
    log: (line) => lines.push(line),
  });
  return { changed, text: lines.join("\n") };
};
const addFish = (boat_number, name, weight) =>
  models.Fish.add({
    competition_id: race._id,
    cup_id: cup._id,
    boat_number,
    captain_name: `Kippari ${boat_number}`,
    fish_id: name === "Hauki" ? 1 : 0,
    name,
    weight,
  });
const addBoat = () =>
  models.Result.add({
    competition_id: race._id,
    boat_number: 1,
    captain_name: "Kippari 1",
    fishes: [],
  });
const biggest = () =>
  models.Fish.all().map((f) => [
    f.boat_number,
    f.captain_name,
    f.name,
    f.weight,
  ]);

test("the command links the files and corrects the made-up fishes", async () => {
  addBoat();
  addFish(1, "Ahven", 50);
  addFish(2, "Hauki", 80);
  const before = biggest();
  const refused = await run(false);
  assert.equal(refused.changed, false);
  assert.match(refused.text, /2019_Kerimaki\.pdf/);
  assert.equal(stored(models.Competition).source_url, undefined);
  assert.deepEqual(biggest(), before);

  assert.equal((await run()).changed, true);
  assert.match(stored(models.Competition).source_url, /\/2019_Kerimaki\.pdf$/);
  assert.match(stored(models.Cup).source_url, /\/2019_Cup\.pdf$/);
  assert.deepEqual(biggest(), [[1, "Kippari 1", "Hauki", 11770]]);
  assert.equal((await run()).changed, false);
});

test("the command leaves what somebody has corrected", async () => {
  addBoat();
  addFish(1, "Ahven", 50);
  addFish(2, "Hauki", 5000);
  await setSource(competitions, race, { source_url: LINK });
  await setSource(cups, cup, { source_url: LINK });
  // tests and other competitions have no published results
  const other = { start_date: new Date("2019-06-08"), user_id: ids.leena };
  models.Competition.add({ ...other, name: "Oma kisa" });
  models.Competition.add({ ...other, name: "Linnanveto", isTest: true });
  const before = biggest();
  assert.equal((await run()).changed, false);
  assert.deepEqual(biggest(), before);
  assert.equal(stored(models.Competition).source_url, LINK);
});

test("the command tells how many boats the file doesn't have", async () => {
  const add = (name, year, boats) => {
    const { _id } = models.Competition.add({
      name,
      user_id: ids.leena,
      start_date: new Date(`${year}-06-08T06:00:00Z`),
      fishes: [],
    });
    for (let n = 1; n <= boats; n++)
      models.Result.add({ competition_id: _id, boat_number: n, fishes: [] });
  };
  add("Linnanveto", 2017, 30);
  add("Kerimäki-uistelu", 2017, 34);
  // a boat was removed by hand: the numbers don't hold
  add("Akankivi-uistelu", 2013, 55);
  add("Linnanveto", 2018, 31);
  await run();
  const [, two, one, changed, none] = models.Competition.all().map(
    (c) => c.source_note,
  );
  assert.match(two, /on 28 venettä\. Lisäksi 2 venettä on lisätty/);
  assert.match(one, /on 33 venettä\. Lisäksi yksi vene on lisätty/);
  assert.deepEqual([changed, none], [undefined, undefined]);
});

test("the command adds published biggest fishes that are missing", async () => {
  const { _id } = models.Competition.add({
    name: "Linnanveto",
    user_id: ids.leena,
    start_date: new Date("2023-08-12T06:00:00Z"),
    fishes: [
      { id: 2, name: "Kuha", multiplier: 3 },
      { id: 3, name: "Hauki", multiplier: 1 },
    ],
  });
  const own = {
    competition_id: _id,
    boat_number: 2,
    captain_name: "Kippari 2",
  };
  models.Result.add({ ...own, fishes: [] });
  // typed in by hand since: it stays
  models.Fish.add({ ...own, fish_id: 3, name: "Hauki", weight: 7000 });
  await run();
  assert.deepEqual(biggest(), [
    [2, "Kippari 2", "Hauki", 7000],
    [2, "Kippari 2", "Kuha", 2280],
  ]);
  assert.equal((await run()).changed, false);
});

test("the command adds fishes deduced from the table, and says so", async () => {
  const add = (year, boats) => {
    const { _id } = models.Competition.add({
      name: "Linnanveto",
      user_id: ids.leena,
      start_date: new Date(`${year}-08-12T06:00:00Z`),
      fishes: [
        { id: 1, name: "Hauki", multiplier: 1 },
        { id: 3, name: "Kuha", multiplier: 3 },
      ],
    });
    for (const boat_number of boats)
      models.Result.add({
        competition_id: _id,
        boat_number,
        captain_name: `Kippari ${boat_number}`,
        fishes: [],
      });
    return _id;
  };
  add(2015, [2, 3]);
  // the organizer knows the biggest one: nothing is added to it
  const known = { boat_number: 9, captain_name: "Kippari 9", fish_id: 3 };
  models.Fish.add({
    ...known,
    competition_id: add(2016, [9, 23]),
    name: "Kuha",
    weight: 3600,
  });
  await run();
  assert.deepEqual(biggest(), [
    [9, "Kippari 9", "Kuha", 3600],
    [2, "Kippari 2", "Hauki", 7185],
    [3, "Kippari 3", "Kuha", 4030],
  ]);
  const [, deduced, typed] = models.Competition.all();
  assert.match(deduced.source_note, /\(Hauki, Kuha\) on päätelty/);
  assert.equal(typed.source_note, undefined);
  assert.equal((await run()).changed, false);
});
