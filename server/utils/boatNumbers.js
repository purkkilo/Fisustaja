// A boat number can be signed in only once per competition. The unique
// index on results (competition_id + boat_number) is the last line of
// defence; these checks give the client a clear 409 before it gets there.
const Result = require("../models/Result");
const { fail } = require("./responses");

const BOAT_NUMBER_TAKEN = "boat-number-taken";

const hasNumber = (value) =>
  value !== undefined && value !== null && value !== "";

/**
 * The first of `boatNumbers` that a boat of the competition already has
 * (other than `exceptId`), or null.
 */
async function takenBoatNumber(competitionId, boatNumbers, exceptId) {
  const numbers = boatNumbers.filter(hasNumber).map(Number);
  if (!numbers.length) return null;
  const filter = {
    competition_id: String(competitionId),
    boat_number: { $in: numbers },
  };
  if (exceptId) filter._id = { $ne: exceptId };
  const taken = await Result.findOne(filter, "boat_number").lean();
  return taken ? taken.boat_number : null;
}

/** First boat number that is in the list twice, or null. */
function repeatedBoatNumber(boatNumbers) {
  const seen = new Set();
  for (const number of boatNumbers.filter(hasNumber).map(Number)) {
    if (seen.has(number)) return number;
    seen.add(number);
  }
  return null;
}

const isDuplicateKeyError = (err) => err?.code === 11000;

/** A 409; `holder` is the boat that has the number, for who asked. */
function failTaken(res, boatNumber, holder) {
  const n = hasNumber(boatNumber) ? Number(boatNumber) : null;
  const error = n === null ? "Boat number taken" : `Boat number ${n} is taken`;
  return fail(res, 409, error, {
    code: BOAT_NUMBER_TAKEN,
    boat_number: n,
    ...(holder && { result: holder }),
  });
}

module.exports = {
  BOAT_NUMBER_TAKEN,
  takenBoatNumber,
  repeatedBoatNumber,
  isDuplicateKeyError,
  failTaken,
};
