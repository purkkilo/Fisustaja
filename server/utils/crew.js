// What others than the competition's own people (and admins) see of its boats:
// the public results without the crew names, and of a cup's list only the boats
// of public competitions.
const Competition = require("../models/Competition");
const Result = require("../models/Result");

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

/**
 * A cup's boats for everyone. A boat is added to the cup's list when it signs
 * in, also to a competition that isn't public: then it shows only after it has
 * been in a public one too. Boats added by hand aren't from any competition.
 */
async function publicBoats(cup) {
  const competitions = await Competition.find(
    { cup_id: String(cup._id), isPublic: true },
    "_id",
  ).lean();
  const ids = new Set(competitions.map((c) => String(c._id)));
  const results = await Result.find(
    { competition_id: { $in: [...ids] } },
    "boat_number",
  ).lean();
  const numbers = new Set(results.map((r) => Number(r.boat_number)));
  return cup.signees
    .filter(
      (boat) =>
        boat &&
        (!boat.competition_id ||
          ids.has(boat.competition_id) ||
          numbers.has(Number(boat.boat_number))),
    )
    .map(({ competition_id, ...boat }) => withoutCrew(boat));
}

/** A cup as its reader may see it. */
async function cupFor(cup, itsPeople) {
  if (itsPeople || !cup.signees?.length) return cup;
  const copy = plain(cup);
  copy.signees = await publicBoats(copy);
  return copy;
}

module.exports = { withoutCrew, resultsFor, cupFor };
