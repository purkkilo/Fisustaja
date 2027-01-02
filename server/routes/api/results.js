const express = require("express");
const { parseObjectId } = require("../../utils/query");
const { readScope } = require("../../utils/readScope");
const {
  sanitizeUpdate,
  updatedValue,
  changesAny,
  changesPartOf,
} = require("../../utils/updates");
const {
  takenBoatNumber,
  repeatedBoatNumber,
  isDuplicateKeyError,
  failTaken,
} = require("../../utils/boatNumbers");
const { ok, created, mutated, fail } = require("../../utils/responses");
const { resultsFor } = require("../../utils/crew");
const { cupIdOf, renameBoat } = require("../../utils/copies");
const { BOAT_FIELDS, addToCup } = require("../../utils/cupBoats");
const { importBoats } = require("../../utils/importBoats");
const { answerVisitors } = require("../../utils/publicCompetition");
const { inTurn } = require("../../utils/inTurn");
const { detailsOf, detailsError, sameDetails } = require("../../utils/signing");
const { notifyChange } = require("../../utils/liveUpdates");
const { namePatterns, searchByName } = require("../../utils/nameSearch");
const { requireParentCompetitionAccess } = require("../../utils/ownership");
const {
  isLocked,
  failLocked,
  requireOpenCompetition,
} = require("../../utils/lock");
const router = express.Router();
const Result = require("../../models/Result");
const Fish = require("../../models/Fish");
const { SCORE_FIELDS } = require("../../utils/scoring");
const { catchOf } = require("../../utils/weighing");
const { recomputeCompetition } = require("../../utils/recompute");
const { requireAuth, optionalAuth } = require("../../middleware/auth");

const FIELDS = ["competition_id", "cup_id", "boat_number"];
// the scores are calculated by the server (utils/scoring.js)
const PROTECTED = ["competition_id", "cup_id", ...SCORE_FIELDS];
const SIGNED_ELSEWHERE = "signed-elsewhere";
// what the points and the race-day status are calculated from
const SCORED_BY = ["fishes", "returned"];

/** The result, or null after sending the response. */
async function requireResult(res, id) {
  const oid = parseObjectId(id);
  if (!oid) {
    fail(res, 400, "Invalid id");
    return null;
  }
  const result = await Result.findById(oid);
  if (!result) {
    fail(res, 404, "Not found");
    return null;
  }
  return result;
}

/**
 * Checks the catch in a sanitized update like a weighing's: one that can't be
 * read would stop the competition's scoring and the public records.
 * @returns {string | undefined} why it can't be saved
 */
function checkCatch(update, competition) {
  if (changesPartOf(update, "fishes")) return "Send the whole catch";
  if (update.$set?.fishes === undefined) return undefined;
  const { fishes, error } = catchOf(update.$set.fishes, competition);
  update.$set.fishes = fishes;
  return error;
}

/** Answers a boat number clash with a 409, passes other errors on. */
const failOrNext = (res, next) => (err) =>
  isDuplicateKeyError(err)
    ? failTaken(res, err.keyValue?.boat_number)
    : next(err);

router.get(
  "/",
  optionalAuth,
  answerVisitors("results", "competition_id"),
  async (req, res, next) => {
    try {
      const scope = await readScope(req, res, FIELDS);
      if (!scope) return;
      const { filter, owns } = scope;

      if (req.query._id !== undefined) {
        const id = parseObjectId(req.query._id);
        if (!id) return fail(res, 400, "Invalid id");
        const doc = await Result.findOne({ ...filter, _id: id });
        if (!doc) return fail(res, 404, "Not found");
        return ok(res, resultsFor([doc], owns)[0]);
      }
      return ok(res, resultsFor(await Result.find(filter), owns));
    } catch (err) {
      return next(err);
    }
  },
);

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

