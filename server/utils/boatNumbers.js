// A boat number can be signed in only once per competition. The unique
// index on results (competition_id + boat_number) is the last line of
// defence; these checks give the client a clear 409 before it gets there.
const Result = require("../models/Result");

const BOAT_NUMBER_TAKEN = "boat-number-taken";

const hasNumber = (value) =>
  value !== undefined && value !== null && value !== "";

/** Is `boatNumber` used in the competition by a result other than `exceptIds`? */
async function boatNumberTaken(competitionId, boatNumber, exceptIds = []) {
  if (!hasNumber(boatNumber)) return false;
  const filter = {
    competition_id: String(competitionId),
    boat_number: Number(boatNumber),
  };
  const ids = (Array.isArray(exceptIds) ? exceptIds : [exceptIds]).filter(
    Boolean,
  );
  if (ids.length) filter._id = { $nin: ids };
  return !!(await Result.exists(filter));
}

/** First boat number that appears twice in a batch of results, or null. */
function duplicateInBatch(items, competitionIdOf = (i) => i.competition_id) {
  const seen = new Set();
  for (const item of items) {
    if (!hasNumber(item.boat_number)) continue;
    const key = `${competitionIdOf(item)}:${Number(item.boat_number)}`;
    if (seen.has(key)) return Number(item.boat_number);
    seen.add(key);
  }
  return null;
}

const isDuplicateKeyError = (err) => err?.code === 11000;

function failTaken(res, boatNumber) {
  const n = hasNumber(boatNumber) ? Number(boatNumber) : null;
  return res.status(409).json({
    success: false,
    error: n === null ? "Boat number taken" : `Boat number ${n} is taken`,
    code: BOAT_NUMBER_TAKEN,
    boat_number: n,
  });
}

module.exports = {
  BOAT_NUMBER_TAKEN,
  boatNumberTaken,
  duplicateInBatch,
  isDuplicateKeyError,
  failTaken,
};
