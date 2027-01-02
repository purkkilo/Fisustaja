// Small in-memory limiter for failed logins: at most MAX_FAILURES per
// username + IP within WINDOW_MS. Counts reset on a successful login and
// on server restart, which is fine for one server instance.
//
// An attempt counts as failed until reset() says that the password was right:
// checking it takes a moment, and guesses sent at once would otherwise all
// get in before the first of them has failed.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 10;

const failures = new Map(); // key -> [timestamps]

const keyOf = (req, name) =>
  `${req.ip}|${String(name ?? "")
    .trim()
    .toLowerCase()}`;

function recent(key, now = Date.now()) {
  const list = (failures.get(key) || []).filter((t) => now - t < WINDOW_MS);
  if (list.length) failures.set(key, list);
  else failures.delete(key);
  return list;
}

/**
 * Call right before checking a password, and reset() if it was right.
 * @returns {number} 0 when it may be checked; else the seconds to wait
 */
function attempt(req, name) {
  const key = keyOf(req, name);
  const list = recent(key);
  if (list.length >= MAX_FAILURES) {
    return Math.ceil((list[0] + WINDOW_MS - Date.now()) / 1000);
  }
  failures.set(key, [...list, Date.now()]);
  return 0;
}

/** The password was right: the earlier failures are forgotten. */
function reset(req, name) {
  failures.delete(keyOf(req, name));
}

// Drop stale entries now and then
setInterval(() => {
  for (const key of failures.keys()) recent(key);
}, WINDOW_MS).unref();

module.exports = { attempt, reset };