/** Sign boats in, all of them to the same competition. */
router.post("/", requireAuth, (req, res, next) => {
  if (!Array.isArray(req.body) || !req.body.length) {
    return fail(res, 400, "No results in request");
  }
  const competitionId = req.body[0]?.competition_id;
  if (req.body.some((item) => item?.competition_id !== competitionId)) {
    return fail(res, 400, "Sign boats in to one competition at a time");
  }

  return inTurn(competitionId, async () => {
    const competition = await requireOpenCompetition(req, res, competitionId);
    if (!competition) return;

    const numbers = req.body.map((item) => item.boat_number);
    const taken =
      repeatedBoatNumber(numbers) ??
      (await takenBoatNumber(competitionId, numbers));
    if (taken !== null) return failTaken(res, taken);

    const catches = req.body.map((item) =>
      catchOf(item.fishes ?? [], competition),
    );
    const wrong = catches.find(({ error }) => error);
    if (wrong) return fail(res, 400, wrong.error);

    const items = req.body.map((item, i) => {
      const boat = {
        ...item,
        fishes: catches[i].fishes,
        competition_id: String(competition._id),
        cup_id: cupIdOf(competition) ?? undefined,
      };
      for (const field of SCORE_FIELDS) delete boat[field];
      return boat;
    });
    const saved =
      items.length === 1
        ? await new Result(items[0]).save()
        : await Result.insertMany(items);
    await addToCup(competition, items);
    await recomputeCompetition(competition);
    return created(res, saved);
  }).catch(failOrNext(res, next));
});

/**
 * Import boats from a file, also finished results: { competition_id, boats:
 * [{ details, returned, fishes: [{ id, weights }], biggest: [{ id, weights }]
 * }] }. A boat that has signed in but isn't weighed gets its catch; all of
 * them are saved or none. Answers { success, data: { added, weighed } }.
 */
router.post("/import", requireAuth, (req, res, next) => {
  const { competition_id, boats } = req.body || {};
  if (!Array.isArray(boats) || !boats.length) {
    return fail(res, 400, "No results in request");
  }
  return inTurn(competition_id, async () => {
    const competition = await requireOpenCompetition(req, res, competition_id);
    if (!competition) return;
    const { error, taken, ...counts } = await importBoats(competition, boats);
    if (error) return fail(res, 400, error);
    if (taken !== undefined) return failTaken(res, taken);
    return created(res, counts);
  }).catch(failOrNext(res, next));
});

router.put("/:id/update", requireAuth, async (req, res, next) => {
  try {
    const found = await requireResult(res, req.params.id);
    if (!found) return;
    // Moving a row to another competition isn't an update
    const { update, error } = sanitizeUpdate(req.body, PROTECTED);

    return await inTurn(found.competition_id, async () => {
      const competition = await requireOpenCompetition(
        req,
        res,
        found.competition_id,
      );
      if (!competition) return;
      const wrong = error ?? checkCatch(update, competition);
      if (wrong) return fail(res, 400, wrong);
      if (!Object.keys(update).length) return mutated(res);

      const boatNumber = updatedValue(update, "boat_number");
      const taken = await takenBoatNumber(
        found.competition_id,
        [boatNumber],
        found._id,
      );
      if (taken !== null) return failTaken(res, taken);

      const { matchedCount } = await Result.updateOne(
        { _id: found._id },
        update,
      );
      if (!matchedCount) return fail(res, 404, "Not found");
      await renameBoat(found, {
        boat_number: boatNumber,
        captain_name: updatedValue(update, "captain_name"),
      });
      if (changesAny(update, BOAT_FIELDS)) {
        const boat = {};
        for (const field of BOAT_FIELDS) {
          boat[field] = updatedValue(update, field) ?? found[field];
        }
        await addToCup(competition, [boat]);
      }
      if (changesAny(update, SCORED_BY)) {
        await recomputeCompetition(competition);
      } else {
        notifyChange(found.competition_id);
      }
      return mutated(res);
    });
  } catch (err) {
    return failOrNext(res, next)(err);
  }
});

