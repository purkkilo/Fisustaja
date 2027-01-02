// Tells open pages that a competition changed (Server-Sent Events). The
// message carries no data: the page fetches the results through the normal
// routes, which check what it may see.
//
// The listeners live in this process's memory. Several server processes
// would need a shared channel (e.g. Redis) between them.
const HEARTBEAT_MS = 25000; // keeps proxies from closing a quiet connection
const MAX_AGE_MS = 30 * 60 * 1000; // then reconnect, which checks access again
const MAX_LISTENERS = 500;
// visitors of the public pages always leave room for the competitions' people
const MAX_VISITORS = 400;
// and one of them can't take it all: a venue's phones may share an address
const MAX_PER_ADDRESS = 100;

/** competition id -> Set of { res, publicOnly, address } */
const listeners = new Map();
let total = 0;
let heartbeat = null;

function beat() {
  for (const set of listeners.values()) {
    for (const { res } of set) res.write(": still here\n\n");
  }
}

/** Is there room for one more? The pages of those left out ask now and then. */
function hasRoom({ publicOnly, address }) {
  if (total >= MAX_LISTENERS) return false;
  if (!publicOnly) return true;
  const visitors = [...listeners.values()]
    .flatMap((set) => [...set])
    .filter((listener) => listener.publicOnly);
  return (
    visitors.length < MAX_VISITORS &&
    visitors.filter((v) => v.address === address).length < MAX_PER_ADDRESS
  );
}

/**
 * Keep the response open and send it the competition's changes.
 * @param {string} competitionId
 * @param {import("express").Response} res
 * @param {{ publicOnly: boolean, address?: string }} options publicOnly: may
 *   listen only because the competition is public; address: the visitor's IP
 * @returns {boolean} false when the server has enough listeners already
 */
function listen(competitionId, res, { publicOnly, address }) {
  if (!hasRoom({ publicOnly, address })) return false;
  if (res.destroyed) return true; // gone already: no "close" to come
  const id = String(competitionId);
  const listener = { res, publicOnly, address };
  if (!listeners.has(id)) listeners.set(id, new Set());
  listeners.get(id).add(listener);
  total++;
  heartbeat ??= setInterval(beat, HEARTBEAT_MS).unref();
  const maxAge = setTimeout(() => res.end(), MAX_AGE_MS).unref();

  res.on("close", () => {
    clearTimeout(maxAge);
    const set = listeners.get(id);
    if (!set?.delete(listener)) return;
    total--;
    if (!set.size) listeners.delete(id);
    if (!total) {
      clearInterval(heartbeat);
      heartbeat = null;
    }
  });

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    // nginx: pass the messages on right away
    "X-Accel-Buffering": "no",
  });
  // how long the browser waits before it reconnects
  res.write("retry: 3000\n\n");
  return true;
}

/** Tell everyone listening to these competitions to fetch them again. */
function notifyChange(...competitionIds) {
  for (const id of new Set(competitionIds.map(String))) {
    for (const { res } of listeners.get(id) ?? []) {
      res.write("event: change\ndata: {}\n\n");
    }
  }
}

/** The competition is no longer public: outsiders stop hearing about it. */
function dropPublicListeners(competitionId) {
  for (const { res, publicOnly } of listeners.get(String(competitionId)) ??
    []) {
    if (publicOnly) res.end();
  }
}

/** The server is going down: the pages connect again to the next one. */
function endAll() {
  for (const set of listeners.values()) {
    for (const { res } of set) res.end();
  }
}

const listenerCount = () => total;

module.exports = {
  MAX_LISTENERS,
  MAX_VISITORS,
  MAX_PER_ADDRESS,
  listen,
  notifyChange,
  dropPublicListeners,
  endAll,
  listenerCount,
};
