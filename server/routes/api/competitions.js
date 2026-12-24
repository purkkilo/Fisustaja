const express = require("express");
const { pickQuery, parseObjectId, parseBoolean } = require("../../utils/query");
const { ok, created, mutated, fail } = require("../../utils/responses");
const { sanitizeUpdate, updatedValue } = require("../../utils/updates");
const {
  isAdmin,
  canAccess,
  loadCompetition,
  scopeOwnerFilter,
  requireCompetitionAccess,
  checkCupLink,
  withOwner,
} = require("../../utils/ownership");
const router = express.Router();
const Competition = require("../../models/Competition");
const Result = require("../../models/Result");
const Fish = require("../../models/Fish");
const { recomputeCompetition } = require("../../utils/recompute");
const {
  listen,
  notifyChange,
  dropPublicListeners,
} = require("../../utils/liveUpdates");
const { statusFromBoats } = require("../../utils/scoring");
const {
  requireAuth,
  optionalAuth,
  requireAuthUnlessPublic,
} = require("../../middleware/auth");

const FIELDS = ["cup_id", "user_id", "status"];
// the server sets these (utils/recompute.js); "final" via PUT /:id/finish
const SERVER_OWNED = ["status", "state", "isFinished"];

function withoutServerOwned(item) {
  const copy = { ...item };
  for (const field of SERVER_OWNED) delete copy[field];
  return copy;
}

router.get("/", requireAuthUnlessPublic, async (req, res, next) => {
  try {
    const isPublic = parseBoolean(req.query.isPublic);
    const visibility = isPublic === undefined ? {} : { isPublic };

    if (req.query._id !== undefined) {
      const id = parseObjectId(req.query._id);
      if (!id) return fail(res, 400, "Invalid id");
      const filter = { _id: id, ...visibility };
      if (isPublic !== true && req.user && !isAdmin(req.user)) {
        scopeOwnerFilter(req, filter);
      }
      const doc = await Competition.findOne(filter);
      if (!doc) return fail(res, 404, "Not found");
      return ok(res, doc);
    }

    const filter = { ...pickQuery(req.query, FIELDS), ...visibility };
    if (isPublic !== true && req.user && !isAdmin(req.user)) {
      scopeOwnerFilter(req, filter);
    }
    return ok(res, await Competition.find(filter));
  } catch (err) {
    return next(err);
  }
});

/**
 * Server-Sent Events: "change" whenever the competition, its results or its
 * fish change. For its organizer, and for everyone when it is public.
 */
router.get("/:id/events", optionalAuth, async (req, res, next) => {
  try {
    const { competition, error } = await loadCompetition(req.params.id);
    if (error === "invalid") return fail(res, 400, "Invalid id");
    const own = !!competition && canAccess(req.user, competition);
    // someone else's private competition looks the same as a missing one
    if (!own && !competition?.isPublic) return fail(res, 404, "Not found");
    if (!listen(competition._id, res, { publicOnly: !own })) {
      return fail(res, 503, "Too many listeners");
    }
  } catch (err) {
    return next(err);
  }
});

router.post("/", requireAuth, async (req, res, next) => {
  try {
    if (!Array.isArray(req.body) || !req.body.length) {
      return fail(res, 400, "No competitions in request");
    }
    for (const item of req.body) {
      if (!(await checkCupLink(req, res, item?.cup_id))) return;
    }
    const docs = req.body.map((item) => ({
      ...withOwner(req.user, withoutServerOwned(item)),
      status: "draft",
    }));
    if (docs.length === 1) {
      const saved = await new Competition(docs[0]).save();
      return created(res, saved);
    }
    const saved = await Competition.insertMany(docs);
    return created(res, saved);
  } catch (err) {
    return next(err);
  }
});

