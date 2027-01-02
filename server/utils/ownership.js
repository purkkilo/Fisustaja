// Who may do what in a cup or a competition. The roles, each may also do
// what the ones before it can:
//   weigher    sign boats in and weigh them
//   organizer  settings, publishing, finishing and opening, the cup's
//              details and boats, adding competitions to the cup
//   owner      delete it, move it to another cup, choose its people
// A role in a cup is a role in each of its competitions too. Admins are
// owners everywhere.
const Competition = require("../models/Competition");
const Cup = require("../models/Cup");
const { parseObjectId } = require("./query");
const { fail } = require("./responses");
const { cupIdOf } = require("./copies");

const RANK = { weigher: 1, organizer: 2, owner: 3 };
const atLeast = (role, needed) => (RANK[role] ?? 0) >= RANK[needed];
const higher = (a, b) => (atLeast(a, b ?? "weigher") ? a : (b ?? null));

function isAdmin(user) {
  return !!user?.is_admin;
}

/** The user's role in the cup or competition itself, or null. */
function roleIn(user, doc) {
  if (!user || !doc) return null;
  const id = String(user._id);
  if (isAdmin(user) || String(doc.user_id) === id) return "owner";
  return doc.members?.find((m) => String(m.user_id) === id)?.role ?? null;
}

/** The user's role in a competition, also through its cup. */
async function roleInCompetition(user, competition) {
  if (!user || !competition) return null;
  const role = roleIn(user, competition);
  const cupId = role !== "owner" && parseObjectId(cupIdOf(competition));
  if (!cupId) return role;
  return higher(role, roleIn(user, await Cup.findById(cupId)));
}

const mine = (userId) => ({
  $or: [{ user_id: userId }, { "members.user_id": userId }],
});

/**
 * What the user has a role in, for lists. The filters find an admin's own
 * and shared ones; an admin's role is "owner" in all of them.
 */
async function accessOf(user) {
  if (!user) return { competitionRole: () => null };
  const userId = String(user._id);
  const cups = await Cup.find(mine(userId), "user_id members").lean();
  const cupRoles = new Map(cups.map((c) => [String(c._id), roleIn(user, c)]));
  return {
    cupFilter: mine(userId),
    competitionFilter: {
      $or: [
        ...mine(userId).$or,
        {
          cup_id: { $in: [...cupRoles.keys()] },
          isCupCompetition: { $ne: false },
        },
      ],
    },
    competitionRole: (competition) =>
      higher(roleIn(user, competition), cupRoles.get(cupIdOf(competition))),
  };
}

/**
 * Limits a list of cups or competitions to the user's own and shared ones.
 * Only an admin gets others' too, unless asking for their own by user_id.
 */
function limitTo(user, filter, accessFilter) {
  if (isAdmin(user) && filter.user_id !== String(user._id)) return filter;
  const { user_id, ...rest } = filter;
  return { ...rest, ...accessFilter };
}

const plain = (doc) =>
  typeof doc.toObject === "function" ? doc.toObject() : { ...doc };

/**
 * A cup or competition as it is sent: with the reader's role in it, and
 * without its people (GET /:id/members has them, for the organizers).
 */
function withRole(doc, role) {
  const copy = plain(doc);
  delete copy.members;
  copy.role = role ?? undefined;
  return copy;
}

async function load(Model, id) {
  const oid = parseObjectId(id);
  if (!oid) return { error: "invalid" };
  const doc = await Model.findById(oid);
  return doc ? { doc } : { error: "missing" };
}

async function loadCompetition(id) {
  const { doc, error } = await load(Competition, id);
  return { competition: doc, error };
}

/** The document, or null after sending the response. */
async function requireRole(req, res, Model, id, roleOf, needed) {
  const { doc, error } = await load(Model, id);
  if (error === "invalid") {
    fail(res, 400, "Invalid id");
    return null;
  }
  if (error === "missing") {
    fail(res, 404, "Not found");
    return null;
  }
  if (!atLeast(await roleOf(req.user, doc), needed)) {
    fail(res, 403, "Forbidden");
    return null;
  }
  return doc;
}

/** The cup, when the user has the role in it; else null (response sent). */
const requireCupAccess = (req, res, id, role = "organizer") =>
  requireRole(req, res, Cup, id, roleIn, role);

/** The competition, when the user has the role in it; else null (sent). */
const requireCompetitionAccess = (req, res, id, role = "organizer") =>
  requireRole(req, res, Competition, id, roleInCompetition, role);

/**
 * The competition whose boats or fishes the request changes, or null after
 * sending the response: signing in and weighing are for every role.
 * @param {string} competitionId
 */
async function requireParentCompetitionAccess(req, res, competitionId) {
  if (!competitionId) {
    fail(res, 400, "competition_id is required");
    return null;
  }
  return requireCompetitionAccess(req, res, competitionId, "weigher");
}

/**
 * A competition may only be linked to a cup the user organizes, so nobody
 * can add competitions to someone else's cup standings. Empty or "-" means
 * no cup. Sends the response and returns null when it isn't allowed.
 * @returns {Promise<{ cup: object | null } | null>}
 */
async function requireCupLink(req, res, cupId) {
  if (cupId === undefined || cupId === null || cupId === "" || cupId === "-") {
    return { cup: null };
  }
  const cup = await requireCupAccess(req, res, cupId);
  return cup && { cup };
}

const sameCup = (a, b) => String(a || "-") === String(b || "-");

/**
 * The same for a saved competition. Its cup may stay whoever saves it; as
 * the cup's people get a role in the competition, only the owner changes it.
 * @param {object} after its { cup_id, isCupCompetition } after the change
 * @returns {Promise<{ cup: object | null } | null>}
 */
async function requireCupChange(req, res, competition, after) {
  const moved = !sameCup(competition.cup_id, after.cup_id);
  if (!moved && cupIdOf(competition) === cupIdOf(after)) {
    const { doc } = await load(Cup, after.cup_id);
    return { cup: doc ?? null };
  }
  if ((await roleInCompetition(req.user, competition)) !== "owner") {
    fail(res, 403, "Only the owner can change the cup");
    return null;
  }
  if (!moved && !cupIdOf(after)) return { cup: null };
  return requireCupLink(req, res, after.cup_id);
}

/** Force user_id on create payloads to the session user. */
function withOwner(user, doc) {
  const { members, role, live_version, ...rest } = doc;
  return { ...rest, user_id: String(user._id) };
}

module.exports = {
  atLeast,
  isAdmin,
  roleIn,
  roleInCompetition,
  accessOf,
  limitTo,
  withRole,
  loadCompetition,
  requireCupAccess,
  requireCompetitionAccess,
  requireParentCompetitionAccess,
  requireCupLink,
  requireCupChange,
  withOwner,
};
