// Sends competitions from the development database (server/dev.env) to the
// real one (server/.env), for race days run on this computer without the
// internet. Asks which ones, and again before writing. It only adds: a
// competition that is already there is never changed, and tests stay here.
//
//   npm run send-data
const { cupIdOf } = require("../utils/copies");
const { mergeBoats, sameNumber } = require("../utils/cupBoats");
const {
  envFile,
  bothDatabases,
  open,
  onlyInDev,
  describe,
  ask,
  saysYes,
} = require("./twoDatabases");

/**
 * The competitions chosen by their numbers in the list: "1, 3" or "all".
 * @returns {number[] | null} indexes, or null when it isn't such an answer
 */
function chosen(answer, count) {
  if (/^all$/i.test(answer)) return [...Array(count).keys()];
  const numbers = answer.split(/[\s,]+/).filter(Boolean);
  const indexes = [...new Set(numbers.map((n) => Number(n) - 1))];
  const valid = indexes.every(
    (i) => Number.isInteger(i) && i >= 0 && i < count,
  );
  return valid && indexes.length ? indexes.sort((a, b) => a - b) : null;
}

const byText = (id) => ({ $expr: { $eq: [{ $toString: "$_id" }, id] } });

/** The people it is shared with, only those with an account there too. */
async function withKnownMembers(real, doc) {
  const members = [];
  for (const member of doc.members ?? []) {
    const user = byText(String(member.user_id));
    if (await real.collection("users").findOne(user)) members.push(member);
  }
  return { ...doc, members };
}

/**
 * Everything one competition takes with it, and why it can't be sent.
 * @param {object | null} cup its cup in the real database, or the one that
 *   an earlier competition of the same run brings there
 */
async function parcel(dev, real, competition, cup) {
  const competition_id = String(competition._id);
  const [results, fishes, owner] = await Promise.all([
    dev.collection("results").find({ competition_id }).toArray(),
    dev.collection("fishes").find({ competition_id }).toArray(),
    real.collection("users").findOne(byText(String(competition.user_id))),
  ]);
  const cupId = cupIdOf(competition);
  const item = {
    competition: await withKnownMembers(real, competition),
    results,
    fishes,
    newCup: null,
    notes: [],
  };
  if (!owner) item.problem = "its organizer has no account there";
  if (!cupId) return item;

  item.cup = cup;
  if (!cup) {
    const found = await dev.collection("cups").findOne(byText(cupId));
    if (!found) {
      item.problem ??= "its cup is missing here";
      return item;
    }
    item.newCup = item.cup = await withKnownMembers(real, found);
    const { name, year } = item.cup;
    if (await real.collection("cups").findOne({ name, year })) {
      item.notes.push(`there is another cup called ${name} ${year}`);
    }
    return item;
  }
  if (cup.isTest) item.problem ??= `the cup ${cup.name} is a test there`;
  for (const boat of results) {
    const there = (cup.signees ?? []).find((b) =>
      sameNumber(b.boat_number, boat.boat_number),
    );
    if (there && there.captain_name !== boat.captain_name) {
      item.notes.push(
        `boat ${boat.boat_number} is ${boat.captain_name} here but ${there.captain_name} in the cup`,
      );
    }
  }
  return item;
}

/** The chosen competitions with all that is sent with them. */
async function pack(dev, real, competitions) {
  const cups = new Map();
  const items = [];
  for (const competition of competitions) {
    const cupId = cupIdOf(competition);
    if (cupId && !cups.has(cupId)) {
      cups.set(cupId, await real.collection("cups").findOne(byText(cupId)));
    }
    const item = await parcel(dev, real, competition, cups.get(cupId) ?? null);
    if (item.newCup && !item.problem) cups.set(cupId, item.newCup);
    items.push(item);
  }
  return items;
}

