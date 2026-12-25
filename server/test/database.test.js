// Development must never reach the real database.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { parseEnv } = require("util");
const { databaseFrom, isLocal } = require("../utils/database");
const { bothDatabases } = require("../scripts/twoDatabases");
const { chosen } = require("../scripts/sendData");

const dev = parseEnv(
  fs.readFileSync(path.join(__dirname, "..", "dev.env"), "utf8"),
);
const ATLAS = "mongodb+srv://user:hunter2@cluster.example.mongodb.net/?w=1";
const real = { MONGODB_URI: ATLAS, DB: "fisustaja" };

test("only addresses of this computer are local", () => {
  for (const uri of [
    "mongodb://127.0.0.1:27017",
    "mongodb://localhost",
    "mongodb://user:pw@[::1]:27017/db",
  ]) {
    assert.equal(isLocal(uri), true, uri);
  }
  for (const uri of [
    ATLAS,
    "mongodb://192.168.1.5:27017",
    "mongodb://localhost.example.com",
    "mongodb://localhost@example.com",
    "mongodb://localhost:27017,db.example.com:27017",
    "",
    undefined,
  ]) {
    assert.equal(isLocal(uri), false, uri);
  }
});

test("development refuses another computer's database", () => {
  assert.equal(databaseFrom(dev).label, "fisustaja-dev on this computer");
  // a MONGODB_URI set in the terminal goes before the file's
  assert.throws(
    () => databaseFrom({ ...dev, MONGODB_URI: ATLAS }),
    /on this computer/,
  );
});

test("the label tells the host but not the password", () => {
  const { label } = databaseFrom(real);
  assert.equal(label, "fisustaja on cluster.example.mongodb.net");
  assert.throws(() => databaseFrom({ DB: "x" }), /MONGODB_URI/);
});

test("the replaced database is always on this computer", () => {
  const both = bothDatabases(real, dev);
  assert.equal(both.real.uri, ATLAS);
  assert.equal(both.dev.dbName, "fisustaja-dev");
  // the wrong way round, and onto itself
  assert.throws(() => bothDatabases(dev, real), /to be on this computer/);
  assert.throws(() => bothDatabases(dev, dev), /same database/);
});

test("competitions to send are chosen by their numbers", () => {
  assert.deepEqual(chosen("3, 1 1", 3), [0, 2]);
  assert.deepEqual(chosen("ALL", 2), [0, 1]);
  for (const answer of ["", "0", "4", "1,x", "1.5", "yes"]) {
    assert.equal(chosen(answer, 3), null, answer);
  }
});
