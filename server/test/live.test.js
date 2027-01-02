// Server-Sent Events for the big screen, over a real HTTP connection.
const { test, before, beforeEach, after, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const cookieParser = require("cookie-parser");
const {
  models,
  resetDb,
  loadRouter,
  call,
  addUser,
  login,
} = require("./helpers");
const {
  MAX_LISTENERS,
  MAX_VISITORS,
  MAX_PER_ADDRESS,
  listen,
  listenerCount,
} = require("../utils/liveUpdates");

const competitions = loadRouter("competitions");
const results = loadRouter("results");
const fishes = loadRouter("fishes");

let server, base;
let matti, liisa;
let own, open, boat;
let streams = [];

before(async () => {
  const app = express();
  app.use(cookieParser());
  app.use("/api/competitions", competitions);
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  base = `http://127.0.0.1:${server.address().port}/api/competitions`;
});
after(() => {
  server.closeAllConnections();
  server.close();
});

beforeEach(async () => {
  resetDb();
  const m = await addUser({ name: "matti" });
  await addUser({ name: "liisa" });
  matti = await login("matti");
  liisa = await login("liisa");
  const make = (name, isPublic) =>
    models.Competition.add({
      user_id: String(m._id),
      name,
      isPublic,
      status: "weighing",
      fishes: [{ id: 1, name: "Hauki", multiplier: 1 }],
    });
  own = make("private", false);
  open = make("public", true);
  boat = models.Result.add({
    competition_id: String(open._id),
    boat_number: 1,
    captain_name: "Matti",
    returned: false,
    fishes: [],
  });
});
afterEach(async () => {
  streams.forEach((s) => s.close());
  streams = [];
  await until(() => listenerCount() === 0);
});

async function until(condition) {
  const end = Date.now() + 2000;
  while (!condition()) {
    if (Date.now() > end) assert.fail("waited too long");
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

/** Open the event stream of a competition as a user, or without a login. */
async function connect(id, cookies = {}) {
  const abort = new AbortController();
  const response = await fetch(`${base}/${id}/events`, {
    signal: abort.signal,
    headers: {
      cookie: Object.entries(cookies)
        .map(([name, value]) => `${name}=${value}`)
        .join("; "),
    },
  });
  const stream = {
    status: response.status,
    type: response.headers.get("content-type"),
    text: "",
    ended: false,
    changes: () => stream.text.split("event: change").length - 1,
    versions: () =>
      [...stream.text.matchAll(/"version":"([^"]+)"/g)].map((m) => m[1]),
    close: () => abort.abort(),
  };
  streams.push(stream);
  (async () => {
    const decoder = new TextDecoder();
    for await (const chunk of response.body) {
      stream.text += decoder.decode(chunk);
    }
  })()
    .catch(() => {}) // closed by the test
    .finally(() => (stream.ended = true));
  return stream;
}

const weigh = (cookies = matti) =>
  call(results, "PUT", "/:id/weigh", {
    params: { id: boat._id },
    cookies,
    body: { fishes: [{ id: 1, weights: 1200 }] },
  });

test("a weighing reaches the competition's listeners, without its data", async () => {
  const screen = await connect(open._id);
  const other = await connect(own._id, matti);
  assert.equal(screen.status, 200);
  assert.match(screen.type, /^text\/event-stream/);

  assert.equal((await weigh()).statusCode, 200);
  await until(() => screen.changes() === 1);
  assert.doesNotMatch(screen.text, /Matti|1200/);
  assert.equal(other.changes(), 0);
});

test("the version tells whether a page has the newest results", async () => {
  const load = async () =>
    (
      await call(competitions, "GET", "/", {
        query: { _id: String(open._id) },
        cookies: matti,
      })
    ).body.live_version;
  const loaded = await load();
  const screen = await connect(open._id);
  await until(() => screen.versions().length === 1);
  // nothing happened before the connection was up
  assert.equal(screen.versions()[0], loaded);

  assert.equal((await weigh()).statusCode, 200);
  await until(() => screen.changes() === 1);
  assert.notEqual(screen.versions()[1], loaded);
  assert.equal(screen.versions()[1], await load());

  // the screen was away: on connecting again it hears about the change
  const late = await connect(open._id);
  await until(() => late.versions().length === 1);
  assert.equal(late.changes(), 0);
  assert.notEqual(late.versions()[0], loaded);
});

test("fish, finishing and settings count as changes too", async () => {
  const screen = await connect(open._id);
  const params = { id: open._id };
  const fish = await call(fishes, "PUT", "/biggest", {
    cookies: matti,
    body: {
      competition_id: String(open._id),
      boat_number: 1,
      fish_id: 1,
      weight: 900,
    },
  });
  assert.equal(fish.statusCode, 200);
  await until(() => screen.changes() === 1);
  await call(competitions, "PUT", "/:id/update", {
    params,
    cookies: matti,
    body: { $set: { name: "New name" } },
  });
  await until(() => screen.changes() === 2);
  await call(competitions, "PUT", "/:id/finish", {
    params,
    cookies: matti,
    body: { final: true },
  });
  await until(() => screen.changes() === 3);
});

test("a refused change tells nobody", async () => {
  const screen = await connect(open._id);
  assert.equal((await weigh(liisa)).statusCode, 403);
  assert.equal((await weigh()).statusCode, 200);
  await until(() => screen.changes() > 0);
  assert.equal(screen.changes(), 1);
});

test("only the organizer can listen to a private competition", async () => {
  assert.equal((await connect(own._id)).status, 404);
  assert.equal((await connect(own._id, liisa)).status, 404);
  assert.equal((await connect("0".repeat(24))).status, 404);
  assert.equal((await connect("nonsense")).status, 400);
  assert.equal(listenerCount(), 0);
  assert.equal((await connect(own._id, matti)).status, 200);
});

test("making a competition private ends the public connections", async () => {
  const visitor = await connect(open._id);
  const organizer = await connect(open._id, matti);
  await call(competitions, "PUT", "/:id/update", {
    params: { id: open._id },
    cookies: matti,
    body: { $set: { isPublic: false } },
  });
  await until(() => visitor.ended);
  await until(() => organizer.changes() === 1);
  assert.equal(organizer.ended, false);
  assert.equal(listenerCount(), 1);
});

/** Takes the place of `count` listeners; close() frees them. */
function fill(count, options) {
  const closers = [];
  const fake = () => ({
    on: (event, close) => closers.push(close),
    writeHead() {},
    write() {},
    end() {},
  });
  for (let i = 0; i < count; i++) {
    assert.equal(listen("x", fake(), options(i)), true);
  }
  return { close: () => closers.forEach((close) => close()) };
}

test("one address can't take the other visitors' room", async () => {
  const address = "127.0.0.1"; // the test's own
  const taken = fill(MAX_PER_ADDRESS, () => ({ publicOnly: true, address }));
  assert.equal((await connect(open._id)).status, 503);
  const other = fill(1, () => ({ publicOnly: true, address: "10.0.0.1" }));
  // the competition's own people aren't counted
  assert.equal((await connect(own._id, matti)).status, 200);
  taken.close();
  other.close();
  assert.equal((await connect(open._id)).status, 200);
});

test("visitors leave room for the competitions' people", async () => {
  const taken = fill(MAX_VISITORS, (i) => ({
    publicOnly: true,
    address: `10.0.0.${i}`,
  }));
  assert.equal((await connect(open._id)).status, 503);
  assert.equal((await connect(own._id, matti)).status, 200);
  taken.close();
});

test("closed screens are forgotten, and there is a limit", async () => {
  const screen = await connect(open._id);
  assert.equal(listenerCount(), 1);
  screen.close();
  await until(() => listenerCount() === 0);

  const taken = fill(MAX_LISTENERS, () => ({ publicOnly: false }));
  assert.equal((await connect(open._id)).status, 503);
  assert.equal((await connect(own._id, matti)).status, 503);
  taken.close();
  assert.equal(listenerCount(), 0);
  assert.equal((await connect(open._id)).status, 200);
});
