const express = require("express");
const { pickQuery, parseObjectId } = require("../../utils/query");
const { publicScope, userScope } = require("../../utils/publicScope");
const { sanitizeUpdate, updatedValue } = require("../../utils/updates");
const {
  boatNumberTaken,
  duplicateInBatch,
  isDuplicateKeyError,
  failTaken,
} = require("../../utils/boatNumbers");
const { ok, created, mutated, fail } = require("../../utils/responses");
const { resultsFor } = require("../../utils/crew");
const { namePatterns, searchByName } = require("../../utils/nameSearch");
const { requireParentCompetitionAccess } = require("../../utils/ownership");
const router = express.Router();
const Result = require("../../models/Result");
const Competition = require("../../models/Competition");
const { SCORE_FIELDS } = require("../../utils/scoring");
const { recomputeCompetition } = require("../../utils/recompute");
const { requireAuth, optionalAuth } = require("../../middleware/auth");

// the scores are calculated by the server (utils/scoring.js)
const PROTECTED = ["competition_id", "cup_id", ...SCORE_FIELDS];

/** A result as the client may save it: without the server's scores. */
function withoutScores(item) {
  const copy = { ...item };
  for (const field of SCORE_FIELDS) delete copy[field];
  return copy;
}

/** Recalculate each competition once. */
async function recomputeAll(competitionIds) {
  for (const id of new Set(competitionIds.map(String))) {
    await recomputeCompetition(id);
  }
}
const FIELDS = ["competition_id", "cup_id", "boat_number"];

async function loadResult(id) {
  const oid = parseObjectId(id);
  if (!oid) return { error: "invalid" };
  const result = await Result.findById(oid);
  if (!result) return { error: "missing" };
  return { result };
}

async function requireResultAccess(req, res, id) {
  const loaded = await loadResult(id);
  if (loaded.error === "invalid") {
    fail(res, 400, "Invalid id");
    return null;
  }
  if (loaded.error === "missing") {
    fail(res, 404, "Not found");
    return null;
  }
  const competition = await requireParentCompetitionAccess(
    req,
    res,
    loaded.result.competition_id,
  );
  if (!competition) return null;
  return loaded.result;
}

router.get("/", optionalAuth, async (req, res, next) => {
  try {
    const filter = pickQuery(req.query, FIELDS);
    if (!req.user) {
      if (req.query.isPublic !== "true") {
        return fail(res, 401, "Unauthorized access");
      }
      const scope = await publicScope(filter);
      if (!scope) return fail(res, 404, "Not found");
      Object.assign(filter, scope);
    } else {
      // Own competitions and public ones (admins: everything)
      Object.assign(filter, await userScope(req.user, filter));
    }

    if (req.query._id !== undefined) {
      const id = parseObjectId(req.query._id);
      if (!id) return fail(res, 400, "Invalid id");
      const doc = await Result.findOne({ ...filter, _id: id });
      if (!doc) return fail(res, 404, "Not found");
      return ok(res, (await resultsFor(req.user, [doc]))[0]);
    }
    return ok(res, await resultsFor(req.user, await Result.find(filter)));
  } catch (err) {
    return next(err);
  }
});

/**
 * Public results of everyone with the name, for all visitors:
 * { total, results }. Only public competitions, also when logged in.
 */
router.get("/by-name", async (req, res, next) => {
  try {
    const patterns = namePatterns(req.query.name);
    if (!patterns) return fail(res, 400, "Give at least three letters");
    return ok(res, await searchByName(patterns));
  } catch (err) {
    return next(err);
  }
});

router.post("/", requireAuth, async (req, res, next) => {
  try {
    if (!Array.isArray(req.body) || !req.body.length) {
      return fail(res, 400, "No results in request");
    }

    for (const item of req.body) {
      const parent = await requireParentCompetitionAccess(
        req,
        res,
        item.competition_id,
      );
      if (!parent) return;
    }

    const twice = duplicateInBatch(req.body);
    if (twice !== null) return failTaken(res, twice);
    for (const item of req.body) {
      if (await boatNumberTaken(item.competition_id, item.boat_number)) {
        return failTaken(res, item.boat_number);
      }
    }

    const items = req.body.map(withoutScores);
    const saved =
      items.length === 1
        ? await new Result(items[0]).save()
        : await Result.insertMany(items);
    await recomputeAll(items.map((i) => i.competition_id));
    return created(res, saved);
  } catch (err) {
    if (isDuplicateKeyError(err))
      return failTaken(res, err.keyValue?.boat_number);
    return next(err);
  }
});

router.put("/:id/update", requireAuth, async (req, res, next) => {
  try {
    const result = await requireResultAccess(req, res, req.params.id);
    if (!result) return;

    // Moving a row to another competition isn't an update; use replace
    const { update, error } = sanitizeUpdate(req.body, PROTECTED);
    if (error) return fail(res, 400, error);
    if (!Object.keys(update).length) return mutated(res);

    const boatNumber = updatedValue(update, "boat_number");
    if (await boatNumberTaken(result.competition_id, boatNumber, result._id)) {
      return failTaken(res, boatNumber);
    }

    const updateResult = await Result.updateOne({ _id: result._id }, update);
    if (updateResult.matchedCount === 0) return fail(res, 404, "Not found");
    await recomputeCompetition(result.competition_id);
    return mutated(res);
  } catch (err) {
    if (isDuplicateKeyError(err))
      return failTaken(res, err.keyValue?.boat_number);
    return next(err);
  }
});

