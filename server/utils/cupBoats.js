// The cup's own list of boats (cup.signees), from which boats are picked
// when signing them in to its next competition. It is one field of the cup,
// so every change reads the newest list and writes it back in the cup's own
// turn: boats added on two laptops at the same moment both stay.
const Cup = require("../models/Cup");
const { cupIdOf } = require("./copies");
const { inTurn } = require("./inTurn");

/** A boat's details in the list, the same as when signing it in. */
const BOAT_FIELDS = [
  "boat_number",
  "captain_name",
  "temp_captain_name",
  "crew",
  "locality",
];

const sameNumber = (a, b) => Number(a) === Number(b);

/**
 * Change the cup's boats.
 * @param {string} cupId
 * @param {(boats: object[]) => object[] | null} change gets the boats as
 *   they are now and returns the new list, or null to leave it as it was
 * @returns {Promise<object[] | null>} the new list, or null
 */
function changeBoats(cupId, change) {
  return inTurn(cupId, async () => {
    const cup = await Cup.findById(cupId);
    const boats = cup && change([...(cup.signees ?? [])]);
    if (!boats) return null;
    await Cup.updateOne({ _id: cup._id }, { $set: { signees: boats } });
    return boats;
  });
}

/**
 * The cup's boats with these signed boats in them. A new boat is added; a
 * boat's details are updated only from the competition where it first
 * signed, but a missing crew is filled in from any of them. Returns null
 * when nothing changes.
 */
function mergeBoats(cupBoats, signed, competitionId) {
  const boats = [...cupBoats];
  let changed = false;
  for (const boat of signed) {
    const index = boats.findIndex((b) =>
      sameNumber(b.boat_number, boat.boat_number),
    );
    const entry = { competition_id: String(competitionId) };
    for (const field of BOAT_FIELDS) entry[field] = boat[field];
    entry.crew = [...(entry.crew ?? [])];
    if (index === -1) boats.push(entry);
    else if (boats[index].competition_id === entry.competition_id)
      boats[index] = entry;
    else if (entry.crew.length && !boats[index].crew?.length)
      boats[index] = { ...boats[index], crew: entry.crew };
    else continue;
    changed = true;
  }
  return changed ? boats : null;
}

/** Boats signed in to a cup competition go to the cup's list as well. */
async function addToCup(competition, signed) {
  const cupId = cupIdOf(competition);
  if (!cupId) return;
  try {
    // boats made up for a test don't belong in a real cup
    if (
      competition.isTest &&
      !(await Cup.exists({ _id: cupId, isTest: true }))
    ) {
      return;
    }
    await changeBoats(cupId, (boats) =>
      mergeBoats(boats, signed, competition._id),
    );
  } catch (err) {
    // the boats are signed in; the cup's page tells which ones it misses
    console.error(`Cup ${cupId}: the boats weren't added`, err);
  }
}

module.exports = { BOAT_FIELDS, sameNumber, changeBoats, mergeBoats, addToCup };
