// Tells open pages that a competition changed (Server-Sent Events). The
// message carries no data, only the competition's new version: the page
// fetches the results through the normal routes, which check what it may see,
// and not at all when it has that version already.
//
// The listeners and the versions live in this process's memory. Several server
// processes would need a shared channel (e.g. Redis) between them.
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

// never the same as before a restart, when changes may have been missed
const started = Date.now().toString(36);
/** competition id -> how many times it has changed since the start */
const changes = new Map();

/**
 * The competition's version: another one after every change to it, its boats
 * or its fish. Ask for it before reading the data it is sent with.
 */
const versionOf = (competitionId) =>
  `${started}-${changes.get(String(competitionId)) ?? 0}`;

/** A new version, when notifyChange() comes only after other work. */
function markChanged(competitionId) {
  const id = String(competitionId);
  changes.set(id, (changes.get(id) ?? 0) + 1);
}

const message = (event, competitionId) =>
  `event: ${event}\ndata: {"version":"${versionOf(competitionId)}"}\n\n`;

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
  // did something change before the connection was up?
  res.write(message("version", id));
  return true;
}

/**
 * After a change to these competitions: a new version, and everyone listening
 * hears about it.
 */
function notifyChange(...competitionIds) {
  for (const id of new Set(competitionIds.map(String))) {
    markChanged(id);
    for (const { res } of listeners.get(id) ?? []) {
      res.write(message("change", id));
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
  versionOf,
  markChanged,
  listen,
  notifyChange,
  dropPublicListeners,
  endAll,
  listenerCount,
};