/** The same change to many boats of one competition ("all returned"). */
router.put("/update-many", requireAuth, async (req, res, next) => {
  try {
    const ids = req.body?.ids;
    if (!Array.isArray(ids) || !ids.length) {
      return fail(res, 400, "No results in request");
    }
    const objectIds = ids.map(parseObjectId);
    if (objectIds.includes(null)) return fail(res, 400, "Invalid id");

    const { update, error } = sanitizeUpdate(req.body.valueToSet, PROTECTED);
    if (error) return fail(res, 400, error);
    if (changesAny(update, ["boat_number"])) {
      return fail(res, 400, "Change boat numbers one at a time");
    }

    const found = await Result.find({ _id: { $in: objectIds } });
    if (found.length < new Set(ids.map(String)).size) {
      return fail(res, 404, "Not found");
    }
    const competitionId = found[0].competition_id;
    if (found.some((r) => r.competition_id !== competitionId)) {
      return fail(res, 400, "Change one competition at a time");
    }

    return await inTurn(competitionId, async () => {
      const competition = await requireOpenCompetition(req, res, competitionId);
      if (!competition) return;
      const wrong = checkCatch(update, competition);
      if (wrong) return fail(res, 400, wrong);
      if (Object.keys(update).length) {
        await Result.updateMany({ _id: { $in: objectIds } }, update);
        await recomputeCompetition(competition);
      }
      return mutated(res);
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * Save a boat's signing details, a new boat's or changed ones:
 * { competition_id, create, details, expected }. The page makes up a new
 * boat's id, so sending the same boat again after a lost answer changes
 * nothing.
 *
 * `create`: the boat may not be saved yet. `expected` lists the details the
 * sender knows about: newer ones from another laptop aren't replaced, the
 * answer is a 409 with the code "signed-elsewhere" and the saved result. A
 * number that another boat has is a 409 with that boat as the result.
 *
 * In a finished competition only the details that are already saved are
 * accepted. Answers { success, result }.
 */
router.put("/:id/sign", requireAuth, async (req, res, next) => {
  try {
    const id = parseObjectId(req.params.id);
    if (!id) return fail(res, 400, "Invalid id");
    const { competition_id, create, expected } = req.body || {};
    const details = detailsOf(req.body?.details);
    const error = detailsError(details);
    if (error) return fail(res, 400, error);

    const found = await Result.findById(id);
    if (!found && !create) return fail(res, 404, "Not found");
    const competitionId = found?.competition_id ?? competition_id;

    return await inTurn(competitionId, async () => {
      const competition = await requireParentCompetitionAccess(
        req,
        res,
        competitionId,
      );
      if (!competition) return;
      // what is saved now, not before waiting for this turn
      const saved = await Result.findById(id);
      if (saved && sameDetails(saved, details)) {
        return ok(res, { success: true, result: saved });
      }
      if (isLocked(competition)) return failLocked(res);
      if (!saved && !create) return fail(res, 404, "Not found");
      const known = Array.isArray(expected) ? expected : [];
      if (saved && !known.some((boat) => sameDetails(saved, boat))) {
        return res.status(409).json({
          success: false,
          error: "The boat has been changed elsewhere",
          code: SIGNED_ELSEWHERE,
          result: saved,
        });
      }
      const holder = await Result.findOne({
        competition_id: String(competition._id),
        boat_number: details.boat_number,
        _id: { $ne: id },
      });
      if (holder) return failTaken(res, details.boat_number, holder);

      if (saved) {
        await Result.updateOne({ _id: id }, { $set: details });
        await renameBoat(saved, details);
      } else {
        await new Result({
          ...details,
          _id: String(id),
          competition_id: String(competition._id),
          cup_id: cupIdOf(competition) ?? undefined,
          fishes: [],
          returned: false,
        }).save();
      }
      await addToCup(competition, [details]);
      // a new boat can change the competition's status
      if (saved) notifyChange(competitionId);
      else await recomputeCompetition(competition);
      return ok(res, { success: true, result: await Result.findById(id) });
    });
  } catch (err) {
    return failOrNext(res, next)(err);
  }
});

const WEIGHED_ELSEWHERE = "weighed-elsewhere";
const MAX_WAIT_MS = 24 * 60 * 60 * 1000;

/**
 * The catch and return a weighing saves.
 * @returns {{ changes?: object, error?: string }}
 */
function weighing(body, competition, weighedAt) {
  if (body.returned === false) {
    return { changes: { returned: false, fishes: [], weighed_at: null } };
  }
  const { fishes, error } = catchOf(body.fishes, competition);
  if (error) return { error };
  // a weighing that waited for the connection was made that much earlier
  const waited = Math.min(Math.max(Number(body.waited) || 0, 0), MAX_WAIT_MS);
  return {
    changes: {
      returned: true,
      fishes,
      weighed_at: weighedAt || new Date(Date.now() - waited),
    },
  };
}

/** A boat's weighing as text, to compare two of them. */
const weighingKey = ({ returned, fishes }) =>
  returned === false
    ? "on water"
    : (fishes || [])
        .filter((f) => Number(f?.weights) > 0)
        .map((f) => `${f.id}:${Number(f.weights)}`)
        .sort()
        .join(" ");

/**
 * May a weighing replace what is saved? Not when another laptop has weighed
 * the boat after the sender last saw it: `expected` lists the weighings the
 * sender knows about. A boat only marked as returned hasn't been weighed.
 */
function replaces(saved, changes, expected) {
  const now = weighingKey({
    returned: !!saved.returned,
    fishes: saved.fishes,
  });
  const onlyReturned = saved.returned && !saved.weighed_at && now === "";
  return (
    onlyReturned ||
    [changes, ...expected].some((known) => weighingKey(known || {}) === now)
  );
}

/**
 * Record a boat's weighing: { fishes: [{ id, weights }] } with the grams
 * per species, or { returned: false } to put the boat back on the water.
 * The server sets the weigh-in time (kept when a catch is corrected),
 * calculates the points and placements and updates the competition's
 * status. Sending the same weighing again changes nothing.
 *
 * With `expected`, a list of the weighings the sender knows about, a newer
 * one from another laptop isn't replaced: the answer is a 409 with the code
 * "weighed-elsewhere" and the saved result. `waited` is how many ms ago the
 * boat was weighed, when there was no connection.
 *
 * In a finished competition only the weighing that is already saved is
 * accepted; others are a 409 with the code "competition-locked".
 * Answers { success, result, status }.
 */
router.put("/:id/weigh", requireAuth, async (req, res, next) => {
  try {
    const found = await requireResult(res, req.params.id);
    if (!found) return;

    return await inTurn(found.competition_id, async () => {
      const competition = await requireParentCompetitionAccess(
        req,
        res,
        found.competition_id,
      );
      if (!competition) return;
      const { changes, error } = weighing(
        req.body || {},
        competition,
        found.weighed_at,
      );
      if (error) return fail(res, 400, error);
      if (isLocked(competition)) {
        // it may have been saved before, and only the answer got lost
        const saved = await Result.findById(found._id);
        return saved && weighingKey(saved) === weighingKey(changes)
          ? ok(res, { success: true, result: saved, status: "final" })
          : failLocked(res);
      }
      if (Array.isArray(req.body.expected)) {
        // what is saved now, not before waiting for this turn
        const saved = await Result.findById(found._id);
        if (saved && !replaces(saved, changes, req.body.expected)) {
          return res.status(409).json({
            success: false,
            error: "The boat has been weighed elsewhere",
            code: WEIGHED_ELSEWHERE,
            result: saved,
          });
        }
      }

      await Result.updateOne({ _id: found._id }, { $set: changes });
      const { status, results } = await recomputeCompetition(competition);
      const result = results.find((r) => String(r._id) === String(found._id));
      if (!result) return fail(res, 404, "Not found"); // deleted meanwhile
      return ok(res, { success: true, result, status });
    });
  } catch (err) {
    return next(err);
  }
});

router.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const found = await requireResult(res, req.params.id);
    if (!found) return;

    return await inTurn(found.competition_id, async () => {
      const competition = await requireOpenCompetition(
        req,
        res,
        found.competition_id,
      );
      if (!competition) return;
      const { deletedCount } = await Result.deleteOne({ _id: found._id });
      if (!deletedCount) return fail(res, 404, "Not found");
      // its biggest fishes too: the next boat may get the same number
      await Fish.deleteMany({
        competition_id: found.competition_id,
        boat_number: found.boat_number,
      });
      await recomputeCompetition(competition);
      return mutated(res);
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
