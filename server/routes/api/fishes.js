// The biggest single fish of each boat and species in a competition.
const express = require("express");
const { readScope } = require("../../utils/readScope");
const { ok, fail } = require("../../utils/responses");
const { isDuplicateKeyError } = require("../../utils/boatNumbers");
const { cupIdOf } = require("../../utils/copies");
const { notifyChange } = require("../../utils/liveUpdates");
const { requireParentCompetitionAccess } = require("../../utils/ownership");
const { isLocked, failLocked } = require("../../utils/lock");
const { inTurn } = require("../../utils/inTurn");
const router = express.Router();
const Fish = require("../../models/Fish");
const Result = require("../../models/Result");
const { requireAuth, optionalAuth } = require("../../middleware/auth");

const FIELDS = ["competition_id", "cup_id", "boat_number", "fish_id"];

router.get("/", optionalAuth, async (req, res, next) => {
  try {
    const scope = await readScope(req, res, FIELDS);
    if (!scope) return;
    return ok(res, await Fish.find(scope.filter));
  } catch (err) {
    return next(err);
  }
});

/**
 * Save a boat's biggest fish of a species: { competition_id, boat_number,
 * fish_id, weight }. Replaces the earlier one. Answers the saved fish.
 */
router.put("/biggest", requireAuth, (req, res, next) => {
  const { competition_id, boat_number, fish_id, weight } = req.body || {};
  const grams = Number(weight);
  if (!Number.isInteger(grams) || grams <= 0) {
    return fail(res, 400, "Weights must be whole grams");
  }

  return inTurn(competition_id, async () => {
    const competition = await requireParentCompetitionAccess(
      req,
      res,
      competition_id,
    );
    if (!competition) return;
    const species = (competition.fishes || []).find(
      (f) => String(f.id) === String(fish_id),
    );
    if (!species) return fail(res, 400, `Unknown fish ${fish_id}`);
    const boat = await Result.findOne({
      competition_id: String(competition._id),
      boat_number: Number(boat_number),
    });
    if (!boat) return fail(res, 404, "Not found");

    const place = {
      competition_id: String(competition._id),
      boat_number: boat.boat_number,
      fish_id: species.id,
    };
    if (isLocked(competition)) {
      // it may have been saved before, and only the answer got lost
      const same = await Fish.findOne({ ...place, weight: grams });
      return same ? ok(res, same) : failLocked(res);
    }
    const save = () =>
      Fish.findOneAndUpdate(
        place,
        {
          $set: {
            name: species.name,
            captain_name: boat.captain_name,
            cup_id: cupIdOf(competition) ?? "-",
            weight: grams,
          },
        },
        { upsert: true, returnDocument: "after" },
      );
    // another server adding the same fish at once: the second one updates it
    const saved = await save().catch((err) => {
      if (isDuplicateKeyError(err)) return save();
      throw err;
    });
    notifyChange(competition._id);
    return ok(res, saved);
  }).catch(next);
});

module.exports = router;