router.put("/:id/update", requireAuth, async (req, res, next) => {
  try {
    const competition = await requireCompetitionAccess(req, res, req.params.id);
    if (!competition) return;

    const { update, error } = sanitizeUpdate(req.body, [
      "user_id",
      ...SERVER_OWNED,
    ]);
    if (error) return fail(res, 400, error);
    if (!(await checkCupLink(req, res, updatedValue(req.body, "cup_id"))))
      return;
    if (!Object.keys(update).length) return mutated(res);

    const result = await Competition.updateOne(
      { _id: competition._id },
      update,
    );
    if (result.matchedCount === 0) return fail(res, 404, "Not found");
    // fish multipliers or cup points may have changed
    await recomputeCompetition(competition._id);
    if (updatedValue(req.body, "isPublic") === false) {
      dropPublicListeners(competition._id);
    }
    return mutated(res);
  } catch (err) {
    return next(err);
  }
});

router.put("/:id/replace", requireAuth, async (req, res, next) => {
  try {
    const competition = await requireCompetitionAccess(req, res, req.params.id);
    if (!competition) return;

    if (!(await checkCupLink(req, res, req.body?.cup_id))) return;
    const replacement = withOwner(req.user, withoutServerOwned(req.body));
    // Keep original owner unless admin is replacing (still force session user per plan)
    delete replacement._id;
    replacement.user_id = competition.user_id;
    replacement.status = competition.status;

    const result = await Competition.replaceOne(
      { _id: competition._id },
      replacement,
    );
    if (result.matchedCount === 0) return fail(res, 404, "Not found");
    await recomputeCompetition(competition._id);
    if (!replacement.isPublic) dropPublicListeners(competition._id);
    return mutated(res);
  } catch (err) {
    return next(err);
  }
});

router.put("/replace-many", requireAuth, async (req, res, next) => {
  try {
    if (!Array.isArray(req.body) || !req.body.length) {
      return fail(res, 400, "No competitions in request");
    }

    const ops = [];
    for (const item of req.body) {
      const competition = await requireCompetitionAccess(req, res, item._id);
      if (!competition) return;
      if (!(await checkCupLink(req, res, item.cup_id))) return;
      const replacement = withoutServerOwned(item);
      delete replacement._id;
      replacement.user_id = competition.user_id;
      replacement.status = competition.status;
      ops.push({
        replaceOne: {
          filter: { _id: competition._id },
          replacement,
        },
      });
    }

    await Competition.bulkWrite(ops);
    for (const { replaceOne } of ops) {
      await recomputeCompetition(replaceOne.filter._id);
      if (!replaceOne.replacement.isPublic) {
        dropPublicListeners(replaceOne.filter._id);
      }
    }
    return mutated(res);
  } catch (err) {
    return next(err);
  }
});

/**
 * Finish the competition ({ final: true }) or open it again ({ final:
 * false }, the status then follows the boats). Answers { success, status }.
 */
router.put("/:id/finish", requireAuth, async (req, res, next) => {
  try {
    const competition = await requireCompetitionAccess(req, res, req.params.id);
    if (!competition) return;
    if (typeof req.body?.final !== "boolean") {
      return fail(res, 400, "final must be true or false");
    }
    const results = await Result.find({
      competition_id: String(competition._id),
    }).lean();
    const status = req.body.final ? "final" : statusFromBoats(results);
    await Competition.updateOne(
      { _id: competition._id },
      { $set: { status }, $unset: { state: "", isFinished: "" } },
    );
    notifyChange(competition._id);
    return ok(res, { success: true, status });
  } catch (err) {
    return next(err);
  }
});

router.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const competition = await requireCompetitionAccess(req, res, req.params.id);
    if (!competition) return;

    const competitionId = String(competition._id);
    await Promise.all([
      Result.deleteMany({ competition_id: competitionId }),
      Fish.deleteMany({ competition_id: competitionId }),
    ]);
    const result = await Competition.deleteOne({ _id: competition._id });
    if (result.deletedCount === 0) return fail(res, 404, "Not found");
    notifyChange(competitionId);
    return mutated(res);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
