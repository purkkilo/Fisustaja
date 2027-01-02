// Search of the public results by a captain's name (/public-names).
const Competition = require("../models/Competition");
const Fish = require("../models/Fish");
const Result = require("../models/Result");

// fewer letters would list almost everyone
const MIN_LETTERS = 3;
const MAX_LENGTH = 60;
const MAX_ROWS = 200;

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// å, ä and ö spelled out both ways, whatever the database's "i" flag covers
const anyCase = (word) =>
  [...word]
    .map((c) =>
      c > "\x7f" ? `[${c.toLowerCase()}${c.toUpperCase()}]` : escapeRegExp(c),
    )
    .join("");

/**
 * One pattern per word: a name matches when each of them starts some part of
 * it, in any order ("virtanen ari" and "Ari Virt" find Ari Virtanen).
 * @returns {RegExp[] | null} null when the text is too short or too long
 */
function namePatterns(text) {
  if (typeof text !== "string" || text.length > MAX_LENGTH) return null;
  const letters = text.normalize("NFC").match(/\p{L}/gu) || [];
  if (letters.length < MIN_LETTERS) return null;
  const words = text.normalize("NFC").trim().split(/\s+/);
  return words.map((word) => new RegExp(`(^|[\\s.'-])${anyCase(word)}`, "i"));
}

// Saved before they were checked (utils/species.js), these may hold anything:
// one competition's mistake mustn't stop a page about all of them.
const readable = (fishes) =>
  (Array.isArray(fishes) ? fishes : []).filter((f) => f?.id !== undefined);

/** What the boat caught: [{ name, weights }] in grams, by species. */
function catchOf(result, competition) {
  const species = readable(competition.fishes);
  const names = new Map(species.map((f) => [String(f.id), f.name]));
  // imported old results may only have points
  const inPoints = new Set(
    species.filter((f) => f.unit === "p").map((f) => String(f.id)),
  );
  return readable(result.fishes)
    .filter((f) => !inPoints.has(String(f.id)))
    .map((f) => ({
      name: String(names.get(String(f.id)) ?? f.name ?? "").trim(),
      weights: Number(f.weights) || 0,
    }))
    .filter((f) => f.name && f.weights > 0);
}

/**
 * Boats of public competitions whose captain or replacement captain has the
 * name, newest competition first. Crew names are not searched or returned.
 * @param {RegExp[]} patterns from namePatterns()
 * @returns {Promise<{ total: number, results: object[] }>}
 */
async function searchByName(patterns) {
  const competitions = await Competition.find(
    { isPublic: true },
    "name locality start_date cup_name isCupCompetition status fishes",
  ).lean();
  const byId = new Map(competitions.map((c) => [String(c._id), c]));

  const inField = (field) => ({ $and: patterns.map((p) => ({ [field]: p })) });
  const found = await Result.find({
    competition_id: { $in: [...byId.keys()] },
    $or: [inField("captain_name"), inField("temp_captain_name")],
  }).lean();
  const started = (r) => new Date(byId.get(r.competition_id).start_date);
  found.sort((a, b) => started(b) - started(a));
  const shown = found.slice(0, MAX_ROWS);

  // "3. of 64": how many boats each competition had
  const boats = new Map();
  const captains = new Set();
  const ids = [...new Set(shown.map((r) => r.competition_id))];
  const all = ids.length
    ? await Result.find(
        { competition_id: { $in: ids } },
        "competition_id captain_name",
      ).lean()
    : [];
  for (const { competition_id: id, captain_name } of all) {
    boats.set(id, (boats.get(id) || 0) + 1);
    captains.add(`${id} ${captain_name}`);
  }

  // the biggest fishes, where the organizer wrote them down
  const biggest = ids.length
    ? await Fish.find({
        competition_id: { $in: ids },
        boat_number: { $in: [...new Set(shown.map((r) => r.boat_number))] },
      }).lean()
    : [];
  const biggestOf = (r) =>
    biggest
      .filter(
        (f) =>
          f.competition_id === r.competition_id &&
          f.boat_number === r.boat_number &&
          // boats may have changed numbers after the weighing: not the fish
          // of somebody else in the competition
          (f.captain_name === r.captain_name ||
            !captains.has(`${f.competition_id} ${f.captain_name}`)),
      )
      .map((f) => ({ name: f.name, weight: f.weight }));

  return {
    total: found.length,
    results: shown.map((r) => {
      const c = byId.get(r.competition_id);
      return {
        _id: r._id,
        boat_number: r.boat_number,
        captain_name: r.captain_name,
        temp_captain_name: r.temp_captain_name,
        locality: r.locality,
        total_points: r.total_points,
        placement: r.placement ?? null,
        returned: !!r.returned,
        boats: boats.get(r.competition_id),
        catch: catchOf(r, c),
        biggest: biggestOf(r),
        competition: {
          _id: c._id,
          name: c.name,
          locality: c.locality,
          start_date: c.start_date,
          cup_name: c.isCupCompetition ? c.cup_name : undefined,
          status: c.status,
        },
      };
    }),
  };
}

module.exports = { namePatterns, catchOf, searchByName };
