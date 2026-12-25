// The crew names of a boat are for the competition's own people (and admins):
// everyone else gets the public results without them.
const plain = (doc) =>
  typeof doc.toObject === "function" ? doc.toObject() : { ...doc };

function withoutCrew(boat) {
  const copy = plain(boat);
  delete copy.crew;
  return copy;
}

/**
 * Results as their reader may see them.
 * @param {object[]} results
 * @param {(competitionId: string) => boolean} owns from readScope()
 */
const resultsFor = (results, owns) =>
  results.map((r) =>
    r.crew?.length && !owns(r.competition_id) ? withoutCrew(r) : r,
  );

/** A cup as its reader may see it: its boat list has the crews too. */
function cupFor(cup, itsPeople) {
  if (itsPeople || !cup.signees?.some((s) => s?.crew)) return cup;
  const copy = plain(cup);
  copy.signees = copy.signees.map((s) => (s ? withoutCrew(s) : s));
  return copy;
}

module.exports = { resultsFor, cupFor };
