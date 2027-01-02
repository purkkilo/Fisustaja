// What the host needs from the app: a health page, visitors' own addresses
// and a shutdown that doesn't cut a save in half.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const mongoose = require("mongoose");
require("./helpers"); // the stand-ins for the database, before the app
process.env.TRUST_PROXY = "3";
const app = require("../app");
const { listen, listenerCount } = require("../utils/liveUpdates");
const { shutDown } = require("../utils/shutdown");

const start = (what) =>
  new Promise((resolve) => {
    const server = what.listen(0, "127.0.0.1", () => resolve(server));
  });
const urlOf = (server) => `http://127.0.0.1:${server.address().port}`;

let server;
before(async () => (server = await start(app)));
after(() => server.close());

const health = (headers) => fetch(`${urlOf(server)}/api/health`, { headers });

test("the server is ready only with its database", async (t) => {
  assert.equal((await health()).status, 503);
  // hides the real state until deleted
  Object.defineProperty(mongoose.connection, "readyState", {
    value: mongoose.STATES.connected,
    configurable: true,
  });
  t.after(() => delete mongoose.connection.readyState);
  const res = await health();
  assert.equal(res.status, 200);
  assert.equal((await res.json()).ok, true);
});

test("a visitor can't make up an address", async () => {
  const seen = async (chain) =>
    (await (await health({ "X-Forwarded-For": chain })).json()).ip;
  // the app's own connection is the first proxy, the last two are in the list
  const chain = "203.0.113.7, 198.51.100.1, 10.0.0.1";
  assert.equal(await seen(chain), "203.0.113.7");
  assert.equal(await seen(`1.2.3.4, ${chain}`), "203.0.113.7");
});

test("search engines leave out the name search, not the results", async () => {
  const asks = async (path) =>
    (await fetch(`${urlOf(server)}${path}`)).headers.get("x-robots-tag");
  assert.equal(await asks("/public-names?name=Matti"), "noindex");
  assert.equal(await asks("/api/health"), "noindex");
  assert.equal(await asks("/public-results"), null);
});

test("a shutdown finishes the running save and ends the live pages", async () => {
  let finishSave;
  const live = await start(
    http.createServer((req, res) => {
      if (req.url === "/live") listen("c1", res, { publicOnly: false });
      else finishSave = () => res.end("saved");
    }),
  );
  const page = await fetch(`${urlOf(live)}/live`);
  assert.equal(listenerCount(), 1);
  const arrived = new Promise((resolve) => live.once("request", resolve));
  const save = fetch(`${urlOf(live)}/save`);
  await arrived;

  let closed = false;
  const done = new Promise((resolve) =>
    shutDown(live, () => resolve((closed = true))),
  );
  await page.text(); // ends
  assert.equal(closed, false);
  finishSave();
  assert.equal(await (await save).text(), "saved");
  await done;
  assert.equal(listenerCount(), 0);
});