/** New boats to the cup's list, also if somebody changes it meanwhile. */
async function addBoats(cups, cupId, results, competitionId) {
  for (let tries = 0; tries < 5; tries++) {
    const cup = await cups.findOne({ _id: cupId });
    const signees = mergeBoats(cup.signees ?? [], results, competitionId);
    if (!signees) return;
    const unchanged = { _id: cupId, signees: cup.signees ?? null };
    const done = await cups.updateOne(unchanged, { $set: { signees } });
    if (done.matchedCount) return;
  }
  throw new Error("The cup's boats changed all the time, try again");
}

/**
 * The competition goes last: until it is there, a run that broke off can be
 * run again, and replaces the boats and fishes that it had time to send.
 */
async function send(real, { competition, results, fishes, newCup, cup }) {
  for (const [name, docs] of Object.entries({ results, fishes })) {
    if (!docs.length) continue;
    await real.collection(name).bulkWrite(
      docs.map((doc) => ({
        replaceOne: {
          filter: { _id: doc._id, competition_id: doc.competition_id },
          replacement: doc,
          upsert: true,
        },
      })),
    );
  }
  const cups = real.collection("cups");
  if (newCup) {
    await cups.updateOne(
      { _id: newCup._id },
      { $setOnInsert: newCup },
      { upsert: true },
    );
  }
  if (cup) await addBoats(cups, cup._id, results, competition._id);
  await real
    .collection("competitions")
    .insertOne(cup ? { ...competition, cup_name: cup.name } : competition);
}

/**
 * @param {{ from: object, to: object }} databases from databaseFrom()
 * @param {{ ask: (question: string) => Promise<string>, log?: Function }} io
 * @returns {Promise<number>} how many competitions were sent
 */
async function sendData({ from, to }, { ask, log = console.log }) {
  const source = await open(from);
  try {
    const target = await open(to);
    try {
      const found = await onlyInDev(source.db, target.db);
      if (!found.length) {
        log(
          `${to.label} has all competitions of ${from.label}, or they are tests.`,
        );
        return 0;
      }
      log(`In ${from.label} but not in ${to.label}:`);
      found.forEach((c, i) => log(`  ${i + 1}. ${describe(c)}`));
      const which = chosen(
        await ask('Which ones are sent? For example "1, 3" or "all": '),
        found.length,
      );
      if (!which) {
        log("Nothing was sent.");
        return 0;
      }

      const items = await pack(
        source.db,
        target.db,
        which.map((i) => found[i]),
      );
      const ready = items.filter((item) => !item.problem);
      for (const item of items) {
        const { competition, results, fishes, newCup, cup, notes } = item;
        if (item.problem) {
          log(`  Can't be sent: ${describe(competition)}: ${item.problem}`);
          continue;
        }
        const details = [
          `${results.length} boats`,
          `${fishes.length} biggest fishes`,
          cup && `${newCup ? "new cup" : "cup"} ${cup.name} ${cup.year}`,
          competition.status !== "final" && "not finished",
          competition.isPublic ? "public" : "not public",
        ].filter(Boolean);
        log(`  ${describe(competition)}: ${details.join(", ")}`);
        for (const note of notes) log(`    Note: ${note}`);
      }
      if (
        !ready.length ||
        !saysYes(await ask(`Send ${ready.length} to ${to.label}? (yes/no) `))
      ) {
        log("Nothing was sent.");
        return 0;
      }
      for (const item of ready) {
        await send(target.db, item);
        log(`Sent: ${describe(item.competition)}`);
      }
      return ready.length;
    } finally {
      await target.close();
    }
  } finally {
    await source.close();
  }
}

if (require.main === module) {
  Promise.resolve()
    .then(() => bothDatabases(envFile(".env"), envFile("dev.env")))
    .then(({ real, dev }) => sendData({ from: dev, to: real }, { ask }))
    .catch((err) => {
      console.error(`Sending failed: ${err.message}`);
      process.exit(1);
    });
}

module.exports = { chosen, sendData };
