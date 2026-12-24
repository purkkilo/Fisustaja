// The crew names of a boat are for the competition's organizer (and admins):
// everyone else gets the public results without them.
const Competition = require("../models/Competition");
const { isAdmin, canAccess } = require("./ownership");

const plain = (doc) =>
  typeof doc.toObject === "function" ? doc.toObject() : { ...doc };

function withoutCrew(boat) {
  const copy = plain(boat);
  delete copy.crew;
  return copy;
}

/** Results as `user` may see them (null: not logged in). */
async function resultsFor(user, results) {
  if (isAdmin(user) || !results.some((r) => r.crew?.length)) return results;
  const ids = [...new Set(results.map((r) => String(r.competition_id)))];
  const own = user
    ? await Competition.find({ _id: { $in: ids }, user_id: String(user._id) })
    : [];
  const ownIds = new Set(own.map((c) => String(c._id)));
  return results.map((r) =>
    ownIds.has(String(r.competition_id)) ? r : withoutCrew(r),
  );
}

/** A cup as `user` may see it: its boat list has the crews too. */
function cupFor(user, cup) {
  if (canAccess(user, cup) || !cup.signees?.some((s) => s?.crew)) return cup;
  const copy = plain(cup);
  copy.signees = copy.signees.map((s) => (s ? withoutCrew(s) : s));
  return copy;
}

module.exports = { resultsFor, cupFor };