router.put("/update-many", requireAuth, async (req, res, next) => {
  try {
    const ids = req.body?.ids;
    if (!Array.isArray(ids) || !ids.length) {
      return fail(res, 400, "No results in request");
    }

    const { update, error } = sanitizeUpdate(req.body.valueToSet, PROTECTED);
    if (error) return fail(res, 400, error);
    const boatNumber = updatedValue(update, "boat_number");
    // one number for many boats would sign the same number in twice
    if (boatNumber !== undefined && ids.length > 1) {
      return failTaken(res, boatNumber);
    }

    const found = [];
    for (const id of ids) {
      const result = await requireResultAccess(req, res, id);
      if (!result) return;
      found.push(result);
    }
    const objectIds = found.map((r) => r._id);

    if (await boatNumberTaken(found[0].competition_id, boatNumber, objectIds)) {
      return failTaken(res, boatNumber);
    }

    if (Object.keys(update).length) {
      await Result.updateMany({ _id: { $in: objectIds } }, update);
      await recomputeAll(found.map((r) => r.competition_id));
    }
    return mutated(res);
  } catch (err) {
    if (isDuplicateKeyError(err))
      return failTaken(res, err.keyValue?.boat_number);
    return next(err);
  }
});

router.put("/:id/replace", requireAuth, async (req, res, next) => {
  try {
    const result = await requireResultAccess(req, res, req.params.id);
    if (!result) return;

    const competitionId = req.body.competition_id || result.competition_id;
    const parent = await requireParentCompetitionAccess(
      req,
      res,
      competitionId,
    );
    if (!parent) return;

    const replacement = withoutScores(req.body);
    delete replacement._id;
    replacement.competition_id = competitionId;

    if (
      await boatNumberTaken(competitionId, replacement.boat_number, result._id)
    ) {
      return failTaken(res, replacement.boat_number);
    }

    const updateResult = await Result.replaceOne(
      { _id: result._id },
      replacement,
    );
    if (updateResult.matchedCount === 0) return fail(res, 404, "Not found");
    await recomputeAll([result.competition_id, competitionId]);
    return mutated(res);
  } catch (err) {
    if (isDuplicateKeyError(err))
      return failTaken(res, err.keyValue?.boat_number);
    return next(err);
  }
});

router.put("/replace-many", requireAuth, async (req, res, next) => {
  try {
    if (!Array.isArray(req.body) || !req.body.length) {
      return fail(res, 400, "No results in request");
    }

    const ops = [];
    const ids = [];
    const checks = [];
    for (const item of req.body) {
      const existing = await requireResultAccess(req, res, item._id);
      if (!existing) return;
      const competitionId = item.competition_id || existing.competition_id;
      const parent = await requireParentCompetitionAccess(
        req,
        res,
        competitionId,
      );
      if (!parent) return;
      const replacement = withoutScores(item);
      delete replacement._id;
      replacement.competition_id = competitionId;
      ops.push({
        replaceOne: {
          filter: { _id: existing._id },
          replacement,
        },
      });
      ids.push(existing._id);
      checks.push(replacement);
    }

    const twice = duplicateInBatch(checks);
    if (twice !== null) return failTaken(res, twice);
    for (const item of checks) {
      if (await boatNumberTaken(item.competition_id, item.boat_number, ids)) {
        return failTaken(res, item.boat_number);
      }
    }

    await Result.bulkWrite(ops);
    await recomputeAll(checks.map((c) => c.competition_id));
    return mutated(res);
  } catch (err) {
    if (isDuplicateKeyError(err))
      return failTaken(res, err.keyValue?.boat_number);
    return next(err);
  }
});

/**
 * Record a boat's weighing: { fishes: [{ id, weights }] } with the grams
 * per species, or { returned: false } to put the boat back on the water.
 * The server sets the weigh-in time (kept when a catch is corrected),
 * calculates the points and placements and updates the competition's
 * status. Sending the same weighing again changes nothing.
 * Answers { success, result, status }.
 */
router.put("/:id/weigh", requireAuth, async (req, res, next) => {
  try {
    const result = await requireResultAccess(req, res, req.params.id);
    if (!result) return;
    const competition = await Competition.findById(
      parseObjectId(result.competition_id),
    );
    if (!competition) return fail(res, 404, "Not found");

    const body = req.body || {};
    let changes;
    if (body.returned === false) {
      changes = { returned: false, fishes: [], weighed_at: null };
    } else {
      if (!Array.isArray(body.fishes)) {
        return fail(res, 400, "fishes must be a list");
      }
      const species = new Map(
        (competition.fishes || []).map((f) => [String(f.id), f.id]),
      );
      const fishes = [];
      const seen = new Set();
      for (const fish of body.fishes) {
        const key = String(fish?.id);
        const weights = Number(fish?.weights);
        if (!species.has(key)) return fail(res, 400, `Unknown fish ${key}`);
        if (seen.has(key)) return fail(res, 400, `Fish ${key} listed twice`);
        if (!Number.isInteger(weights) || weights < 0) {
          return fail(res, 400, "Weights must be whole grams");
        }
        seen.add(key);
        if (weights > 0) fishes.push({ id: species.get(key), weights });
      }
      changes = {
        returned: true,
        fishes,
        weighed_at: result.weighed_at || new Date(),
      };
    }

    await Result.updateOne({ _id: result._id }, { $set: changes });
    const { status } = await recomputeCompetition(competition);
    const saved = await Result.findById(result._id);
    return ok(res, { success: true, result: saved, status });
  } catch (err) {
    return next(err);
  }
});

router.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const result = await requireResultAccess(req, res, req.params.id);
    if (!result) return;

    const deleteResult = await Result.deleteOne({ _id: result._id });
    if (deleteResult.deletedCount === 0) return fail(res, 404, "Not found");
    await recomputeCompetition(result.competition_id);
    return mutated(res);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
