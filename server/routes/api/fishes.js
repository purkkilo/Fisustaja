// The biggest single fish of each boat and species in a competition.
const express = require("express");
const { readScope } = require("../../utils/readScope");
const { ok, fail } = require("../../utils/responses");
const { saveBiggest } = require("../../utils/biggestFish");
const { notifyChange } = require("../../utils/liveUpdates");
const { requireParentCompetitionAccess } = require("../../utils/ownership");
const { isLocked, failLocked } = require("../../utils/lock");
const { answerVisitors } = require("../../utils/publicCompetition");
const { inTurn } = require("../../utils/inTurn");
const { MAX_GRAMS, TOO_HEAVY } = require("../../utils/weighing");
const router = express.Router();
const Fish = require("../../models/Fish");
const Result = require("../../models/Result");
const { requireAuth, optionalAuth } = require("../../middleware/auth");

const FIELDS = ["competition_id", "cup_id", "boat_number", "fish_id"];

router.get(
  "/",
  optionalAuth,
  answerVisitors("fishes", "competition_id"),
  async (req, res, next) => {
    try {
      const scope = await readScope(req, res, FIELDS);
      if (!scope) return;
      return ok(res, await Fish.find(scope.filter));
    } catch (err) {
      return next(err);
    }
  },
);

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
  if (grams > MAX_GRAMS) return fail(res, 400, TOO_HEAVY);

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

    if (isLocked(competition)) {
      // it may have been saved before, and only the answer got lost
      const same = await Fish.findOne({
        competition_id: String(competition._id),
        boat_number: boat.boat_number,
        fish_id: species.id,
        weight: grams,
      });
      return same ? ok(res, same) : failLocked(res);
    }
    const saved = await saveBiggest(competition, boat, species, grams);
    notifyChange(competition._id);
    return ok(res, saved);
  }).catch(next);
});

module.exports = router;
