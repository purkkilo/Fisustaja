// The real app over HTTP: security headers, and routes under Express 5.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
require("./helpers"); // the stand-ins for the database, before the app
const app = require("../app");
const { securityHeaders } = require("../utils/securityHeaders");

const listen = (what) =>
  new Promise((resolve) => {
    const server = what.listen(0, "127.0.0.1", () => resolve(server));
  });
const urlOf = (server) => `http://127.0.0.1:${server.address().port}`;

let server;
before(async () => (server = await listen(app)));
after(() => server.close());

test("answers carry the security headers", async () => {
  const res = await fetch(`${urlOf(server)}/api/competitions?isPublic=true`);
  assert.equal(res.status, 200);
  const policy = res.headers.get("content-security-policy");
  assert.match(policy, /script-src 'self';/);
  assert.match(policy, /frame-ancestors 'none'/);
  assert.equal(res.headers.get("x-frame-options"), "DENY");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("referrer-policy"), "no-referrer");
  assert.equal(res.headers.get("x-powered-by"), null);
});

test("HTTPS is demanded only in production", async () => {
  const local = await fetch(`${urlOf(server)}/api/users/me`);
  assert.equal(local.headers.get("strict-transport-security"), null);

  const live = express().use(securityHeaders({ production: true }));
  live.get("/", (req, res) => res.send("ok"));
  const production = await listen(live);
  const res = await fetch(urlOf(production));
  production.close();
  assert.match(res.headers.get("strict-transport-security"), /^max-age=\d+$/);
});

test("a request without a body is answered", async () => {
  const url = `${urlOf(server)}/api/users/login`;
  assert.equal((await fetch(url, { method: "POST" })).status, 400);
});
