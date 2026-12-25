// Brings the old Savo-Karjala Cup results to the database, from the files in
// the git-ignored import/ folder (they have people's names, and this
// repository is public). Competitions the app already has are left out.
//
//   npm run import-history:dev   the development database (server/dev.env)
//   npm run undo-import:dev      takes everything back
//   npm run import-history       the same for the real one (server/.env)
//   npm run undo-import
//
// Running it again first undoes the earlier import, so corrections made in
// import/corrections.json take effect. What was guessed and what doesn't
// add up is written to import/review.md.
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { models } = require("../../utils/indexes");
const { databaseFrom, isLocal } = require("../../utils/database");
const { recomputeCompetition } = require("../../utils/recompute");
const { buildImport, kindOf } = require("./clean");
const { correctApp } = require("./appCorrections");
const { cupDifferences, reviewText } = require("./review");

const FOLDER = path.join(__dirname, "..", "..", "..", "import");
const RECORD = "history"; // the only document of the `imports` collection
const COLLECTIONS = ["cups", "competitions", "results", "fishes"];

const readFiles = (folder) =>
  Object.fromEntries(
    ["competitions", "results", "fishes", "cupTables", "corrections"].map(
      (name) => [
        name,
        JSON.parse(fs.readFileSync(path.join(folder, `${name}.json`), "utf8")),
      ],
    ),
  );

const records = () => mongoose.connection.collection("imports");
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The app's own Savo-Karjala Cup competitions and their cups. */
async function readApp() {
  const competitions = (await models.competitions.find({}).lean()).filter(
    (c) => !c.isTest && kindOf(c.name),
  );
  const yearOfCup = new Map(
    competitions.map((c) => [c.cup_id, new Date(c.start_date).getFullYear()]),
  );
  const cups = (await models.cups.find({}).lean())
    .filter((c) => yearOfCup.has(String(c._id)))
    .map((c) => ({ ...c, imported_year: yearOfCup.get(String(c._id)) }));
  const results = await models.results
    .find({ competition_id: { $in: competitions.map((c) => String(c._id)) } })
    .lean();
  const fishes = await models.fishes
    .find({ competition_id: { $in: competitions.map((c) => String(c._id)) } })
    .lean();
  return {
    competitions,
    cups,
    results,
    fishes,
    names: results
      .flatMap((r) => [r.captain_name, r.temp_captain_name])
      .filter((n) => n && n !== "-"),
  };
}

/** Changes of one document: { collection, id, before, after }. */
async function change({ collection, id, after }) {
  const set = {};
  const unset = {};
  for (const [field, value] of Object.entries(after)) {
    if (value === null) unset[field] = "";
    else set[field] = value;
  }
  await models[collection].updateOne(
    { _id: id },
    {
      ...(Object.keys(set).length ? { $set: set } : {}),
      ...(Object.keys(unset).length ? { $unset: unset } : {}),
    },
  );
}

/**
 * Takes the import back: its documents are deleted, and what it changed in
 * the app's own ones is as it was, unless it was changed again since.
 * @returns {Promise<boolean>} was there anything to undo
 */
async function undoImport(log = console.log) {
  const record = await records().findOne({ _id: RECORD });
  if (!record) return false;
  for (const name of COLLECTIONS) {
    const ids = record.added[name];
    const { deletedCount } = await models[name].deleteMany({
      _id: { $in: ids },
    });
    log(`Removed ${name}: ${deletedCount}`);
  }
  const competitions = new Set();
  for (const { collection, id, before, after } of record.changed) {
    const doc = await models[collection].findById(id).lean();
    if (!doc) continue;
    const back = {};
    for (const field of Object.keys(after)) {
      if (same(doc[field], after[field])) back[field] = before[field] ?? null;
      else if (!same(doc[field], before[field]))
        log(
          `${doc.name ?? doc.captain_name}: ${field} was changed after the import, it stays`,
        );
    }
    if (Object.keys(back).length) await change({ collection, id, after: back });
    if (collection === "competitions") competitions.add(id);
  }
  for (const id of competitions) await recomputeCompetition(id);
  await records().deleteOne({ _id: RECORD });
  return true;
}

/**
 * @param {object} files from readFiles()
 * @param {{ local: boolean, log?: Function }} options local: the database is
 *   on this computer. Elsewhere nothing may be left with a made-up date.
 */
async function importHistory(files, { local, log = console.log }) {
  // checked before anything changes: the earlier import stays if this stops
  const missing = Object.values(files.corrections.dates ?? {}).filter(
    (day) => !day,
  );
  if (!local && missing.length)
    throw new Error(`${missing.length} competitions have no date`);

  if (await undoImport(() => {})) log("The earlier import was undone.");
  const app = await readApp();
  if (!app.competitions.length)
    throw new Error("The app has none of the cup's competitions");
  const userId = app.competitions[0].user_id;
  const plan = buildImport(files, app, userId);
  const changed = correctApp(
    app,
    plan.signees,
    files.corrections.names,
    plan.tables,
  );

  // written first: if the import stops half way, undo still knows it all
  await records().insertOne({
    _id: RECORD,
    createdAt: new Date(),
    added: Object.fromEntries(
      COLLECTIONS.map((name) => [
        name,
        plan[name].map((doc) => new mongoose.Types.ObjectId(doc._id)),
      ]),
    ),
    changed: changed.map(({ collection, id, before, after }) => ({
      collection,
      id,
      before,
      after,
    })),
  });
  for (const name of COLLECTIONS) {
    await models[name].insertMany(plan[name]);
    log(`Added ${name}: ${plan[name].length}`);
  }
  for (const item of changed) await change(item);
  for (const { id } of changed.filter((c) => c.collection === "competitions"))
    await recomputeCompetition(id);
  log(`Corrected in the app: ${changed.length}`);

  const after = await readAll();
  const cups = cupDifferences(plan.tables, after);
  return { plan, changed, cups };
}

/** Everything of the cups after the import. */
async function readAll() {
  const app = await readApp();
  return {
    cups: app.cups,
    competitions: app.competitions,
    results: app.results,
  };
}

async function main() {
  const { uri, dbName, label } = databaseFrom(process.env);
  await mongoose.connect(uri, { dbName });
  try {
    if (process.argv.includes("--undo")) {
      console.log(`Undoing the import in ${label}`);
      if (!(await undoImport())) console.log("There is nothing to undo.");
      return;
    }
    console.log(`Importing to ${label}`);
    const done = await importHistory(readFiles(FOLDER), {
      local: isLocal(uri),
    });
    const all = done.cups.reduce((sum, c) => sum + c.rows, 0);
    const ok = done.cups.reduce((sum, c) => sum + c.rows - c.wrong.length, 0);
    console.log(`Cup totals the same as printed: ${ok} / ${all}`);
    fs.writeFileSync(path.join(FOLDER, "review.md"), reviewText(done));
    console.log("What to check is in import/review.md");
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`Import failed: ${err.message}`);
    process.exit(1);
  });
}

module.exports = { importHistory, undoImport };
