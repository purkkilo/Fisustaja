// Importing boats from a file (POST /results/import): new ones, and the
// catches of finished ones. Everything is checked before anything is saved.
const Fish = require("../models/Fish");
const Result = require("../models/Result");
const { saveBiggest } = require("./biggestFish");
const { repeatedBoatNumber } = require("./boatNumbers");
const { cupIdOf } = require("./copies");
const { addToCup } = require("./cupBoats");
const { recomputeCompetition } = require("./recompute");
const { detailsOf, detailsError } = require("./signing");
const { parseCatch } = require("./weighing");

/** Hasn't been weighed or marked as returned. */
const onWater = (boat) => !boat.returned && !boat.fishes?.length;

/**
 * One boat of the request, checked.
 * @returns {{ boat?: object, error?: string }}
 */
function readBoat(item, competition, saved) {
  const number = Number(item?.details?.boat_number);
  const known = saved.get(number);
  const details = detailsOf(item?.details);
  // a boat that has signed in only gets its catch: the number is enough
  const wrong = known ? null : detailsError(details);
  if (wrong) return { error: `Boat ${number}: ${wrong}` };

  const returned = item.returned === true;
  const { fishes, error } = parseCatch(item.fishes ?? [], competition);
  if (error) return { error: `Boat ${number}: ${error}` };
  const biggest = parseCatch(item.biggest ?? [], competition);
  if (biggest.error) return { error: `Boat ${number}: ${biggest.error}` };
  if (!returned && (fishes.length || biggest.fishes.length)) {
    return { error: `Boat ${number}: a boat on the water has no catch` };
  }
  return {
    boat: { details, known, returned, fishes, biggest: biggest.fishes },
  };
}

/**
 * Call it inside inTurn() with an open competition.
 * @param {object[]} items [{ details, returned, fishes: [{ id, weights }],
 *   biggest: [{ id, weights }] }]
 * @returns {Promise<{ added?: number, weighed?: number, error?: string,
 *   taken?: number }>} taken: a boat number that can't be used
 */
async function importBoats(competition, items) {
  const numbers = items.map((item) => Number(item?.details?.boat_number));
  const repeated = repeatedBoatNumber(numbers);
  if (repeated !== null) return { taken: repeated };

  const competition_id = String(competition._id);
  const saved = new Map(
    (await Result.find({ competition_id }).lean()).map((r) => [
      Number(r.boat_number),
      r,
    ]),
  );
  const boats = [];
  for (const item of items) {
    const { boat, error } = readBoat(item, competition, saved);
    if (error) return { error };
    // only a catch for a boat that is still on the water
    const { known } = boat;
    if (known && !(boat.returned && onWater(known))) {
      return { taken: Number(known.boat_number) };
    }
    boats.push(boat);
  }

  const added = boats.filter((b) => !b.known);
  const catchFields = ({ returned, fishes }) => ({ returned, fishes });
  if (added.length) {
    // left by a boat that had the number before
    await Fish.deleteMany({
      competition_id,
      boat_number: { $in: added.map((b) => b.details.boat_number) },
    });
    // weighed_at stays empty: the file doesn't tell when
    await Result.insertMany(
      added.map((b) => ({
        ...b.details,
        ...catchFields(b),
        competition_id,
        cup_id: cupIdOf(competition) ?? undefined,
      })),
    );
    await addToCup(
      competition,
      added.map((b) => b.details),
    );
  }
  const updated = boats.filter((b) => b.known);
  if (updated.length) {
    await Result.bulkWrite(
      updated.map((b) => ({
        updateOne: {
          filter: { _id: b.known._id },
          update: { $set: catchFields(b) },
        },
      })),
    );
  }
  await Promise.all(
    boats.flatMap((b) =>
      b.biggest.map(({ id, weights }) =>
        saveBiggest(
          competition,
          b.known ?? b.details,
          competition.fishes.find((f) => f.id === id),
          weights,
        ),
      ),
    ),
  );
  await recomputeCompetition(competition);
  return {
    added: added.length,
    weighed: boats.filter((b) => b.returned).length,
  };
}

module.exports = { importBoats };
