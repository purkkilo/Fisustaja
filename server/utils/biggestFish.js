const Fish = require("../models/Fish");
const { isDuplicateKeyError } = require("./boatNumbers");
const { cupIdOf } = require("./copies");

/**
 * Save the boat's biggest fish of a species, in place of the earlier one.
 * @param {object} boat the result: its number and captain
 * @param {object} species one of competition.fishes
 * @param {number} grams
 */
async function saveBiggest(competition, boat, species, grams) {
  const save = () =>
    Fish.findOneAndUpdate(
      {
        competition_id: String(competition._id),
        boat_number: boat.boat_number,
        fish_id: species.id,
      },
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
  return save().catch((err) => {
    if (isDuplicateKeyError(err)) return save();
    throw err;
  });
}

module.exports = { saveBiggest };
