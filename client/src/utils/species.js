// Old results imported from PDFs may have a species' points instead of its
// weight (unit "p", multiplier 1). Everything else is in grams.

/** Are the species' numbers points, and not grams to add to a catch? */
export const inPoints = (species) => species?.unit === "p";

/** "g" or "p", for the column titles. */
export const unitOf = (species) => (inPoints(species) ? "p" : "g");

/** The competition's species that were weighed. */
export const weighedSpecies = (competition) =>
  (competition?.fishes ?? []).filter((f) => !inPoints(f));

/** Nothing was weighed, so there are no kilos to show. */
export const onlyPoints = (competition) =>
  competition?.fishes?.length > 0 && competition.fishes.every(inPoints);
