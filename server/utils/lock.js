// A finished competition is locked: its results and settings change only
// after opening it again (PUT /competitions/:id/finish). Publishing it is
// always possible.
const { requireParentCompetitionAccess } = require("./ownership");
const { fail } = require("./responses");
const { currentStatus } = require("./scoring");

const COMPETITION_LOCKED = "competition-locked";

const isLocked = (competition) => currentStatus(competition, []) === "final";

function failLocked(res) {
  return fail(res, 409, "The competition is finished: open it first", {
    code: COMPETITION_LOCKED,
  });
}

/**
 * The competition whose boats or fishes the request changes, or null after
 * sending the response. Call it inside inTurn(), so that the competition
 * isn't finished between the check and the change.
 */
async function requireOpenCompetition(req, res, competitionId) {
  const competition = await requireParentCompetitionAccess(
    req,
    res,
    competitionId,
  );
  if (!competition || !isLocked(competition)) return competition;
  failLocked(res);
  return null;
}

module.exports = {
  COMPETITION_LOCKED,
  isLocked,
  failLocked,
  requireOpenCompetition,
};
