// The records of the public results, and the previews of shared links.
const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  models,
  resetDb,
  loadRouter,
  call,
  addUser,
  login,
} = require("./helpers");
const { forgetRecords } = require("../utils/records");
const { namePatterns, searchByName } = require("../utils/nameSearch");

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "fisustaja-"));
process.env.PUBLIC_DIR = folder;
fs.writeFileSync(
  path.join(folder, "index.html"),
  "<html><head><title>Fisustaja</title></head><body></body></html>",
);
const app = require("../app");

const records = async () =>
  (await call(loadRouter("records"), "GET", "/")).body;

const addCup = (name, year, over = {}) =>
  models.Cup.add({
    user_id: "organizer",
    name,
    year: String(year),
    isPublic: true,
    signees: [],
    ...over,
  });
/** Boats: [captain_name, points, cup points, more fields] */
function addCompetition(cup, name, start_date, boats, over = {}) {
  const competition = models.Competition.add({
    user_id: "organizer",
    name,
    locality: "Kuopio",
    start_date,
    isPublic: true,
    status: "final",
    isCupCompetition: !!cup,
    cup_id: cup && String(cup._id),
    cup_participation_points: 5,
    ...over,
  });
  const sorted = boats.map((b) => b[1]).sort((a, b) => b - a);
  boats.forEach(([captain_name, total_points, cup_points_total, more], i) =>
    models.Result.add({
      competition_id: String(competition._id),
      cup_id: cup && String(cup._id),
      boat_number: i + 1,
      captain_name,
      returned: true,
      total_points,
      placement: sorted.indexOf(total_points) + 1,
      cup_points_total,
      ...more,
    }),
  );
  return competition;
}
const addFish = (competition, captain_name, name, weight) =>
  models.Fish.add({
    competition_id: String(competition._id),
    boat_number: 1,
    captain_name,
    name,
    weight,
  });

beforeEach(() => {
  resetDb();
  forgetRecords();
});

test("the cups' best three by year, from the best competitions", async () => {
  const old = addCup("Testicup", 2020, { meaningful_competitions: 1 });
  addCompetition(old, "A", "2020-06-01", [
    ["Anna", 100, 50],
    ["Bertta", 90, 40],
    ["Cecilia", 80, 30],
    ["Daavid", 70, 20],
  ]);
  addCompetition(old, "B", "2020-07-01", [
    ["Anna", 10, 20], // the worse one: participation points only
    ["Bertta", 100, 55],
    ["Cecilia", 0, 5],
    ["Daavid", 5, 10],
  ]);
  const newer = addCup("Testicup", 2021);
  addCompetition(newer, "C", "2021-06-01", [["Anna", 1, 50]]);
  // not decided: a competition is still to come, in private
  addCompetition(newer, "D", "2021-08-01", [], {
    status: "draft",
    isPublic: false,
  });
  addCompetition(
    addCup("Yksityinen", 2022, { isPublic: false }),
    "E",
    "2022-06-01",
    [["Eero", 9, 9]],
  );

  const { cups, people } = await records();
  assert.deepEqual(
    cups.map((c) => [c.year, c.provisional, c.competitions]),
    [
      ["2021", true, 1],
      ["2020", false, 2],
    ],
  );
  assert.deepEqual(
    cups[1].best.map((b) => [b.placement, b.captain_name, b.points]),
    [
      [1, "Bertta", 60],
      [2, "Anna", 55],
      [3, "Cecilia", 35],
    ],
  );
  const cupWins = (name) => people.find((p) => p.name === name).cupWins;
  assert.equal(cupWins("Bertta"), 1);
  assert.equal(cupWins("Anna"), 0); // only leads the newer one
});

test("this year's cup may get more competitions", async () => {
  const cup = addCup("Testicup", new Date().getFullYear());
  addCompetition(cup, "A", "2026-01-01", [["Anna", 100, 50]]);
  assert.equal((await records()).cups[0].provisional, true);
});

test("the heaviest fishes of each species", async () => {
  const shown = addCompetition(null, "Julkinen", "2020-06-01", []);
  const hidden = addCompetition(null, "Salainen", "2020-06-02", [], {
    isPublic: false,
  });
  const unfinished = addCompetition(null, "Kesken", "2020-06-03", [], {
    status: "weighing",
  });
  [3000, 9000, 1000, 2000, 5000, 4000].forEach((grams) =>
    addFish(
      shown,
      `Kippari ${grams}`,
      grams % 2000 ? "hauki " : "Hauki",
      grams,
    ),
  );
  addFish(shown, "Anna", "Kuha", 2500);
  addFish(hidden, "Salattu", "Kuha", 9900);
  addFish(unfinished, "Anna", "Kuha", 9800);

  const body = await records();
  assert.deepEqual(
    body.species.map((s) => [
      s.name.toLowerCase(),
      s.count,
      s.fishes.map((f) => f.weight),
    ]),
    [
      ["hauki", 6, [9000, 5000, 4000, 3000, 2000]],
      ["kuha", 1, [2500]],
    ],
  );
  assert.equal(body.species[0].fishes[0].competition.name, "Julkinen");
  assert.ok(!JSON.stringify(body).includes("Salattu"));
  assert.ok(!JSON.stringify(body).includes("organizer"));
});

