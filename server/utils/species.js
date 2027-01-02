// The species of a competition (competition.fishes), checked before they are
// saved. The scoring and the public pages read them, the records page those of
// every public competition: one that can't be read would break it for everyone.
const { changesPartOf } = require("./updates");

const isSpecies = (fish) =>
  Number.isInteger(fish?.id) &&
  typeof fish.name === "string" &&
  !!fish.name.trim();

/** Why the species can't be saved, or null. Missing ones are fine. */
function speciesError(fishes) {
  if (fishes === undefined) return null;
  if (!Array.isArray(fishes)) return "fishes must be a list";
  return fishes.every(isSpecies) ? null : "A fish needs an id and a name";
}

/** The same for a sanitized update. */
function speciesUpdateError(update) {
  if (changesPartOf(update, "fishes")) return "Send all fishes of the list";
  return speciesError(update.$set?.fishes);
}

module.exports = { speciesError, speciesUpdateError };
