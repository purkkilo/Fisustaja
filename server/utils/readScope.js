const Competition = require("../models/Competition");
const Cup = require("../models/Cup");
const { parseObjectId, pickQuery } = require("./query");
const { fail } = require("./responses");

const inIds = (competitions) => ({
  competition_id: { $in: competitions.map((c) => String(c._id)) },
});

/**
 * Extra filter that limits results/fishes to public data, for requests
 * without a login. Needs a competition_id of a public competition, or a
 * cup_id of a public cup (then only its public competitions count).
 * @returns {Promise<object|null>} filter to merge, or null when not allowed
 */
async function publicScope(filter) {
  if (filter.competition_id) {
    const id = parseObjectId(filter.competition_id);
    const allowed =
      id && (await Competition.exists({ _id: id, isPublic: true }));
    return allowed ? {} : null;
  }
  if (filter.cup_id) {
    const id = parseObjectId(filter.cup_id);
    if (!id || !(await Cup.exists({ _id: id, isPublic: true }))) return null;
    const competitions = await Competition.find(
      { cup_id: filter.cup_id, isPublic: true },
      "_id",
    ).lean();
    return inIds(competitions);
  }
  return null;
}

/**
 * The results/fishes a logged-in user may read: those of their own
 * competitions and of public ones.
 * @returns {Promise<{ scope: object, own: Set<string> }>} filter to merge,
 *   and the ids of the user's own competitions
 */
async function userScope(user, filter) {
  const userId = String(user._id);
  const competitionFilter = { $or: [{ user_id: userId }, { isPublic: true }] };
  if (filter.competition_id) {
    const id = parseObjectId(filter.competition_id);
    if (!id) return { scope: inIds([]), own: new Set() };
    competitionFilter._id = id;
  } else if (filter.cup_id) {
    competitionFilter.cup_id = filter.cup_id;
  }
  const competitions = await Competition.find(
    competitionFilter,
    "_id user_id",
  ).lean();
  return {
    scope: inIds(competitions),
    own: new Set(
      competitions
        .filter((c) => String(c.user_id) === userId)
        .map((c) => String(c._id)),
    ),
  };
}

/**
 * The filter of a list request (results or fishes), limited to what the
 * reader may see. Sends the response and returns null when it isn't allowed.
 * @param {string[]} fields query parameters that can filter the list
 * @returns {Promise<{ filter: object, owns: (competitionId: string) => boolean } | null>}
 *   owns: is the reader the competition's organizer (or an admin)?
 */
async function readScope(req, res, fields) {
  const filter = pickQuery(req.query, fields);
  if (req.user?.is_admin) return { filter, owns: () => true };
  if (req.user) {
    const { scope, own } = await userScope(req.user, filter);
    return {
      filter: { ...filter, ...scope },
      owns: (id) => own.has(String(id)),
    };
  }
  if (req.query.isPublic !== "true") {
    fail(res, 401, "Unauthorized access");
    return null;
  }
  const scope = await publicScope(filter);
  if (!scope) {
    fail(res, 404, "Not found");
    return null;
  }
  return { filter: { ...filter, ...scope }, owns: () => false };
}

module.exports = { readScope };
