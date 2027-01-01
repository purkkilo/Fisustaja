// Links the Savo-Karjala Cup's competitions and cups to the results published
// on savokarjalacup.com (files.json), and corrects biggest fishes that don't
// match them. Running it again changes nothing: a link or a remark that is
// already there stays.
//
//   npm run add-sources:dev   the development database (server/dev.env)
//   npm run add-sources       the real one (server/.env), asks first
const mongoose = require("mongoose");
const { models } = require("../../utils/indexes");
const { databaseFrom, isLocal } = require("../../utils/database");
const { kindOf } = require("../importHistory/clean");
const { ask, saysYes } = require("../twoDatabases");
const files = require("./files.json");

const UPLOADS = "https://www.savokarjalacup.com/wp-content/uploads/";

// what the published file lacks
const NOTES = {
  "2014 Puruveden syysuistelu I":
    "Lähteessä on vain 31 saalista saanutta venettä, muut 35 on lisätty cup-taulukosta. Erillisiä lauantain tuloksia ei löytynyt.",
  // the site's own link to the results is broken
  "2022 Suur-Saimaan lohimestaruus":
    "Lähteessä on vain suurimmat kalat. Varsinainen tulostiedosto puuttuu savokarjalacup.com-sivulta.",
};

// Boats that only the cup table has, with the points for taking part: they
// came back without a catch. [boats in the published file, boats added], from
// comparing the two name by name.
const ADDED_BOATS = {
  "2012 Pajari-uistelu": [23, 27],
  "2012 Akankivi-uistelu": [28, 17],
  "2012 Suur-Saimaan lohimestaruus": [36, 37],
  "2012 Puruveden syysuistelu I": [19, 45],
  "2013 Kerimäki-uistelu": [49, 1],
  "2013 Akankivi-uistelu": [40, 16],
  "2013 Puruveden syysuistelu I": [23, 49],
  "2013 Pajari-uistelu": [52, 1],
  "2015 Puruveden syysuistelu I": [23, 32],
  "2016 Puruveden syysuistelu I": [30, 36],
  "2017 Kerimäki-uistelu": [33, 1],
  "2017 Linnanveto": [28, 2],
  "2017 Puruveden syysuistelu I": [32, 17],
  "2018 Puruveden syysuistelu I": [31, 26],
  "2018 Puruveden syysuistelu II": [23, 21],
  "2019 Puruveden syysuistelu II": [15, 15],
};

/** The remark of a competition that has `boats` boats, if it needs one. */
function noteFor(key, boats) {
  if (NOTES[key]) return NOTES[key];
  const [listed, added] = ADDED_BOATS[key] ?? [];
  // boats added or removed since: the numbers would be wrong
  if (!added || listed + added !== boats) return undefined;
  const more = added === 1 ? "yksi vene" : `${added} venettä`;
  return `Lähteessä on ${listed} venettä. Lisäksi ${more} on lisätty cup-taulukon osallistumispisteiden perusteella ilman saalista.`;
}

// biggest fishes of the published results that were never typed in
const MISSING_FISHES = {
  "2020 Suur-Saimaan lohimestaruus": [
    { boat_number: 6, name: "Lohikalat", weight: 2340 },
  ],
  "2023 Linnanveto": [
    { boat_number: 2, name: "Kuha", weight: 2280 },
    { boat_number: 2, name: "Hauki", weight: 6210 },
  ],
};
// biggest fishes typed in for trying the app out, and the published ones
const TOO_SMALL = 100; // grams
const FISHES = {
  "2019 Kerimäki-uistelu": [{ boat_number: 1, name: "Hauki", weight: 11770 }],
};

const yearOf = (date) =>
  Number(
    new Date(date).toLocaleDateString("en-CA", {
      timeZone: "Europe/Helsinki",
      year: "numeric",
    }),
  );

/** What a competition or cup without a source (or remark) gets. */
function missingSource(doc, file, note) {
  const set = {};
  if (file && !doc.source_url) set.source_url = UPLOADS + file;
  if (note && !doc.source_note) set.source_note = note;
  return set;
}

/**
 * The biggest fishes to delete and to add. They are replaced only when all of
 * them are the tiny made-up ones: corrected by hand, they are left alone.
 */
