// Statistics of the results a visitor picked on /public-names, and the picks
// as text for the address.

/**
 * Does the placement count? Only when the competition is over, and not when
 * the "first" place is shared by everyone because nobody got points.
 */
export const placementCounts = (row) =>
  row.competition.status === "final" &&
  row.placement > 0 &&
  !(row.placement === 1 && !(row.total_points > 0));

const started = (row) => new Date(row.competition.start_date).getTime();

/**
 * @returns {{ competitions, placed, wins, topThree, best, average, grams }}
 *   best and average are null when no placement counts
 */
export function keyNumbers(rows) {
  const placements = rows.filter(placementCounts).map((r) => r.placement);
  const sum = placements.reduce((a, b) => a + b, 0);
  return {
    competitions: new Set(rows.map((r) => r.competition._id)).size,
    placed: placements.length,
    wins: placements.filter((p) => p === 1).length,
    topThree: placements.filter((p) => p <= 3).length,
    best: placements.length ? Math.min(...placements) : null,
    average: placements.length ? sum / placements.length : null,
    grams: rows.reduce(
      (all, r) => (r.catch || []).reduce((n, f) => n + f.weights, all),
      0,
    ),
  };
}

const speciesKey = (name) => String(name).trim().toLowerCase();

/**
 * The catch by species, most kilos first.
 * @returns {{ name, grams, competitions }[]} competitions: how many had it
 */
export function catchBySpecies(rows) {
  const species = new Map();
  for (const row of rows) {
    for (const { name, weights } of row.catch || []) {
      const key = speciesKey(name);
      const s = species.get(key) || { name, grams: 0, ids: new Set() };
      s.grams += weights;
      s.ids.add(row.competition._id);
      species.set(key, s);
    }
  }
  return [...species.values()]
    .map(({ name, grams, ids }) => ({ name, grams, competitions: ids.size }))
    .sort((a, b) => b.grams - a.grams || a.name.localeCompare(b.name, "fi"));
}

/** Grams of one species in one result. */
export const gramsOf = (row, species) =>
  (row.catch || [])
    .filter((f) => speciesKey(f.name) === speciesKey(species))
    .reduce((sum, f) => sum + f.weights, 0);

/**
 * The heaviest recorded fish of each species, heaviest first.
 * @returns {{ name, weight, competition }[]}
 */
export function biggestBySpecies(rows) {
  const species = new Map();
  for (const row of rows) {
    for (const { name, weight } of row.biggest || []) {
      const key = speciesKey(name);
      if (weight > 0 && !(species.get(key)?.weight >= weight)) {
        species.set(key, { name, weight, competition: row.competition });
      }
    }
  }
  return [...species.values()].sort((a, b) => b.weight - a.weight);
}

/** The rows whose placement counts, oldest competition first. */
export const placementsInOrder = (rows) =>
  rows.filter(placementCounts).sort((a, b) => started(a) - started(b));

/** Does each word start some part of the name, like the server searches? */
function matches(name, search) {
  const parts = ` ${name.toLowerCase().replace(/[.'-]/g, " ")}`;
  return search
    .toLowerCase()
    .replace(/[.'-]/g, " ")
    .split(/\s+/)
    .every((word) => parts.includes(` ${word}`));
}

/**
 * The name as it was signed in, when it is the same in every row: the
 * captain's or the replacement captain's, whichever was searched for.
 * @returns {string} empty when the rows are of different people
 */
export function sharedName(rows, search) {
  const key = (name) => name.trim().toLowerCase();
  const people = (row) =>
    [row.captain_name, row.temp_captain_name].filter(
      (name) => name && matches(name, search.trim()),
    );
  if (!rows.length) return "";
  const shared = people(rows[0]).filter((name) =>
    rows.every((row) => people(row).some((other) => key(other) === key(name))),
  );
  return new Set(shared.map(key)).size === 1 ? shared[0].trim() : "";
}

// An id is 24 hex characters; as base64url it takes 16, which keeps the
// address of dozens of results short enough to share.
const HEX_ID = /^[0-9a-f]{24}$/i;

/** Ids as one text for the address, the same whatever the order. */
export function encodeIds(ids) {
  return ids
    .filter((id) => HEX_ID.test(id))
    .toSorted()
    .map((id) =>
      btoa(
        String.fromCharCode(
          ...id.match(/../g).map((byte) => parseInt(byte, 16)),
        ),
      )
        .replaceAll("+", "-")
        .replaceAll("/", "_"),
    )
    .join("");
}

/** The ids of encodeIds(); what isn't one is left out. */
export function decodeIds(text) {
  const parts = String(text ?? "").match(/[\w-]{16}/g) || [];
  return parts.map((part) =>
    [...atob(part.replaceAll("-", "+").replaceAll("_", "/"))]
      .map((c) => c.charCodeAt(0).toString(16).padStart(2, "0"))
      .join(""),
  );
}
