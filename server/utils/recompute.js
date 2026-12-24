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
 * competition and its status. Writes only what changed, and tells the open
 * big screens that the competition changed.
 * @param {object|string} competitionOrId
 * @returns {Promise<{ status: string } | null>}
 */
async function recomputeCompetition(competitionOrId) {
  const competition = plain(
    typeof competitionOrId === "object"
      ? competitionOrId
      : await Competition.findById(competitionOrId),
  );
  if (!competition) return null;
  const competitionId = String(competition._id);

  const results = (
    await Result.find({ competition_id: competitionId }).lean()
  ).map(plain);
  const scores = scoreCompetition(competition, results);
  for (const result of results) {
    const score = scores.get(String(result._id));
    const changed = SCORE_FIELDS.some(
      (field) => (result[field] ?? null) !== score[field],
    );
    if (changed) await Result.updateOne({ _id: result._id }, { $set: score });
  }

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
  return { status };
}

/** Moves competitions saved before `status` existed to the new fields. */
async function migrateCompetitions() {
  const all = (await Competition.find({}).lean()).map(plain);
  let migrated = 0;
  for (const competition of all) {
    if (competition.status && competition.state === undefined) continue;
    await recomputeCompetition(competition);
    migrated++;
  }
  return migrated;
}

module.exports = { recomputeCompetition, migrateCompetitions };
