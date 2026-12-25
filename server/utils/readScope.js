const Competition = require("../models/Competition");
const Cup = require("../models/Cup");
const { parseObjectId, pickQuery } = require("./query");
const { fail } = require("./responses");
const { accessOf, roleInCompetition } = require("./ownership");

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
 * The results/fishes a logged-in user may read: those of the competitions
 * they have a role in and of public ones.
 * @returns {Promise<{ scope: object, own: Set<string> }>} filter to merge,
 *   and the ids of the competitions the user has a role in
 */
async function userScope(user, filter) {
  const fields = "user_id members cup_id isCupCompetition isPublic";
  if (filter.competition_id) {
    const id = parseObjectId(filter.competition_id);
    const competition = id && (await Competition.findOne({ _id: id }, fields));
    const role = await roleInCompetition(user, competition);
    return {
      scope: inIds(role || competition?.isPublic ? [competition] : []),
      own: new Set(role ? [String(competition._id)] : []),
    };
  }
  const access = await accessOf(user);
  const competitionFilter = {
    $or: [...access.competitionFilter.$or, { isPublic: true }],
  };
  if (filter.cup_id) competitionFilter.cup_id = filter.cup_id;
  const competitions = await Competition.find(competitionFilter, fields).lean();
  return {
    scope: inIds(competitions),
    own: new Set(
      competitions
        .filter((c) => access.competitionRole(c))
        .map((c) => String(c._id)),
    ),
  };
}

/**
 * The filter of a list request (results or fishes), limited to what the
 * reader may see. Sends the response and returns null when it isn't allowed.
 * @param {string[]} fields query parameters that can filter the list
 * @returns {Promise<{ filter: object, owns: (competitionId: string) => boolean } | null>}
 *   owns: is the reader one of the competition's people (or an admin)?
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
