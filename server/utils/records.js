// The records and history of the public results (/public-records): the cups'
// best boats by year, the biggest fishes and catches, who has won the most, the
// closest and biggest competitions and how they have changed over the years.
const Competition = require("../models/Competition");
const Cup = require("../models/Cup");
const Fish = require("../models/Fish");
const Result = require("../models/Result");
const { cupStandings } = require("./cupStandings");
const { savedCatch, allInGrams } = require("./savedCatch");

const FISHES = 5; // of each species
const CATCHES = 10; // of all species together
const SPECIES = 10; // the most common ones in the catches
const RACES = 5; // by each number
const PEOPLE = 100; // the best by each number

const started = (c) => new Date(c.start_date).getTime();
const key = (name) =>
  String(name ?? "")
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

const about = (c) => ({
  _id: c._id,
  name: c.name,
  locality: c.locality,
  start_date: c.start_date,
});

/**
 * A cup's three best, from its public and finished competitions like on the
 * cup's page. It is provisional while there may be more to come: the season
 * isn't over or a competition isn't finished.
 * @param {object[]} competitions all of the cup's, private ones too
 */
function cupSummary(cup, competitions, results, now = new Date()) {
  const real = competitions.filter((c) => !c.isTest || cup.isTest);
  const counted = real
    .filter((c) => c.isPublic && c.status === "final")
    .sort((a, b) => started(a) - started(b));
  const standings = cupStandings(counted, results, cup);
  return {
    _id: cup._id,
    name: cup.name,
    year: cup.year,
    competitions: counted.length,
    boats: standings.length,
    provisional:
      counted.length < real.length || Number(cup.year) >= now.getFullYear(),
    best: standings.filter((b) => b.placement <= 3 && b.points > 0),
  };
}

/** The heaviest fishes of each species, the most recorded species first. */
function biggestFishes(fishes, byId) {
  const species = new Map();
  for (const fish of fishes) {
    const competition = byId.get(fish.competition_id);
    if (!competition || !(fish.weight > 0)) continue;
    const id = key(fish.name);
    const list = species.get(id) || [];
    species.set(id, list);
    list.push({
      name: fish.name.trim(),
      weight: fish.weight,
      captain_name: fish.captain_name,
      competition: about(competition),
    });
  }
  return [...species.values()]
    .map((list) => {
      list.sort(
        (a, b) =>
          b.weight - a.weight ||
          started(a.competition) - started(b.competition),
      );
      return { name: list[0].name, count: list.length, list };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "fi"))
    .map(({ name, count, list }) => ({
      name,
      count,
      fishes: list
        .slice(0, FISHES)
        .map(({ name: _, ...fish }) => ({ ...fish })),
    }));
}

// the same species by another name
const SAME = { muu: "muutkalat", muut: "muutkalat", lohikala: "lohikalat" };
// "Hauki +5kg", "Kuha suurin": a column for single big fishes, not a catch
const SINGLE_FISH = /\d\s*kg|suurin/i;

/**
 * The heaviest catches of one boat in one competition: of all species
 * together, and of the most common species. Points of the oldest results
 * aren't grams, so they are left out.
 */
function biggestCatches(results, byId) {
  const totals = [];
  const species = new Map();
  const heaviest = (list, count) =>
    list
      .sort((a, b) => b.weight - a.weight || a.started - b.started)
      .slice(0, count)
      .map(({ weight, captain_name, competition }) => ({
        weight,
        captain_name,
        competition: about(competition),
      }));
  for (const r of results) {
    const competition = byId.get(r.competition_id);
    if (!competition || !r.returned) continue;
    const row = {
      captain_name: r.captain_name,
      competition,
      started: started(competition),
    };
    let total = 0;
    for (const { name, weights } of savedCatch(r, competition)) {
      total += weights;
      if (SINGLE_FISH.test(name)) continue;
      const letters = key(name).replace(/\s/g, "");
      const id = SAME[letters] ?? letters;
      if (!species.has(id)) species.set(id, { names: new Map(), list: [] });
      const { names, list } = species.get(id);
      names.set(name.trim(), (names.get(name.trim()) || 0) + 1);
      list.push({ ...row, weight: weights });
    }
    if (total > 0) totals.push({ ...row, weight: total });
  }
  return {
    total: heaviest(totals, CATCHES),
    species: [...species.values()]
      .sort((a, b) => b.list.length - a.list.length)
      .slice(0, SPECIES)
      .map(({ names, list }) => ({
        // written in many ways: the most common one
        name: [...names].sort((a, b) => b[1] - a[1])[0][0],
        fishes: heaviest(list, FISHES),
      })),
  };
}

