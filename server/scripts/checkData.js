// Finds what older versions left wrong in the database: fields stored twice
// that no longer match, and duplicates that keep a unique index from being
// built. Only reports, unless run with --fix. That is a command of its own
// because PowerShell drops the "--" of "npm run check-data -- --fix".
//
//   npm run check-data        the real data (server/.env)
//   npm run fix-data
//   npm run check-data:dev    the development database (server/dev.env)
//   npm run fix-data:dev
const mongoose = require("mongoose");
const { models } = require("../utils/indexes");
const { cupIdOf } = require("../utils/copies");
const { databaseFrom } = require("../utils/database");

const { competitions, cups, fishes, results, users } = models;

/** Groups of two or more items with the same key. */
function duplicates(items, keyOf) {
  const groups = new Map();
  for (const item of items) {
    const key = keyOf(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.values()].filter((group) => group.length > 1);
}

/**
 * @param {{ fix?: boolean, log?: (line: string) => void }} options
 * @returns {Promise<{ fixable: number, manual: number }>} problems fixing
 *   takes care of, and ones the user has to
 */
async function checkData({ fix = false, log = console.log } = {}) {
  const found = { fixable: 0, manual: 0 };
  const problem = async (text, repair) => {
    if (repair) {
      found.fixable++;
      if (fix) await repair();
      log(`${fix ? "Fixed" : "Can be fixed"}: ${text}`);
    } else {
      found.manual++;
      log(`Fix by hand: ${text}`);
    }
  };

  const cupNames = new Map(
    (await cups.find({}, "name").lean()).map((c) => [String(c._id), c.name]),
  );
  const allResults = await results
    .find({}, "competition_id cup_id boat_number captain_name")
    .lean();
  const allFishes = await fishes.find({}).lean();

  for (const c of await competitions.find({}).lean()) {
    const id = String(c._id);
    const cupId = cupIdOf(c);
    const name = cupNames.get(cupId);
    if (name !== undefined && name !== c.cup_name) {
      await problem(`${c.name}: the cup is now called ${name}`, () =>
        competitions.updateOne({ _id: c._id }, { $set: { cup_name: name } }),
      );
    }

    const boats = allResults.filter((r) => r.competition_id === id);
    const wrongCup = boats.filter((r) => (r.cup_id ?? null) !== cupId);
    // without a cup only a leftover real cup matters, not "-" or ""
    if (cupId ? wrongCup.length : wrongCup.some((r) => cupNames.has(r.cup_id)))
      await problem(
        `${c.name}: ${wrongCup.length} boats aren't in the competition's cup`,
        () =>
          results.updateMany(
            { competition_id: id },
            cupId ? { $set: { cup_id: cupId } } : { $unset: { cup_id: "" } },
          ),
      );

    const own = allFishes.filter((f) => f.competition_id === id);
    // the biggest one counts
    for (const group of duplicates(
      own,
      (f) => `${f.boat_number} ${f.fish_id}`,
    )) {
      const [biggest, ...rest] = group.sort((a, b) => b.weight - a.weight);
      await problem(
        `${c.name}: boat ${biggest.boat_number} has ${biggest.name} ${group.length} times (${group.map((f) => `${f.weight} g`).join(", ")}), the biggest stays`,
        () => fishes.deleteMany({ _id: { $in: rest.map((f) => f._id) } }),
      );
    }
    for (const f of own) {
      const boat = boats.find((r) => r.boat_number === f.boat_number);
      const set = {};
      if (boat && boat.captain_name !== f.captain_name)
        set.captain_name = boat.captain_name;
      if ((f.cup_id ?? "-") !== (cupId ?? "-")) set.cup_id = cupId ?? "-";
      if (!Object.keys(set).length) continue;
      await problem(
        `${c.name}: ${f.name} ${f.weight} g of boat ${f.boat_number} has an old captain or cup`,
        () => fishes.updateMany({ _id: f._id }, { $set: set }),
      );
    }
    for (const group of duplicates(boats, (r) => r.boat_number)) {
      await problem(
        `${c.name}: boat number ${group[0].boat_number} is used ${group.length} times`,
      );
    }
  }

  const allUsers = await users.find({}, "name email").lean();
  for (const field of ["name", "email"]) {
    for (const group of duplicates(allUsers, (u) => u[field])) {
      await problem(
        `${group.length} users have the same ${field}: ${group[0][field]}`,
      );
    }
  }
  return found;
}

async function main() {
  const fix = process.argv.includes("--fix");
  const { uri, dbName, label } = databaseFrom(process.env);
  // looking changes nothing, not even the indexes
  await mongoose.connect(uri, {
    dbName,
    autoIndex: false,
    autoCreate: false,
  });
  console.log(`Checking the database ${label}`);
  const { fixable, manual } = await checkData({ fix });
  if (!fixable && !manual) console.log("Everything is fine.");
  else if (fixable && !fix)
    console.log(
      `\nTo fix ${fixable}: npm run fix-data${process.env.LOCAL_ONLY === "true" ? ":dev" : ""}`,
    );
  await mongoose.disconnect();
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { checkData };
