const express = require("express");
const { pickQuery, parseObjectId, parseBoolean } = require("../../utils/query");
const { ok, created, mutated, fail } = require("../../utils/responses");
const { cupFor } = require("../../utils/crew");
const {
  sanitizeUpdate,
  updatedValue,
  changesAny,
} = require("../../utils/updates");
const { failTaken } = require("../../utils/boatNumbers");
const { sameNumber, changeBoats } = require("../../utils/cupBoats");
const { renameCup } = require("../../utils/copies");
const { forgetRecords } = require("../../utils/records");
const {
  withTestMark,
  markUpdate,
  markCompetitions,
} = require("../../utils/testMark");
const {
  accessOf,
  limitTo,
  roleIn,
  requireCupAccess,
  withOwner,
  withRole,
} = require("../../utils/ownership");
const { addMemberRoutes } = require("../../utils/members");
const {
  SOURCE_FIELDS,
  withoutSource,
  addSourceRoute,
} = require("../../utils/source");
const router = express.Router();
const Cup = require("../../models/Cup");
const Competition = require("../../models/Competition");
const {
  requireAuth,
  requireAuthUnlessPublic,
} = require("../../middleware/auth");

const FIELDS = ["user_id", "name", "year"];

/**
 * People of only one of the cup's competitions may read the cup as well: its
 * boats are picked from when signing in. They have no role in the cup.
 */
async function hasCompetitionIn(user, cup) {
  const userId = String(user._id);
  return !!(await Competition.exists({
    cup_id: String(cup._id),
    isCupCompetition: { $ne: false },
    $or: [{ user_id: userId }, { "members.user_id": userId }],
  }));
}

router.get("/", requireAuthUnlessPublic, async (req, res, next) => {
  try {
    const isPublic = parseBoolean(req.query.isPublic);
    const visibility = isPublic === undefined ? {} : { isPublic };

    if (req.query._id !== undefined) {
      const id = parseObjectId(req.query._id);
      if (!id) return fail(res, 400, "Invalid id");
      const doc = await Cup.findOne({ _id: id, ...visibility });
      const role = roleIn(req.user, doc);
      const itsPeople =
        !!role ||
        (!!doc && !!req.user && (await hasCompetitionIn(req.user, doc)));
      if (!doc || (isPublic !== true && !itsPeople)) {
        return fail(res, 404, "Not found");
      }
      return ok(res, withRole(await cupFor(doc, itsPeople), role));
    }

    const filter = { ...pickQuery(req.query, FIELDS), ...visibility };
    const { cupFilter } = await accessOf(req.user);
    // the lists don't show the boats, which are most of a cup's size
    const cups = await Cup.find(
      isPublic === true ? filter : limitTo(req.user, filter, cupFilter),
      "-signees",
    );
    return ok(
      res,
      cups.map((cup) => withRole(cup, roleIn(req.user, cup))),
    );
  } catch (err) {
    return next(err);
  }
});

router.post("/", requireAuth, async (req, res, next) => {
  try {
    if (!Array.isArray(req.body) || !req.body.length) {
      return fail(res, 400, "No cups in request");
    }
    const docs = req.body.map((item) =>
      withTestMark(withOwner(req.user, withoutSource(item))),
    );
    if (docs.length === 1) {
      const saved = await new Cup(docs[0]).save();
      return created(res, withRole(saved, "owner"));
    }
    const saved = await Cup.insertMany(docs);
    return created(
      res,
      saved.map((doc) => withRole(doc, "owner")),
    );
  } catch (err) {
    return next(err);
  }
});

router.put("/:id/update", requireAuth, async (req, res, next) => {
  try {
    const cup = await requireCupAccess(req, res, req.params.id);
    if (!cup) return;

    const { update, error } = sanitizeUpdate(req.body, [
      "user_id",
      "members",
      ...SOURCE_FIELDS,
    ]);
    if (error) return fail(res, 400, error);
    // a whole list would undo what was added on another laptop
    if (changesAny(update, ["signees"])) {
      return fail(res, 400, "Change the boats one at a time");
    }
    if (!Object.keys(update).length) return mutated(res);
    const refused = await markUpdate(cup, update);
    if (refused) return fail(res, 400, refused);

    const result = await Cup.updateOne({ _id: cup._id }, update);
    if (result.matchedCount === 0) return fail(res, 404, "Not found");
    const name = updatedValue(update, "name");
    if (name !== undefined && name !== cup.name) await renameCup(cup._id, name);
    const isTest = updatedValue(update, "isTest");
    if (isTest !== undefined && isTest !== !!cup.isTest) {
      await markCompetitions(cup._id, isTest);
    }
    forgetRecords();
    return mutated(res);
  } catch (err) {
    return next(err);
  }
});

// ---- the cup's boats, one at a time; all answer with the new list ----
// (the records have the captains' names from it)

const EDITABLE = [
  "captain_name",
  "temp_captain_name",
  "crew",
  "locality",
  "starting_place",
];
function boatDetails(body) {
  const details = {};
  for (const field of EDITABLE) {
    if (body?.[field] !== undefined) details[field] = body[field];
  }
  return details;
}
const hasName = (name) => typeof name === "string" && !!name.trim();

router.post("/:id/boats", requireAuth, async (req, res, next) => {
  try {
    const cup = await requireCupAccess(req, res, req.params.id);
    if (!cup) return;
    const boat_number = Number(req.body?.boat_number);
    if (!Number.isInteger(boat_number) || boat_number < 1) {
      return fail(res, 400, "Invalid boat number");
    }
    const boat = { boat_number, ...boatDetails(req.body) };
    if (!hasName(boat.captain_name)) {
      return fail(res, 400, "captain_name is required");
    }

    const boats = await changeBoats(cup._id, (list) =>
      list.some((b) => sameNumber(b.boat_number, boat_number))
        ? null
        : [...list, boat],
    );
    if (!boats) return failTaken(res, boat_number);
    forgetRecords();
    return created(res, boats);
  } catch (err) {
    return next(err);
  }
});

router.put("/:id/boats/:number", requireAuth, async (req, res, next) => {
  try {
    const cup = await requireCupAccess(req, res, req.params.id);
    if (!cup) return;
    const details = boatDetails(req.body);
    if ("captain_name" in details && !hasName(details.captain_name)) {
      return fail(res, 400, "captain_name is required");
    }

    const isBoat = (b) => sameNumber(b.boat_number, req.params.number);
    const boats = await changeBoats(cup._id, (list) =>
      list.some(isBoat)
        ? list.map((b) => (isBoat(b) ? { ...b, ...details } : b))
        : null,
    );
    if (!boats) return fail(res, 404, "Not found");
    forgetRecords();
    return ok(res, { success: true, data: boats });
  } catch (err) {
    return next(err);
  }
});

router.delete("/:id/boats/:number", requireAuth, async (req, res, next) => {
  try {
    const cup = await requireCupAccess(req, res, req.params.id);
    if (!cup) return;
    // already deleted on another laptop: that's fine too
    const boats = await changeBoats(cup._id, (list) =>
      list.filter((b) => !sameNumber(b.boat_number, req.params.number)),
    );
    if (!boats) return fail(res, 404, "Not found");
    forgetRecords();
    return ok(res, { success: true, data: boats });
  } catch (err) {
    return next(err);
  }
});

addMemberRoutes(router, Cup, requireCupAccess);
addSourceRoute(router, Cup, requireCupAccess);

module.exports = router;
