// Reading a boat's catch from a request.

// a tonne of one species is a typing mistake
const MAX_GRAMS = 1000000;
const TOO_HEAVY = `A weight can be at most ${MAX_GRAMS} grams`;

/**
 * The species caught and their grams, checked against the competition.
 * @param {unknown} list [{ id, weights }]
 * @returns {{ fishes?: { id, weights: number }[], error?: string }} only the
 *   species the boat caught
 */
function catchOf(list, competition) {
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

module.exports = { catchOf, MAX_GRAMS, TOO_HEAVY };
