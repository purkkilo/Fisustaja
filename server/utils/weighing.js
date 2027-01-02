// A boat's weighing: reading it from a request, and comparing it with the
// saved one so that laptops don't replace each other's weighings by accident.

// a tonne of one species is a typing mistake
const MAX_GRAMS = 1000000;
const TOO_HEAVY = `A weight can be at most ${MAX_GRAMS} grams`;
const MAX_WAIT_MS = 24 * 60 * 60 * 1000;

/**
 * The species caught and their grams, checked against the competition.
 * @param {unknown} list [{ id, weights }]
 * @returns {{ fishes?: { id, weights: number }[], error?: string }} only the
 *   species the boat caught
 */
function parseCatch(list, competition) {
  if (!Array.isArray(list)) return { error: "fishes must be a list" };
  const species = new Map(
    (competition.fishes || []).map((f) => [String(f.id), f.id]),
  );
  const fishes = [];
  const seen = new Set();
  for (const fish of list) {
    const key = String(fish?.id);
    const weights = Number(fish?.weights);
    if (!species.has(key)) return { error: `Unknown fish ${key}` };
    if (seen.has(key)) return { error: `Fish ${key} listed twice` };
    if (!Number.isInteger(weights) || weights < 0) {
      return { error: "Weights must be whole grams" };
    }
    if (weights > MAX_GRAMS) return { error: TOO_HEAVY };
    seen.add(key);
    if (weights > 0) fishes.push({ id: species.get(key), weights });
  }
  return { fishes };
}

/**
 * What a weighing changes in the boat.
 * @param {{ returned?: boolean, fishes?: unknown, waited?: number }} body
 * @param {Date | null} weighedAt when it was weighed the first time
 * @returns {{ changes?: object, error?: string }}
 */
function parseWeighing(body, competition, weighedAt) {
  if (body.returned === false) {
    return { changes: { returned: false, fishes: [], weighed_at: null } };
  }
  const { fishes, error } = parseCatch(body.fishes, competition);
  if (error) return { error };
  // a weighing that waited for the connection was made that much earlier
  const waited = Math.min(Math.max(Number(body.waited) || 0, 0), MAX_WAIT_MS);
  return {
    changes: {
      returned: true,
      fishes,
      weighed_at: weighedAt || new Date(Date.now() - waited),
    },
  };
}

/** A weighing as text, to compare two of them. */
const textOf = ({ returned, fishes }) =>
  returned === false
    ? "on water"
    : (fishes || [])
        .filter((f) => Number(f?.weights) > 0)
        .map((f) => `${f.id}:${Number(f.weights)}`)
        .sort()
        .join(" ");

/** Did both weigh the same catch, or put the boat back on the water? */
const sameWeighing = (a, b) => textOf(a) === textOf(b);

/**
 * May a weighing replace what is saved? Not when another laptop has weighed
 * the boat after the sender last saw it.
 * @param {object} saved the boat
 * @param {object} changes from parseWeighing()
 * @param {object[]} expected the weighings the sender knows about
 */
function mayReplace(saved, changes, expected) {
  const now = { returned: !!saved.returned, fishes: saved.fishes };
  // only marked as returned: it hasn't been weighed
  if (saved.returned && !saved.weighed_at && textOf(now) === "") return true;
  return [changes, ...expected].some((known) => sameWeighing(known || {}, now));
}

module.exports = {
  parseCatch,
  parseWeighing,
  sameWeighing,
  mayReplace,
  MAX_GRAMS,
  TOO_HEAVY,
};