function fishChanges(competition, key, fishes, boats) {
  const madeUp =
    fishes.length && fishes.every((f) => Number(f.weight) < TOO_SMALL);
  const remove = FISHES[key] && madeUp ? fishes : [];
  const right = [
    ...(remove.length ? FISHES[key] : []),
    ...(MISSING_FISHES[key] ?? []).filter(
      (m) =>
        !fishes.some(
          (f) => f.boat_number === m.boat_number && f.name === m.name,
        ),
    ),
  ];
  if (!right.length) return null;
  const add = right.map(({ boat_number, name, weight }) => {
    const boat = boats.find((b) => b.boat_number === boat_number);
    const species = competition.fishes.find((f) => f.name === name);
    if (!boat || !species) throw new Error(`${key}: no ${name} or boat`);
    return {
      fish_id: species.id,
      boat_number,
      captain_name: boat.captain_name,
      name,
      weight,
      competition_id: String(competition._id),
      cup_id: competition.cup_id,
    };
  });
  return { remove, add };
}

/**
 * Everything that would change.
 * @returns {Promise<{ sources: object[], fishes: object[], without: string[] }>}
 *   `without`: the cup's competitions that have no published file
 */
async function plan() {
  const found = { sources: [], fishes: [], without: [] };
  const competitions = (await models.competitions.find({}).lean()).filter(
    (c) => !c.isTest && kindOf(c.name),
  );
  const cupYears = new Map();
  for (const c of competitions) {
    const year = yearOf(c.start_date);
    const key = `${year} ${kindOf(c.name)}`;
    if (c.cup_id) cupYears.set(c.cup_id, year);
    const own = { competition_id: String(c._id) };
    const file = files[kindOf(c.name)]?.[year];
    if (!file && !c.source_url) found.without.push(key);
    const boats = ADDED_BOATS[key]
      ? (await models.results.find(own, "boat_number").lean()).length
      : 0;
    const set = missingSource(c, file, noteFor(key, boats));
    if (Object.keys(set).length)
      found.sources.push({ collection: "competitions", id: c._id, key, set });

    if (!FISHES[key] && !MISSING_FISHES[key]) continue;
    const change = fishChanges(
      c,
      key,
      await models.fishes.find(own).lean(),
      await models.results.find(own).lean(),
    );
    if (change) found.fishes.push({ key, ...change });
  }
  for (const cup of await models.cups.find({}).lean()) {
    const year = cupYears.get(String(cup._id));
    if (!year || cup.isTest) continue;
    const set = missingSource(cup, files.cup[year]);
    const key = `${year} ${cup.name}`;
    if (Object.keys(set).length)
      found.sources.push({ collection: "cups", id: cup._id, key, set });
  }
  return found;
}

const grams = (fishes) =>
  fishes.map((f) => `boat ${f.boat_number} ${f.name} ${f.weight} g`).join(", ");

/**
 * @param {{ confirm: () => Promise<boolean>, log?: Function }} options
 * @returns {Promise<boolean>} was anything changed
 */
async function addSources({ confirm, log = console.log }) {
  const { sources, fishes, without } = await plan();
  for (const { key, set } of sources)
    log(`${key}: ${Object.values(set).join(" | ")}`);
  for (const { key, remove, add } of fishes)
    log(`${key}: ${remove.length ? grams(remove) : "-"} -> ${grams(add)}`);
  for (const key of without) log(`No published file: ${key}`);
  if (!sources.length && !fishes.length) {
    log("There is nothing to add.");
    return false;
  }
  log(
    `\nSources to ${sources.length}, biggest fishes of ${fishes.length} competitions`,
  );
  if (!(await confirm())) {
    log("Nothing was changed.");
    return false;
  }
  for (const { collection, id, set } of sources)
    await models[collection].updateOne({ _id: id }, { $set: set });
  for (const { remove, add } of fishes) {
    await models.fishes.insertMany(add);
    await models.fishes.deleteMany({ _id: { $in: remove.map((f) => f._id) } });
  }
  log("Done.");
  return true;
}

async function main() {
  const { uri, dbName, label } = databaseFrom(process.env);
  await mongoose.connect(uri, { dbName, autoIndex: false, autoCreate: false });
  try {
    console.log(`Adding sources to ${label}`);
    await addSources({
      confirm: async () =>
        isLocal(uri) || saysYes(await ask(`Change ${label}? (yes/no) `)),
    });
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`Adding sources failed: ${err.message}`);
    process.exit(1);
  });
}

module.exports = { addSources };