test("the heaviest catches, all species together and one by one", async () => {
  const species = (...names) =>
    names.map((name, id) => ({ id, name, multiplier: 1 }));
  const caught = (...weights) => ({
    fishes: weights.map((w, id) => ({ id, weights: w })),
  });
  const a = addCompetition(
    null,
    "A",
    "2020-06-01",
    [
      ["Anna", 1, 0, caught(3000, 500, 6000)],
      ["Bertta", 1, 0, caught(4000, 0, 0)],
      ["Cecilia", 1, 0, { ...caught(9999), returned: false }],
      ["Daavid", 0, 0, caught(0, 0, 0)],
    ],
    { fishes: species("Hauki", "Muu", "Hauki +5kg") },
  );
  addCompetition(null, "B", "2021-06-01", [["Eero", 1, 0, caught(70, 900)]], {
    fishes: [
      { id: 0, name: "Kokonaispisteet", unit: "p" },
      { id: 1, name: "Muut kalat" },
    ],
  });
  addCompetition(null, "C", "2022-06-01", [["Salattu", 1, 0, caught(99999)]], {
    fishes: species("Hauki"),
    isPublic: false,
  });
  const { catches } = await records();
  const simple = (list) => list.map((c) => [c.captain_name, c.weight]);
  assert.deepEqual(simple(catches.total), [
    ["Anna", 9500],
    ["Bertta", 4000],
    ["Eero", 900],
  ]);
  assert.equal(catches.total[0].competition.name, "A");
  assert.equal(String(catches.total[0].competition._id), String(a._id));
  assert.ok(!("fishes" in catches.total[0].competition));
  const bySpecies = catches.species.map((s) => [s.name, simple(s.fishes)]);
  assert.deepEqual(Object.fromEntries(bySpecies), {
    Hauki: [
      ["Bertta", 4000],
      ["Anna", 3000],
    ],
    // the same as "Muut kalat"
    Muu: [
      ["Eero", 900],
      ["Anna", 500],
    ],
  });
});

test("the closest and the biggest competitions", async () => {
  const fishes = [{ id: 0, name: "Hauki" }];
  const boat = (name, points) => [
    name,
    points,
    0,
    { fishes: [{ id: 0, weights: points }] },
  ];
  addCompetition(
    null,
    "Tasainen",
    "2020-06-01",
    [boat("Bertta", 990), boat("Anna", 1000), boat("Cecilia", 0)],
    { fishes },
  );
  addCompetition(
    null,
    "Tasapeli",
    "2021-06-01",
    [boat("Daavid", 500), boat("Eero", 500)],
    { fishes },
  );
  // only points: not grams
  addCompetition(null, "Vain pisteet", "2012-06-01", [boat("Anna", 9000)], {
    fishes: [{ id: 0, name: "Kokonaispisteet", unit: "p" }],
  });
  addCompetition(
    null,
    "Yksityinen",
    "2022-06-01",
    [boat("Salattu", 70000), boat("Salaisuus", 70000)],
    { fishes, isPublic: false },
  );
  const { races } = await records();
  const simple = (list, field) =>
    list.map((race) => [race.competition.name, race[field]]);
  assert.deepEqual(simple(races.closest, "gap"), [
    ["Tasapeli", 0],
    ["Tasainen", 10],
  ]);
  assert.deepEqual(races.closest[1].best, [
    { captain_name: "Anna", placement: 1, points: 1000 },
    { captain_name: "Bertta", placement: 2, points: 990 },
  ]);
  assert.deepEqual(
    races.closest[0].best.map((b) => b.placement),
    [1, 1],
  );
  assert.deepEqual(simple(races.boats, "boats"), [
    ["Tasainen", 3],
    ["Tasapeli", 2],
    ["Vain pisteet", 1],
  ]);
  assert.deepEqual(simple(races.weight, "weight"), [
    ["Tasainen", 1990],
    ["Tasapeli", 1000],
  ]);
});

