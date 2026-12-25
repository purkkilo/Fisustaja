// Development must never reach the real database.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { parseEnv } = require("util");
const { databaseFrom, isLocal } = require("../utils/database");
const { copyPlan } = require("../scripts/copyData");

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

test("data is only copied to this computer", () => {
  const { from, to } = copyPlan(real, dev);
  assert.equal(from.uri, ATLAS);
  assert.equal(to.dbName, "fisustaja-dev");
  // the wrong way round, and onto itself
  assert.throws(() => copyPlan(dev, real), /Only a database on this computer/);
  assert.throws(() => copyPlan(dev, dev), /same database/);
});
