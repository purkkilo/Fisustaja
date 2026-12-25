// What was wrong in the competitions the app already had, found by comparing
// them with the printed results.
const { kindOf, bestOf, inText, nameCorrector } = require("./clean");

const PLACEMENT_POINTS = [30, 28, 26, 24, 22, 20, 19, 18, 17, 16, 15, 14, 13]
  .concat([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1])
  .map((points, i) => ({ placement: i + 1, points }));

const at = (day, time) => new Date(`${day}T${time}:00+03:00`);

// by year and competition: the fields to set
const COMPETITIONS = {
  "2019 Kerimäki-uistelu": (c) => ({
    // the +5 for taking part was in these as well
    cup_placement_points: PLACEMENT_POINTS,
    start_date: at("2019-06-08", c.start_time),
    end_date: at("2019-06-08", c.end_time),
  }),
  "2020 Suur-Saimaan lohimestaruus": (c) => ({
    cup_placement_points: PLACEMENT_POINTS.map((p) => ({
      ...p,
      points: p.points * c.cup_points_multiplier,
    })),
  }),
  // over, but never ended: only ended ones count in the cup. A public cup
  // also leaves private ones out.
  "2025 Kerimäki-uistelu": () => ({ status: "final", isPublic: true }),
  // nothing for taking part in 2026
  "2026 Suur-Saimaan lohimestaruus": () => ({ cup_participation_points: 0 }),
  "2026 Kerimäki-uistelu": () => ({ cup_participation_points: 0 }),
};

// complete with the import, but were still private
const PUBLISHED_CUPS = [2019, 2025, 2026];

/**
 * @param {{ competitions: object[], cups: object[] }} app
 * @param {Map<string, object[]>} signees the new competitions' boats by cup
 * @param {object} names misspelled names: { wrong: right }
 * @param {Map<number, object[]>} tables the printed cup tables by year
 * @returns {{ collection, id, name, before, after }[]} only what changes
 */
function correctApp(app, signees, names = {}, tables = new Map()) {
  const changes = [];
  const correct = nameCorrector(names);
  /** The same boat with its people's names corrected. */
  const corrected = (boat) => {
    const right = { ...boat };
    for (const field of ["captain_name", "temp_captain_name"])
      if (boat[field]) right[field] = correct(boat[field]);
    if (boat.crew) right.crew = boat.crew.map(correct);
    return right;
  };
  const add = (collection, doc, name, fields) => {
    const before = {};
    const after = {};
    for (const [field, value] of Object.entries(fields)) {
      if (JSON.stringify(doc[field]) === JSON.stringify(value)) continue;
      before[field] = doc[field] ?? null;
      after[field] = value;
    }
    if (Object.keys(after).length)
      changes.push({ collection, id: String(doc._id), name, before, after });
  };

  /**
   * The standings show the name of the cup's list. When the printed table has
   * someone else for the number, and they did race with it, they take the
   * place: numbers were given again, and a test boat had stayed in a list.
   */
  const rightful = (boat, cup, boats) => {
    const number = Number(boat.boat_number);
    const row = (tables.get(cup.imported_year) ?? []).find(
      (r) => r.boat_number === number,
    );
    if (!row || inText(boat.captain_name, row.text)) return boat;
    const raced = [
      ...boats,
      ...(app.results ?? [])
        .filter((r) => r.cup_id === String(cup._id))
        .map(corrected),
    ].find(
      (b) =>
        Number(b.boat_number) === number && inText(b.captain_name, row.text),
    );
    if (!raced) return boat;
    return {
      boat_number: number,
      captain_name: raced.captain_name,
      temp_captain_name: raced.temp_captain_name ?? "-",
      crew: raced.crew ?? [],
      locality: raced.locality,
      starting_place: raced.starting_place ?? "-",
      competition_id: raced.competition_id,
    };
  };

  for (const c of app.competitions) {
    const name = `${new Date(c.start_date).getFullYear()} ${kindOf(c.name)}`;
    const fields = COMPETITIONS[name]?.(c);
    if (fields) add("competitions", c, name, fields);
  }
  for (const cup of app.cups) {
    const year = cup.imported_year;
    const listed = cup.signees ?? [];
    const numbers = new Set(listed.map((s) => Number(s.boat_number)));
    const all = signees.get(String(cup._id)) ?? [];
    const boats = all.filter((s) => !numbers.has(s.boat_number));
    const fields = { year: String(year) };
    if (PUBLISHED_CUPS.includes(year)) fields.isPublic = true;
    if (!(cup.meaningful_competitions > 0))
      fields.meaningful_competitions = bestOf(year);
    fields.signees = [
      ...listed.map((boat) => rightful(corrected(boat), cup, all)),
      ...boats,
    ];
    add("cups", cup, `${year} cup`, fields);
  }
  for (const collection of ["results", "fishes"]) {
    for (const doc of app[collection] ?? []) {
      const { captain_name, temp_captain_name, crew } = corrected(doc);
      const fields = { captain_name, temp_captain_name, crew };
      for (const field of Object.keys(fields))
        if (fields[field] === undefined) delete fields[field];
      add(collection, doc, doc.captain_name, fields);
    }
  }
  return changes;
}

module.exports = { correctApp, PLACEMENT_POINTS };
