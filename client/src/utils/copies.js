// What the race day's pages show, kept on this device: the page opens also
// when the server can't be reached. They are in the browser's Cache storage
// and not in localStorage, so that they never take the room of weighings
// that wait for the connection. Logging out removes them.
import { noAnswer } from "@/services/http";

const NAME = "fisustaja-copies";
// with a copy to show nobody waits longer than this for the server
const PATIENCE_MS = 4000;
// it was just waited for in vain: the next request doesn't wait as long
const SHORT_PATIENCE_MS = 500;
const SILENT_MS = 15000;
let silentAt = -Infinity;

const address = (key) => `/copies/${key}`;
// missing in old browsers, and on a page that isn't https
const storage = () => globalThis.caches;

/** @param {Date} [at] when the data came from the server */
export async function keepCopy(key, data, at = new Date()) {
  if (!storage()) return;
  try {
    const cache = await storage().open(NAME);
    await cache.put(
      address(key),
      new Response(JSON.stringify({ data, at: new Date(at).getTime() })),
    );
  } catch (err) {
    console.error(err); // no room: the page works, only without a copy
  }
}

const withDates = (key, value) =>
  key === "createdAt" && value ? new Date(value) : value;

/** @returns {Promise<{ data: any, at: Date } | null>} */
export async function readCopy(key) {
  if (!storage()) return null;
  try {
    const found = await storage().match(address(key), { cacheName: NAME });
    if (!found) return null;
    const { data, at } = JSON.parse(await found.text(), withDates);
    return { data, at: new Date(at) };
  } catch (err) {
    console.error(err);
    return null;
  }
}

/** Logged out: nothing of the user's stays on the device. */
export async function forgetCopies() {
  try {
    await storage()?.delete(NAME);
  } catch (err) {
    console.error(err);
  }
}

// ---- a competition: with its boats, and its biggest fishes ----
const competitionKey = (id) => `competition/${id}`;
export const fishesKey = (id) => `fishes/${id}`;
export const cupKey = (id) => `cup/${id}`;

/**
 * Keeps the competition as it is on the page. `kept_at` is only on one that
 * was read from a copy: it tells how old the data is.
 */
export function keepCompetition({ kept_at, ...competition }) {
  return keepCopy(
    competitionKey(competition._id),
    competition,
    kept_at ?? undefined,
  );
}

/** @returns {Promise<object | null>} the competition with `kept_at` */
export async function readCompetition(id) {
  const copy = await readCopy(competitionKey(id));
  return copy && { ...copy.data, kept_at: copy.at };
}

/**
 * Asks the server, and settles for the copy when it doesn't answer, or not
 * soon. An answer that says no (not found, not allowed) is thrown as always.
 * @template T
 * @param {() => Promise<T>} request
 * @param {() => Promise<T | null>} readKept
 * @returns {Promise<T>}
 */
export async function freshOrKept(request, readKept) {
  const fresh = request();
  const silent = Date.now() - silentAt < SILENT_MS;
  let timer;
  const slow = new Promise((resolve) => {
    timer = setTimeout(
      async () => {
        const kept = await readKept();
        if (kept && !silent) silentAt = Date.now();
        resolve(kept ?? fresh);
      },
      silent ? SHORT_PATIENCE_MS : PATIENCE_MS,
    );
  });
  try {
    return await Promise.race([fresh, slow]);
  } catch (err) {
    const kept = noAnswer(err) ? await readKept() : null;
    if (!kept) throw err;
    return kept;
  } finally {
    clearTimeout(timer);
  }
}
