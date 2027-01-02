// Saved before they were checked (utils/species.js), these may hold anything:
// one competition's mistake mustn't stop a page about all of them.
const readable = (fishes) =>
  (Array.isArray(fishes) ? fishes : []).filter((f) => f?.id !== undefined);

/**
 * What a boat caught, for the pages about many competitions. (A catch that is
 * being saved is read with parseCatch in utils/weighing.js.)
 * @returns {{ name: string, weights: number }[]} in grams, by species
 */
function savedCatch(result, competition) {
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
 * Is everything the boats caught saved in grams? Some imported old results
 * have points for some or all of the species, and savedCatch() lacks those.
 */
const allInGrams = (competition) =>
  !readable(competition.fishes).some((f) => f.unit === "p");

module.exports = { savedCatch, allInGrams };
