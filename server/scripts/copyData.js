// Replaces the development database (server/dev.env) with a copy of the real
// one (server/.env). The real one is only read, and everything is read before
// the old copy is removed. Logins work in the copy with the same passwords.
// Asks first if the copy would lose competitions that aren't tests.
//
//   npm run copy-data
const {
  envFile,
  bothDatabases,
  open,
  onlyInDev,
  describe,
  ask,
  saysYes,
} = require("./twoDatabases");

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

/** May the competitions that are only in the old copy go? */
async function mayReplace(target, source, { ask, log }) {
  const lost = await onlyInDev(target.db, source.db);
  if (!lost.length) return true;
  log("These are only in the development database and would be lost:");
  for (const competition of lost) log(`  ${describe(competition)}`);
  log("npm run send-data sends them to the real one.");
  return saysYes(await ask("Replace it anyway? (yes/no) "));
}

/** @returns {Promise<boolean>} false when the user didn't want it after all */
async function copyData({ from, to }, { ask, log = console.log }) {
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
      if (!(await mayReplace(target, source, { ask, log }))) return false;
      log(`Replacing ${to.label}`);
      await writeAll(target.db, collections);
      for (const { name, docs } of collections)
        log(`  ${name}: ${docs.length}`);
      return true;
    } finally {
      await source.close();
    }
  } finally {
    await target.close();
  }
}

if (require.main === module) {
  Promise.resolve()
    .then(() => bothDatabases(envFile(".env"), envFile("dev.env")))
    .then(({ real, dev }) => copyData({ from: real, to: dev }, { ask }))
    .then((done) => console.log(done ? "Done." : "Nothing was changed."))
    .catch((err) => {
      console.error(`Copying failed: ${err.message}`);
      process.exit(1);
    });
}

module.exports = { copyData };
