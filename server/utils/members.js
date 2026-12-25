// The people of a cup or a competition: listing, adding and removing them.
// Each user has an account already; an admin makes those.
const Cup = require("../models/Cup");
const User = require("../models/User");
const { MEMBER_ROLES } = require("../models/members");
const { requireAuth } = require("../middleware/auth");
const { cupIdOf } = require("./copies");
const { inTurn } = require("./inTurn");
const { parseObjectId } = require("./query");
const { ok, fail } = require("./responses");

const refuse = (res, status, code, error) =>
  res.status(status).json({ success: false, code, error });

/** The user with the name. Capital letters matter only between two users. */
async function userByName(name) {
  const text = typeof name === "string" ? name.trim().slice(0, 200) : "";
  if (!text) return null;
  const exact = new RegExp(
    `^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
    "i",
  );
  const found = await User.find({ name: exact }, "name");
  return (
    found.find((u) => u.name === text) ?? (found.length === 1 ? found[0] : null)
  );
}

/**
 * { owner, members, cup }: the names and roles. A competition has its cup's
 * people too, in `cup`: { name, owner, members }.
 */
async function peopleOf(doc) {
  const cupId = parseObjectId(cupIdOf(doc));
  const cup = cupId && (await Cup.findById(cupId));
  const lists = [doc, cup].filter(Boolean);
  const ids = lists.flatMap((d) => [
    d.user_id,
    ...(d.members ?? []).map((m) => m.user_id),
  ]);
  const users = await User.find({ _id: { $in: [...new Set(ids)] } }, "name");
  const names = new Map(users.map((u) => [String(u._id), u.name]));
  const people = (d) => ({
    owner: { user_id: d.user_id, name: names.get(d.user_id) ?? "-" },
    members: (d.members ?? [])
      .filter((m) => m.user_id !== d.user_id && names.has(m.user_id))
      .map(({ user_id, role }) => ({
        user_id,
        role,
        name: names.get(user_id),
      })),
  });
  return {
    ...people(doc),
    cup: cup ? { name: cup.name, ...people(cup) } : null,
  };
}

/**
 * GET    /:id/members          the people, for the organizers
 * PUT    /:id/members          { name, role }: add a user or change the role
 * DELETE /:id/members/:userId
 * The changes are the owner's, and answer with the new list.
 * @param {Function} requireAccess requireCupAccess or
 *   requireCompetitionAccess
 */
function addMemberRoutes(router, Model, requireAccess) {
  router.get("/:id/members", requireAuth, async (req, res, next) => {
    try {
      const doc = await requireAccess(req, res, req.params.id);
      if (doc) return ok(res, await peopleOf(doc));
    } catch (err) {
      return next(err);
    }
  });

  /** `change` gets the list and returns the new one, or null (sent). */
  const changing = (change) => (req, res, next) =>
    inTurn(req.params.id, async () => {
      const doc = await requireAccess(req, res, req.params.id, "owner");
      if (!doc) return;
      const now = (doc.members ?? []).map(({ user_id, role }) => ({
        user_id,
        role,
      }));
      const members = await change(req, res, now, doc);
      if (!members) return;
      await Model.updateOne({ _id: doc._id }, { $set: { members } });
      return ok(res, await peopleOf(await Model.findById(doc._id)));
    }).catch(next);

  router.put(
    "/:id/members",
    requireAuth,
    changing(async (req, res, now, doc) => {
      const { name, role } = req.body ?? {};
      if (!MEMBER_ROLES.includes(role)) {
        fail(res, 400, "Unknown role");
        return null;
      }
      const user = await userByName(name);
      if (!user) {
        refuse(res, 404, "unknown-user", "There is no user with that name");
        return null;
      }
      const user_id = String(user._id);
      if (user_id === String(doc.user_id)) {
        refuse(res, 409, "already-owner", "The user is the owner");
        return null;
      }
      return now.some((m) => m.user_id === user_id)
        ? now.map((m) => (m.user_id === user_id ? { user_id, role } : m))
        : [...now, { user_id, role }];
    }),
  );

  router.delete(
    "/:id/members/:userId",
    requireAuth,
    changing(async (req, res, now) =>
      now.filter((m) => m.user_id !== req.params.userId),
    ),
  );
}

module.exports = { addMemberRoutes };
