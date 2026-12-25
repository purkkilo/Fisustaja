// Tests: competitions made for trying the app out. A test is never public,
// so it isn't on the public pages or in the name search, and it isn't
// counted in a real cup. Every competition of a test cup is a test: they
// have the cup's mark as their own.
const Competition = require("../models/Competition");
const Cup = require("../models/Cup");
const { cupIdOf } = require("./copies");
const { dropPublicListeners, notifyChange } = require("./liveUpdates");
const { updatedValue, changesAny } = require("./updates");

const NOT_PUBLIC = "A test can't be public";

/** A new or replaced competition or cup with its mark; `cup` is its cup. */
function withTestMark(doc, cup = null) {
  const isTest = !!doc.isTest || !!cup?.isTest;
  return { ...doc, isTest, ...(isTest ? { isPublic: false } : {}) };
}

/** The cup of a competition, when that is a test. */
async function inTestCup(competition) {
  const id = cupIdOf(competition);
  return !!id && !!(await Cup.exists({ _id: id, isTest: true }));
}

/**
 * Adds to a sanitized update what the mark changes.
 * @param {object} doc the competition or cup before the update
 * @param {(after: object) => Promise<boolean>} always is it a test whatever
 *   its own mark says?
 * @returns {Promise<string | null>} why the update isn't allowed
 */
async function markUpdate(doc, update, always = async () => false) {
  let isTest = !!doc.isTest;
  if (changesAny(update, ["isTest", "cup_id", "isCupCompetition"])) {
    const after = {};
    for (const field of ["isTest", "cup_id", "isCupCompetition"]) {
      const removed = update.$unset && field in update.$unset;
      after[field] = removed
        ? undefined
        : (updatedValue(update, field) ?? doc[field]);
    }
    isTest = !!after.isTest || (await always(after));
    update.$set = { ...update.$set, isTest };
    if (update.$unset) {
      delete update.$unset.isTest;
      if (!Object.keys(update.$unset).length) delete update.$unset;
    }
  }
  if (!isTest) return null;
  if (updatedValue(update, "isPublic")) return NOT_PUBLIC;
  if (!doc.isTest) update.$set = { ...update.$set, isPublic: false };
  return null;
}

/** The cup's competitions get its mark, or lose theirs with it. */
async function markCompetitions(cupId, isTest) {
  const own = { cup_id: String(cupId), isCupCompetition: { $ne: false } };
  await Competition.updateMany(own, {
    $set: isTest ? { isTest, isPublic: false } : { isTest },
  });
  for (const { _id } of await Competition.find(own, "_id").lean()) {
    if (isTest) dropPublicListeners(_id);
    notifyChange(_id);
  }
}

module.exports = { withTestMark, inTestCup, markUpdate, markCompetitions };