test("the boats and a boat's catch by year", async () => {
  const fishes = [{ id: 0, name: "Hauki" }];
  const inPoints = { id: 1, name: "Muut kalat", unit: "p" };
  const boats = (...grams) =>
    grams.map((weights, i) => [
      `Kippari ${i}`,
      weights,
      0,
      { fishes: [{ id: 0, weights }] },
    ]);
  addCompetition(null, "A", "2021-06-01", boats(3000, 1000, 0), { fishes });
  // still on the water when the competition was finished: nothing was weighed
  const [lost] = boats(0);
  lost[3] = { returned: false, placement: null };
  addCompetition(null, "B", "2021-07-01", [...boats(4000), lost], { fishes });
  // a part of the catch in points would make the average too small
  addCompetition(null, "C", "2021-08-01", boats(100), {
    fishes: [...fishes, inPoints],
  });
  addCompetition(null, "D", "2012-06-01", boats(900, 800), {
    fishes: [{ ...inPoints, id: 0 }],
  });
  const secret = { fishes, isPublic: false };
  addCompetition(null, "Yksityinen", "2022-06-01", boats(9000), secret);

  const { years } = await records();
  assert.deepEqual(years, [
    { year: 2012, competitions: 1, boats: 2, inGrams: 0, catch: null },
    { year: 2021, competitions: 3, boats: 2, inGrams: 2, catch: 2000 },
  ]);
});

test("wins and competitions by name", async () => {
  addCompetition(null, "A", "2020-06-01", [
    ["Anna Aalto", 100],
    ["Bertta", 100], // shares the first place
    ["Cecilia", 50, 0, { returned: false, placement: null }],
  ]);
  addCompetition(null, "B", "2021-06-01", [
    ["anna  aalto ", 100],
    ["Bertta", 90],
  ]);
  // nobody caught anything: nobody won
  addCompetition(null, "C", "2022-06-01", [
    ["Bertta", 0],
    ["Daavid", 0],
  ]);
  const { people, competitions, since } = await records();
  assert.equal(competitions, 3);
  assert.equal(new Date(since).getFullYear(), 2020);
  assert.deepEqual(
    people.map((p) => [p.name, p.wins, p.topThree, p.competitions]),
    [
      ["Anna Aalto", 2, 2, 2],
      ["Bertta", 1, 2, 3],
      ["Daavid", 0, 0, 1],
    ],
  );
});

test("species saved before they were checked don't stop the page", async () => {
  const boat = (fishes) => [["Anna", 500, 0, { fishes }]];
  const caught = [{ id: 0, weights: 500 }];
  const add = (name, fishes, catches) =>
    addCompetition(null, name, "2020-06-01", boat(catches), { fishes });
  add("Numero", [{ id: 0, name: 123 }], caught);
  add("Tyhjä", [null], [null, { id: 0, weights: 700 }]);
  add("Teksti", "Hauki", "500");
  add("Oikea", [{ id: 0, name: "Hauki" }], caught);
  const { competitions, catches } = await records();
  assert.equal(competitions, 4);
  assert.deepEqual(catches.species.map((s) => s.name).sort(), ["123", "Hauki"]);
  const found = await searchByName(namePatterns("anna"));
  assert.equal(found.total, 4);
});

test("nothing public yet", async () => {
  assert.deepEqual(await records(), {
    competitions: 0,
    since: null,
    cups: [],
    species: [],
    catches: { total: [], species: [] },
    people: [],
    races: { closest: [], boats: [], weight: [] },
    years: [],
  });
});

// ---- kept in memory ----

/** How many times the results have been read from now on. */
function countReads(t) {
  const { mock } = t.mock.method(models.Result, "find");
  return () => mock.callCount();
}

test("the records are counted once for everyone who asks", async (t) => {
  addCompetition(null, "A", "2020-06-01", [["Anna", 100]]);
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-06-01") });
  const reads = countReads(t);
  const all = await Promise.all([...Array(20)].map(records));
  assert.ok(all.every(({ competitions }) => competitions === 1));
  assert.equal(reads(), 1);

  // straight to the database: seen after five minutes
  addCompetition(null, "B", "2021-06-01", [["Bertta", 100]]);
  t.mock.timers.tick(4 * 60 * 1000);
  assert.equal((await records()).competitions, 1);
  assert.equal(reads(), 1);
  t.mock.timers.tick(60 * 1000);
  assert.equal((await records()).competitions, 2);
  assert.equal(reads(), 2);
});

test("a failed count isn't kept", async (t) => {
  addCompetition(null, "A", "2020-06-01", [["Anna", 100]]);
  const broken = t.mock.method(models.Cup, "find", () => ({
    lean: () => Promise.reject(new Error("no database")),
  }));
  const ask = () => call(loadRouter("records"), "GET", "/");
  assert.equal((await ask()).statusCode, 500);
  broken.mock.restore();
  assert.equal((await ask()).body.competitions, 1);
});

