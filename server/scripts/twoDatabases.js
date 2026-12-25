// What copy-data and send-data share: the real database (server/.env), the
// development one (server/dev.env), and what is only in the latter.
const fs = require("fs");
const path = require("path");
const readline = require("readline/promises");
const { parseEnv } = require("util");
const mongoose = require("mongoose");
const { databaseFrom, isLocal } = require("../utils/database");

const envFile = (name) =>
  parseEnv(fs.readFileSync(path.join(__dirname, "..", name), "utf8"));

/** Both databases; throws if they are the same or dev isn't on this computer. */
function bothDatabases(realEnv, devEnv) {
  const real = databaseFrom(realEnv);
  const dev = databaseFrom(devEnv);
  if (!isLocal(dev.uri)) {
    throw new Error(
      `The development database has to be on this computer: ${dev.label}`,
    );
  }
  if (isLocal(real.uri) && real.dbName === dev.dbName) {
    throw new Error("server/.env and server/dev.env name the same database");
  }
  return { real, dev };
}

const open = ({ uri, dbName }) =>
  mongoose
    .createConnection(uri, { dbName, serverSelectionTimeoutMS: 10_000 })
    .asPromise();

/** Competitions of `dev` that aren't in `real` or tests, oldest first. */
async function onlyInDev(devDb, realDb) {
  const inReal = await realDb
    .collection("competitions")
    .find({}, { projection: { _id: 1 } })
    .toArray();
  return devDb
    .collection("competitions")
    .find({ _id: { $nin: inReal.map((c) => c._id) }, isTest: { $ne: true } })
    .sort({ start_date: 1 })
    .toArray();
}

/** "24.12.2026 Name, Place" */
function describe({ name, locality, start_date }) {
  const day = new Date(start_date).toLocaleDateString("fi-FI");
  return `${day} ${[name, locality].filter(Boolean).join(", ")}`;
}

/** Asks in the terminal; an empty answer when nobody is there to answer. */
async function ask(question) {
  if (!process.stdin.isTTY) return "";
  const terminal = readline.createInterface(process);
  try {
    return (await terminal.question(question)).trim();
  } finally {
    terminal.close();
  }
}

const saysYes = (answer) => /^y(es)?$/i.test(answer);

module.exports = {
  envFile,
  bothDatabases,
  open,
  onlyInDev,
  describe,
  ask,
  saysYes,
};
