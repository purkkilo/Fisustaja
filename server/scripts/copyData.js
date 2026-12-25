// Replaces the development database (server/dev.env) with a copy of the real
// one (server/.env). The real one is only read, and everything is read before
// the old copy is removed. Logins work in the copy with the same passwords.
//
//   npm run copy-data
const fs = require("fs");
const path = require("path");
const { parseEnv } = require("util");
const mongoose = require("mongoose");
const { databaseFrom, isLocal } = require("../utils/database");

const envFile = (name) =>
  parseEnv(fs.readFileSync(path.join(__dirname, "..", name), "utf8"));

/** Where to copy from and to; throws if `to` could be the real data. */
function copyPlan(realEnv, devEnv) {
  const from = databaseFrom(realEnv);
  const to = databaseFrom(devEnv);
  if (!isLocal(to.uri)) {
    throw new Error(
      `Only a database on this computer is replaced: ${to.label}`,
    );
  }
  if (isLocal(from.uri) && from.dbName === to.dbName) {
    throw new Error("server/.env and server/dev.env name the same database");
  }
  return { from, to };
}

/** @returns {Promise<{ name: string, docs: object[], indexes: object[] }[]>} */
async function readAll(db) {
  const collections = await db
    .listCollections({ type: "collection" }, { nameOnly: true })
    .toArray();
  return Promise.all(
    collections
      .filter(({ name }) => !name.startsWith("system."))
      .map(async ({ name }) => ({
        name,
        // number types stay exactly as they are stored
        docs: await db
          .collection(name)
          .find({}, { promoteValues: false })
          .toArray(),
        indexes: await db.collection(name).indexes(),
      })),
  );
}

async function writeAll(db, collections) {
  await db.dropDatabase();
  for (const { name, docs, indexes } of collections) {
    const collection = await db.createCollection(name);
    // nobody is logged in to the copy
    if (name === "users") for (const user of docs) user.sessions = [];
    if (docs.length) await collection.insertMany(docs);
    const own = indexes.filter((index) => index.name !== "_id_");
    if (own.length) await collection.createIndexes(own);
  }
}

async function copyData({ from, to }, log = console.log) {
  const open = ({ uri, dbName }) =>
    mongoose
      .createConnection(uri, { dbName, serverSelectionTimeoutMS: 10_000 })
      .asPromise();
  // the local one first: without it there is no point in reading anything
  const target = await open(to);
  try {
    const source = await open(from);
    try {
      log(`Reading ${from.label}`);
      const collections = await readAll(source.db);
      if (!collections.some(({ docs }) => docs.length)) {
        throw new Error("It is empty, so nothing was changed");
      }
      log(`Replacing ${to.label}`);
      await writeAll(target.db, collections);
      for (const { name, docs } of collections)
        log(`  ${name}: ${docs.length}`);
    } finally {
      await source.close();
    }
  } finally {
    await target.close();
  }
}

if (require.main === module) {
  Promise.resolve()
    .then(() => copyData(copyPlan(envFile(".env"), envFile("dev.env"))))
    .then(() => console.log("Done."))
    .catch((err) => {
      console.error(`Copying failed: ${err.message}`);
      process.exit(1);
    });
}

module.exports = { copyPlan, copyData };