test("the organizers' changes show in the records right away", async () => {
  await addUser({ name: "admin", is_admin: true });
  const cookies = await login("admin");
  const change = async (router, method, path, params, body) => {
    const request = { cookies, params, body };
    const res = await call(loadRouter(router), method, path, request);
    assert.ok(res.statusCode < 300, `${method} ${path}: ${res.statusCode}`);
  };
  const cup = addCup("Testicup", 2020, {
    signees: [{ boat_number: 1, captain_name: "Anna" }],
  });
  const c = addCompetition(cup, "A", "2020-06-01", [["Anna", 100, 50]]);
  const inCompetition = { id: String(c._id) };
  const inCup = { id: String(cup._id) };
  const winner = async () => (await records()).cups[0]?.best[0].captain_name;
  const count = async () => (await records()).competitions;
  assert.equal(await winner(), "Anna");

  await change(
    "cups",
    "PUT",
    "/:id/boats/:number",
    { ...inCup, number: "1" },
    { captain_name: "Anna Aalto" },
  );
  assert.equal(await winner(), "Anna Aalto");
  await change("cups", "PUT", "/:id/update", inCup, { isPublic: false });
  assert.equal(await winner(), undefined);

  const publish = (isPublic) =>
    change("competitions", "PUT", "/:id/update", inCompetition, { isPublic });
  assert.equal(await count(), 1);
  await publish(false);
  assert.equal(await count(), 0);
  await publish(true);
  assert.equal(await count(), 1);
  const finish = (final) =>
    change("competitions", "PUT", "/:id/finish", inCompetition, { final });
  await finish(false);
  assert.equal(await count(), 0);
  await finish(true);
  assert.equal(await count(), 1);
  await finish(false);
  await change("competitions", "DELETE", "/:id", inCompetition);
  assert.equal(await count(), 0);
});

// ---- previews of shared links ----

let server;
before(
  () =>
    new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", resolve);
    }),
);
after(() => {
  server.close();
  fs.rmSync(folder, { recursive: true });
});

async function preview(address) {
  const origin = `http://127.0.0.1:${server.address().port}`;
  const res = await fetch(origin + address, { headers: { Accept: "*/*" } });
  const html = await res.text();
  const tag = (name) =>
    html.match(
      new RegExp(`<meta property="og:${name}" content="([^"]*)"`),
    )?.[1];
  return {
    status: res.status,
    html,
    title: tag("title"),
    description: tag("description"),
    url: tag("url")?.replace(origin, ""),
    image: tag("image")?.replace(origin, ""),
  };
}

test("a competition's link shows its name, winner and date", async () => {
  const c = addCompetition(null, 'Uistelu "SM" <2020>', "2020-06-01", [
    ["Anna & Co", 100],
    ["Bertta", 90],
  ]);
  const shown = await preview(`/public-results/${c._id}`);
  assert.equal(shown.title, "Uistelu &quot;SM&quot; &lt;2020&gt;");
  assert.equal(
    shown.description,
    "Voittaja: Anna &amp; Co · 1.6.2020 · Kuopio · 2 venettä",
  );
  assert.equal(shown.url, `/public-results/${c._id}`);
  assert.equal(shown.image, "/icon-512.png");
  assert.match(shown.html, /<title>Fisustaja<\/title>/);
});

test("a cup's link shows its winner, or who leads it", async () => {
  const cup = addCup("Testicup", 2020);
  addCompetition(cup, "A", "2020-06-01", [["Anna", 100, 50]]);
  const address = `/public-cups/${cup._id}`;
  const shown = await preview(address);
  assert.equal(shown.title, "Testicup 2020");
  assert.equal(shown.description, "Voittaja: Anna · 1 kilpailu · 1 vene");
  addCompetition(cup, "B", "2020-07-01", [], { status: "draft" });
  assert.match((await preview(address)).description, /^Kärjessä: Anna/);
});

test("a private link tells nothing but opens the app", async () => {
  const c = addCompetition(null, "Salainen", "2020-06-01", [["Anna", 1]], {
    isPublic: false,
  });
  const cup = addCup("Salainen", 2020, { isPublic: false });
  for (const address of [
    `/public-results/${c._id}`,
    `/public-cups/${cup._id}`,
    "/public-results/nonsense",
    `/c/${c._id}/results`,
  ]) {
    const shown = await preview(address);
    assert.equal(shown.status, 200, address);
    assert.ok(!shown.html.includes("Salainen"), address);
    assert.ok(!shown.html.includes("Anna"), address);
  }
});

test("the public pages have a preview of their own", async () => {
  assert.equal((await preview("/")).title, "Fisustaja");
  assert.equal((await preview("/public-records")).title, "Ennätykset");
});

test("a failing database doesn't stop the page", async (t) => {
  const c = addCompetition(null, "Kisa", "2020-06-01", []);
  t.mock.method(console, "error", () => {});
  t.mock.method(models.Competition, "findOne", () => ({
    lean: () => Promise.reject(new Error("no database")),
  }));
  const shown = await preview(`/public-results/${c._id}`);
  assert.equal(shown.status, 200);
  assert.equal(shown.title, "Julkiset kilpailut");
});
