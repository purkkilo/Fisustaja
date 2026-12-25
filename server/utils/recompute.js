// Keeps the stored scores and status of a competition up to date. Called
// after every change to its results or scoring settings.
const Competition = require("../models/Competition");
const Result = require("../models/Result");
const { notifyChange } = require("./liveUpdates");
const { SCORE_FIELDS, scoreCompetition, currentStatus } = require("./scoring");

const plain = (doc) =>
  doc && typeof doc.toObject === "function" ? doc.toObject() : doc;

/**
 * Recalculate the points, placements and cup points of every result of a
 * competition and its status. Writes only what changed, all at once, and
 * tells the open pages that the competition changed. Call it inside
 * inTurn(), together with the change that made it necessary.
 * @param {object|string} competitionOrId
 * @returns {Promise<{ status: string, results: object[] } | null>} results:
 *   every boat with its new scores
 */
async function recomputeCompetition(competitionOrId) {
  const competition = plain(
    typeof competitionOrId === "object"
      ? competitionOrId
      : await Competition.findById(competitionOrId),
  );
  if (!competition) return null;
  const competitionId = String(competition._id);

  const saved = (
    await Result.find({ competition_id: competitionId }).lean()
  ).map(plain);
  const scores = scoreCompetition(competition, saved);
  const writes = [];
  const results = saved.map((result) => {
    const score = scores.get(String(result._id));
    const changed = SCORE_FIELDS.some(
      (field) => (result[field] ?? null) !== score[field],
    );
    if (!changed) return result;
    writes.push({
      updateOne: { filter: { _id: result._id }, update: { $set: score } },
    });
    return { ...result, ...score };
  });
  if (writes.length) await Result.bulkWrite(writes, { ordered: false });

  const status = currentStatus(competition, results);
  const legacy =
    competition.state !== undefined || competition.isFinished !== undefined;
  if (competition.status !== status || legacy) {
    const update = { $set: { status } };
    // the old fields are replaced by status
    if (legacy) update.$unset = { state: "", isFinished: "" };
    await Competition.updateOne({ _id: competition._id }, update);
  }
  notifyChange(competitionId);
  return { status, results };
}

/** Moves competitions saved before `status` existed to the new fields. */
async function migrateCompetitions() {
  const old = await Competition.find({
    $or: [{ status: { $exists: false } }, { state: { $exists: true } }],
  }).lean();
  for (const competition of old) await recomputeCompetition(competition);
  return old.length;
}

module.exports = { recomputeCompetition, migrateCompetitions };