/**
 * The captains by name: people aren't told apart any other way, so everyone
 * with the same name is counted together (the page says so).
 */
function bestPeople(results, byId, cups) {
  const people = new Map();
  const personOf = (name) => {
    const id = key(name);
    if (!people.has(id)) {
      people.set(id, {
        name: String(name).trim(),
        competitions: 0,
        wins: 0,
        topThree: 0,
        cupWins: 0,
        seen: new Set(),
      });
    }
    return people.get(id);
  };
  for (const r of results) {
    if (!r.returned || !byId.has(r.competition_id) || !key(r.captain_name)) {
      continue;
    }
    const person = personOf(r.captain_name);
    person.seen.add(r.competition_id);
    // without any points nobody has won, though all share the first place
    if (!(r.total_points > 0) || !(r.placement > 0)) continue;
    if (r.placement === 1) person.wins++;
    if (r.placement <= 3) person.topThree++;
  }
  for (const cup of cups) {
    if (cup.provisional) continue;
    for (const boat of cup.best) {
      if (boat.placement === 1) personOf(boat.captain_name).cupWins++;
    }
  }
  const all = [...people.values()].map(({ seen, ...person }) => ({
    ...person,
    competitions: seen.size,
  }));
  const order = ["wins", "topThree", "competitions", "cupWins"];
  const by = (first) => (a, b) =>
    [first, ...order].reduce((diff, k) => diff || b[k] - a[k], 0) ||
    a.name.localeCompare(b.name, "fi");
  // the table can be sorted by any number: the best by each are in it
  const kept = new Set(
    order.flatMap((k) =>
      all
        .filter((p) => p[k] > 0)
        .sort(by(k))
        .slice(0, PEOPLE),
    ),
  );
  return [...kept].sort(by("wins"));
}

/**
 * The competitions with the smallest difference between the two best, the
 * most boats and the heaviest catch of all boats together.
 */
function bestRaces(results, byId) {
  const races = new Map(
    [...byId].map(([id, c]) => [
      id,
      { competition: about(c), boats: 0, weight: 0, best: [] },
    ]),
  );
  for (const r of results) {
    const race = races.get(r.competition_id);
    if (!race) continue;
    race.boats++;
    if (!r.returned) continue;
    for (const { weights } of savedCatch(r, byId.get(r.competition_id))) {
      race.weight += weights;
    }
    if (r.total_points > 0 && r.placement > 0) race.best.push(r);
  }
  const all = [...races.values()].map(({ best, ...race }) => {
    const [first, second] = best.sort(
      (a, b) => a.placement - b.placement || a.boat_number - b.boat_number,
    );
    return {
      ...race,
      gap: second ? first.total_points - second.total_points : null,
      best: [first, second]
        .filter(Boolean)
        .map(({ captain_name, placement, total_points }) => ({
          captain_name,
          placement,
          points: total_points,
        })),
    };
  });
  const top = (list, compare) =>
    list
      .sort(
        (a, b) =>
          compare(a, b) || started(a.competition) - started(b.competition),
      )
      .slice(0, RACES);
  return {
    closest: top(
      all.filter((race) => race.gap !== null),
      (a, b) => a.gap - b.gap,
    ).map(({ competition, gap, best }) => ({ competition, gap, best })),
    boats: top(
      all.filter((race) => race.boats > 0),
      (a, b) => b.boats - a.boats,
    ).map(({ competition, boats }) => ({ competition, boats })),
    weight: top(
      all.filter((race) => race.weight > 0),
      (a, b) => b.weight - a.weight,
    ).map(({ competition, weight }) => ({ competition, weight })),
  };
}

/**
 * How the competitions have changed: the averages of each year, the oldest
 * first.
 * @returns {{ year: number, competitions: number, boats: number,
 *   inGrams: number, catch: number | null }[]} boats: in a competition;
 *   catch: a boat's grams in a competition, from the `inGrams` competitions
 *   whose whole catch is saved in grams (null without any)
 */
