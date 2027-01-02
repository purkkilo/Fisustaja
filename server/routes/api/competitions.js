const express = require("express");
const { pickQuery, parseObjectId, parseBoolean } = require("../../utils/query");
const { ok, created, mutated, fail } = require("../../utils/responses");
const {
  sanitizeUpdate,
  updatedValue,
  changesAny,
} = require("../../utils/updates");
const {
  accessOf,
  limitTo,
  loadCompetition,
  roleInCompetition,
  requireCompetitionAccess,
  requireCupLink,
  requireCupChange,
  withOwner,
  withRole,
} = require("../../utils/ownership");
const { addMemberRoutes } = require("../../utils/members");
const { SOURCE_FIELDS, addSourceRoute } = require("../../utils/source");
const router = express.Router();
const Competition = require("../../models/Competition");
const Result = require("../../models/Result");
const Fish = require("../../models/Fish");
const { recomputeCompetition } = require("../../utils/recompute");
const { cupIdOf, moveToCup } = require("../../utils/copies");
const { addToCup } = require("../../utils/cupBoats");
const { withWinners } = require("../../utils/winners");
const { withTestMark, inTestCup, markUpdate } = require("../../utils/testMark");
const { isLocked, failLocked } = require("../../utils/lock");
const { speciesError, speciesUpdateError } = require("../../utils/species");
const { forgetRecords } = require("../../utils/records");
const { answerVisitors } = require("../../utils/publicCompetition");
const { inTurn } = require("../../utils/inTurn");
const {
  listen,
  versionOf,
  markChanged,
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
// what the lists show (?brief=true): the species and the cup's points, which
// they don't, are most of a competition
const BRIEF =
  "name locality start_date end_date start_time end_time status cup_id " +
  "cup_name isCupCompetition isTeamCompetition isPublic isTest " +
  "source_url source_note user_id members";
// the server sets these (utils/recompute.js); "final" via PUT /:id/finish and
// the source via PUT /:id/source
const SERVER_OWNED = ["status", "state", "isFinished", ...SOURCE_FIELDS];
// what the points are calculated from, besides the boats
const SCORED_BY = [
  "fishes",
  "isCupCompetition",
  "cup_placement_points",
  "cup_participation_points",
];

function withoutServerOwned(item) {
  const copy = { ...item };
  for (const field of SERVER_OWNED) delete copy[field];
  return copy;
}

/**
 * One competition (?_id=) or a list. `winners=true` adds the winners and the
 * number of boats to a list, `brief=true` leaves out what a list doesn't show.
 */
router.get(
  "/",
  requireAuthUnlessPublic,
  answerVisitors("competition", "_id"),
  async (req, res, next) => {
    try {
      const isPublic = parseBoolean(req.query.isPublic);
      const visibility = isPublic === undefined ? {} : { isPublic };

      if (req.query._id !== undefined) {
        const id = parseObjectId(req.query._id);
        if (!id) return fail(res, 400, "Invalid id");
        const live_version = versionOf(id); // before reading it
        const doc = await Competition.findOne({ _id: id, ...visibility });
        const role = await roleInCompetition(req.user, doc);
        if (!doc || (isPublic !== true && !role)) {
          return fail(res, 404, "Not found");
        }
        return ok(res, { ...withRole(doc, role), live_version });
      }

      const filter = { ...pickQuery(req.query, FIELDS), ...visibility };
      const access = await accessOf(req.user);
      const visible =
        isPublic === true
          ? filter
          : limitTo(req.user, filter, access.competitionFilter);
      const found = parseBoolean(req.query.brief)
        ? await Competition.find(visible, BRIEF).lean()
        : await Competition.find(visible);
      const list = found.map((doc) =>
        withRole(doc, access.competitionRole(doc)),
      );
      return ok(
        res,
        parseBoolean(req.query.winners) ? await withWinners(list) : list,
      );
    } catch (err) {
      return next(err);
    }
  },
);

/**
 * Server-Sent Events: "change" whenever the competition, its results or its
 * fish change. For its people, and for everyone when it is public.
 */
router.get("/:id/events", optionalAuth, async (req, res, next) => {
  try {
    const { competition, error } = await loadCompetition(req.params.id);
    if (error === "invalid") return fail(res, 400, "Invalid id");
    const own =
      !!competition && !!(await roleInCompetition(req.user, competition));
    // someone else's private competition looks the same as a missing one
    if (!own && !competition?.isPublic) return fail(res, 404, "Not found");
    const visitor = { publicOnly: !own, address: req.ip };
    if (!listen(competition._id, res, visitor)) {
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
    const docs = [];
    for (const item of req.body) {
      const wrong = speciesError(item?.fishes);
      if (wrong) return fail(res, 400, wrong);
      const link = await requireCupLink(req, res, item?.cup_id);
      if (!link) return;
      const doc = withOwner(req.user, withoutServerOwned(item));
      if (link.cup) doc.cup_name = link.cup.name;
      docs.push({
        ...withTestMark(doc, cupIdOf(doc) && link.cup),
        status: "draft",
      });
    }
    if (docs.length === 1) {
      const saved = await new Competition(docs[0]).save();
      forgetRecords();
      return created(res, withRole(saved, "owner"));
    }
    const saved = await Competition.insertMany(docs);
    forgetRecords();
    return created(
      res,
      saved.map((doc) => withRole(doc, "owner")),
    );
  } catch (err) {
    return next(err);
  }
});

/** No longer a test: its boats weren't added to the cup before. */
async function joinCup(before, competitionId) {
  if (!before.isTest) return;
  const competition = await Competition.findById(competitionId);
  if (competition.isTest) return;
  const boats = await Result.find({ competition_id: String(competitionId) });
  await addToCup(competition, boats);
}

router.put("/:id/update", requireAuth, (req, res, next) =>
  inTurn(req.params.id, async () => {
    const competition = await requireCompetitionAccess(req, res, req.params.id);
    if (!competition) return;

    const { update, error } = sanitizeUpdate(req.body, [
      "user_id",
      "members",
      ...SERVER_OWNED,
    ]);
    const wrong = error ?? speciesUpdateError(update);
    if (wrong) return fail(res, 400, wrong);
    const onlyPublishing = Object.values(update).every((changes) =>
      Object.keys(changes).every((key) => key === "isPublic"),
    );
    if (isLocked(competition) && !onlyPublishing) return failLocked(res);
    const after = {};
    for (const field of ["cup_id", "isCupCompetition"]) {
      after[field] =
        update.$unset && field in update.$unset
          ? undefined
          : (updatedValue(update, field) ?? competition[field]);
    }
    const link = await requireCupChange(req, res, competition, after);
    if (!link) return;
    if (!Object.keys(update).length) return mutated(res);
    const refused = await markUpdate(competition, update, inTestCup);
    if (refused) return fail(res, 400, refused);
    if (link.cup && changesAny(update, ["cup_id"])) {
      update.$set = { ...update.$set, cup_name: link.cup.name };
    }

    const result = await Competition.updateOne(
      { _id: competition._id },
      update,
    );
    markChanged(competition._id); // nobody gets the old one from now on
    forgetRecords();
    if (result.matchedCount === 0) return fail(res, 404, "Not found");
    if (changesAny(update, ["cup_id", "isCupCompetition"])) {
      await moveToCup(
        competition._id,
        cupIdOf(await Competition.findById(competition._id)),
      );
    }
    if (changesAny(update, ["isTest"])) {
      await joinCup(competition, competition._id);
    }
    if (changesAny(update, SCORED_BY)) {
      await recomputeCompetition(competition._id);
    } else {
      notifyChange(competition._id);
    }
    if (updatedValue(update, "isPublic") === false) {
      dropPublicListeners(competition._id);
    }
    return mutated(res);
  }).catch(next),
);

/** Save the settings: the whole competition, except what the server owns. */
router.put("/:id/replace", requireAuth, (req, res, next) =>
  inTurn(req.params.id, async () => {
    const competition = await requireCompetitionAccess(req, res, req.params.id);
    if (!competition) return;

    if (isLocked(competition)) return failLocked(res);
    const wrong = speciesError(req.body?.fishes);
    if (wrong) return fail(res, 400, wrong);
    const link = await requireCupChange(req, res, competition, req.body ?? {});
    if (!link) return;
    const replacement = withTestMark(
      withoutServerOwned(req.body),
      cupIdOf(req.body ?? {}) && link.cup,
    );
    delete replacement._id;
    // the owner and the others stay, whoever saves
    replacement.user_id = competition.user_id;
    replacement.members = competition.members;
    replacement.status = competition.status;
    for (const field of SOURCE_FIELDS) {
      if (competition[field]) replacement[field] = competition[field];
    }
    if (link.cup) replacement.cup_name = link.cup.name;

    const result = await Competition.replaceOne(
      { _id: competition._id },
      replacement,
    );
    markChanged(competition._id);
    forgetRecords();
    if (result.matchedCount === 0) return fail(res, 404, "Not found");
    await moveToCup(competition._id, cupIdOf(replacement));
    await joinCup(competition, competition._id);
    await recomputeCompetition(competition._id);
    if (!replacement.isPublic) dropPublicListeners(competition._id);
    return mutated(res);
  }).catch(next),
);

/**
 * Finish (and lock) the competition ({ final: true }) or open it ({ final:
 * false }, the status then follows the boats). Answers { success, status }.
 */
router.put("/:id/finish", requireAuth, (req, res, next) =>
  inTurn(req.params.id, async () => {
    const competition = await requireCompetitionAccess(req, res, req.params.id);
    if (!competition) return;
    if (typeof req.body?.final !== "boolean") {
      return fail(res, 400, "final must be true or false");
    }
    const status = req.body.final
      ? "final"
      : statusFromBoats(
          await Result.find(
            { competition_id: String(competition._id) },
            "returned",
          ).lean(),
        );
    await Competition.updateOne(
      { _id: competition._id },
      { $set: { status }, $unset: { state: "", isFinished: "" } },
    );
    forgetRecords();
    notifyChange(competition._id);
    return ok(res, { success: true, status });
  }).catch(next),
);

router.delete("/:id", requireAuth, (req, res, next) =>
  inTurn(req.params.id, async () => {
    const competition = await requireCompetitionAccess(
      req,
      res,
      req.params.id,
      "owner",
    );
    if (!competition) return;
    if (isLocked(competition)) return failLocked(res);

    const competitionId = String(competition._id);
    await Promise.all([
      Result.deleteMany({ competition_id: competitionId }),
      Fish.deleteMany({ competition_id: competitionId }),
    ]);
    const result = await Competition.deleteOne({ _id: competition._id });
    forgetRecords();
    if (result.deletedCount === 0) return fail(res, 404, "Not found");
    notifyChange(competitionId);
    return mutated(res);
  }).catch(next),
);

addMemberRoutes(router, Competition, requireCompetitionAccess);
addSourceRoute(router, Competition, requireCompetitionAccess, notifyChange);

module.exports = router;
