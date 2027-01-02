// One public competition for the visitors: itself, its results and its biggest
// fishes. On a race day many phones ask for the same ones again and again, so
// the answer is kept in memory until the competition changes: it is valid for
// one version (utils/liveUpdates.js).
const Competition = require("../models/Competition");
const Result = require("../models/Result");
const Fish = require("../models/Fish");
const { parseObjectId } = require("./query");
const { ok, fail } = require("./responses");
const { withRole } = require("./ownership");
const { withoutCrew } = require("./crew");
const { versionOf } = require("./liveUpdates");

// for changes made straight to the database (the scripts)
const KEPT_MS = 60 * 1000;

/** competition id -> { version, at, answer: a promise } */
const kept = new Map();

/** @returns {Promise<object | null>} null when it isn't public */
async function read(id, live_version) {
  const competition = await Competition.findOne({ _id: id, isPublic: true });
  if (!competition) return null;
  const [results, fishes] = await Promise.all([
    Result.find({ competition_id: id }),
    Fish.find({ competition_id: id }).lean(),
  ]);
  return {
    competition: { ...withRole(competition, null), live_version },
    results: results.map(withoutCrew),
    fishes,
  };
}

function publicCompetition(id) {
  // before reading: a change made meanwhile makes the answer old
  const version = versionOf(id);
  const now = Date.now();
  for (const [key, { at }] of kept) {
    if (now - at >= KEPT_MS) kept.delete(key);
  }
  if (kept.get(id)?.version !== version) {
    const entry = { version, at: now, answer: read(id, version) };
    kept.set(id, entry);
    const drop = () => kept.get(id) === entry && kept.delete(id);
    // not public, or the database failed: the next one asks again
    entry.answer.then((answer) => answer || drop(), drop);
  }
  return kept.get(id).answer;
}

/**
 * Middleware after the login check: answers a visitor's request about one
 * public competition and nothing else. Others go on to the route.
 * @param {"competition" | "results" | "fishes"} part
 * @param {string} idField the query parameter with the competition's id
 */
const answerVisitors = (part, idField) => async (req, res, next) => {
  const { isPublic, [idField]: asked, ...more } = req.query;
  const id = parseObjectId(asked);
  if (req.user || isPublic !== "true" || !id || Object.keys(more).length) {
    return next();
  }
  try {
    const found = await publicCompetition(String(id));
    return found ? ok(res, found[part]) : fail(res, 404, "Not found");
  } catch (err) {
    return next(err);
  }
};

module.exports = { answerVisitors };