function yearlyAverages(results, byId) {
  const years = new Map();
  for (const c of byId.values()) {
    const year = new Date(c.start_date).getFullYear();
    if (!years.has(year)) {
      years.set(year, {
        competitions: 0,
        boats: 0,
        inGrams: 0,
        weighedBoats: 0,
        weight: 0,
      });
    }
    const sums = years.get(year);
    sums.competitions++;
    if (allInGrams(c)) sums.inGrams++;
  }
  for (const r of results) {
    const c = byId.get(r.competition_id);
    if (!c) continue;
    const sums = years.get(new Date(c.start_date).getFullYear());
    sums.boats++;
    if (!r.returned || !allInGrams(c)) continue;
    sums.weighedBoats++;
    for (const { weights } of savedCatch(r, c)) sums.weight += weights;
  }
  return [...years]
    .sort(([a], [b]) => a - b)
    .map(([year, { competitions, boats, inGrams, weighedBoats, weight }]) => ({
      year,
      competitions,
      boats: Math.round((boats / competitions) * 10) / 10,
      inGrams,
      catch: weighedBoats ? Math.round(weight / weighedBoats) : null,
    }));
}

const CUP_COMPETITION =
  "name locality start_date status isPublic isTest cup_id isCupCompetition cup_participation_points";
const RESULT =
  "competition_id boat_number captain_name returned placement total_points cup_points_total";

/**
 * Everything for the records page:
 * { cups, species, catches, people, races, years }
 */
async function publicRecords() {
  const [cups, competitions] = await Promise.all([
    Cup.find(
      { isPublic: true },
      "name year isTest meaningful_competitions signees",
    ).lean(),
    Competition.find({}, `${CUP_COMPETITION} fishes`).lean(),
  ]);
  const byId = new Map(
    competitions
      .filter((c) => c.isPublic && !c.isTest && c.status === "final")
      .map((c) => [String(c._id), c]),
  );
  const inThem = { competition_id: { $in: [...byId.keys()] } };
  const [results, fishes] = await Promise.all([
    Result.find(inThem, `${RESULT} fishes`).lean(),
    Fish.find(inThem, "competition_id captain_name name weight").lean(),
  ]);

  const summaries = cups
    .map((cup) =>
      cupSummary(
        cup,
        competitions.filter(
          (c) => c.cup_id === String(cup._id) && c.isCupCompetition !== false,
        ),
        results,
      ),
    )
    .filter((cup) => cup.best.length)
    .sort(
      (a, b) =>
        Number(b.year) - Number(a.year) || a.name.localeCompare(b.name, "fi"),
    );
  const dates = [...byId.values()].map(started);
  return {
    competitions: byId.size,
    since: dates.length ? new Date(Math.min(...dates)) : null,
    cups: summaries,
    species: biggestFishes(fishes, byId),
    catches: biggestCatches(results, byId),
    people: bestPeople(results, byId, summaries),
    races: bestRaces(results, byId),
    years: yearlyAverages(results, byId),
  };
}

// ---- the answer kept in memory: it is the same for every visitor ----
const KEPT_MS = 5 * 60 * 1000;
let kept = null; // { at, records: a promise }

/**
 * publicRecords(), which reads every public result, counted only once however
 * many ask. The routes call forgetRecords() when something in it changes; the
 * time limit is for changes made straight to the database (the scripts).
 */
function keptRecords() {
  if (!kept || Date.now() - kept.at >= KEPT_MS) {
    const counting = { at: Date.now(), records: publicRecords() };
    kept = counting;
    // a failed one isn't kept: the next visitor tries again
    counting.records.catch(() => {
      if (kept === counting) kept = null;
    });
  }
  return kept.records;
}

/** A competition or a cup changed, or is no longer public. */
function forgetRecords() {
  kept = null;
}

/** One public cup's summary, or null. */
async function publicCupSummary(cupId) {
  const cup = await Cup.findOne({ _id: cupId, isPublic: true }).lean();
  if (!cup) return null;
  const competitions = (
    await Competition.find({ cup_id: String(cup._id) }, CUP_COMPETITION).lean()
  ).filter((c) => c.isCupCompetition !== false);
  const results = await Result.find(
    { competition_id: { $in: competitions.map((c) => String(c._id)) } },
    RESULT,
  ).lean();
  return cupSummary(cup, competitions, results);
}

module.exports = {
  cupSummary,
  publicRecords,
  keptRecords,
  forgetRecords,
  publicCupSummary,
};
