// Changes to one competition, or to one cup's boats, are made one at a
// time. Two laptops saving at
// the same moment would otherwise both calculate the placements from what
// they read, and the older one could be written last.
//
// The queue lives in this process's memory, like the listeners in
// liveUpdates.js: several server processes would need a shared lock.

/** competition or cup id -> the last change in line */
const last = new Map();

/**
 * Run `task` after the earlier ones of the same id have ended. Don't call
 * this again for the same id inside a task; a competition's task may wait
 * for a cup's, but never the other way round.
 * @template T
 * @param {string} id
 * @param {() => Promise<T>} task
 * @returns {Promise<T>}
 */
function inTurn(id, task) {
  const key = String(id).toLowerCase();
  const run = (last.get(key) ?? Promise.resolve()).then(task);
  // a failed change doesn't stop the next one
  const done = run
    .catch(() => {})
    .then(() => {
      if (last.get(key) === done) last.delete(key);
    });
  last.set(key, done);
  return run;
}

module.exports = { inTurn, waiting: () => last.size };
