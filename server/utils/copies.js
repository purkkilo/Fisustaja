// Some fields are stored twice, so that lists don't need another query: a
// result and a fish know the competition's cup, a competition the cup's
// name, and a biggest fish its boat's number and captain. These keep the
// copies the same as the original.
const Competition = require("../models/Competition");
const Result = require("../models/Result");
const Fish = require("../models/Fish");
const { notifyChange } = require("./liveUpdates");

/** The cup a competition belongs to, or null. */
function cupIdOf(competition) {
  const { cup_id, isCupCompetition } = competition;
  if (isCupCompetition === false || !cup_id || cup_id === "-") return null;
  return String(cup_id);
}

/** The competition's boats and fish follow it to the cup (null: no cup). */
async function moveToCup(competitionId, cupId) {
  const competition_id = String(competitionId);
  await Promise.all([
    Result.updateMany(
      { competition_id, cup_id: { $ne: cupId } },
      cupId ? { $set: { cup_id: cupId } } : { $unset: { cup_id: "" } },
    ),
    Fish.updateMany(
      { competition_id, cup_id: { $ne: cupId ?? "-" } },
      { $set: { cup_id: cupId ?? "-" } },
    ),
  ]);
}

/** A renamed cup is renamed in its competitions too. */
async function renameCup(cupId, name) {
  const own = { cup_id: String(cupId) };
  await Competition.updateMany(own, { $set: { cup_name: name } });
  const competitions = await Competition.find(own, "_id").lean();
  notifyChange(...competitions.map((c) => c._id));
}

/**
 * The boat's biggest fishes get its new number or captain.
 * @param {object} boat the result before the change
 * @param {{ boat_number?: number, captain_name?: string }} changes
 */
async function renameBoat(boat, { boat_number, captain_name }) {
  const changed = {};
  if (boat_number !== undefined && Number(boat_number) !== boat.boat_number) {
    changed.boat_number = Number(boat_number);
  }
  if (captain_name !== undefined && captain_name !== boat.captain_name) {
    changed.captain_name = captain_name;
  }
  if (!Object.keys(changed).length) return;
  const competition_id = String(boat.competition_id);
  // the new number was free: fish still under it are an old, deleted boat's
  if (changed.boat_number !== undefined) {
    await Fish.deleteMany({ competition_id, boat_number: changed.boat_number });
  }
  await Fish.updateMany(
    { competition_id, boat_number: boat.boat_number },
    { $set: changed },
  );
}

module.exports = { cupIdOf, moveToCup, renameCup, renameBoat };
