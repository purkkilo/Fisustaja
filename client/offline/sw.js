// The service worker: keeps the built app on this device, so that it opens
// without a connection too. offline/plugin.js fills in the build's files.
// The data isn't handled here (src/utils/copies.js): /api goes past this.
const VERSION = "__VERSION__";
const ENTRY = "__ENTRY__";
const FILES = ["__FILES__"];

const APP = "fisustaja-app-";
const CACHE = APP + VERSION;
const PAGE = "/"; // every address opens the same page
// a server that doesn't answer in this time: open the page kept here
const PATIENCE_MS = 4000;

/** Fetches the whole app, or nothing of it. */
async function keepApp() {
  const cache = await caches.open(CACHE);
  try {
    const page = await fetch(PAGE, { cache: "no-cache" });
    // in the middle of an update the page may already be of the next version
    if (!page.ok || !(await page.clone().text()).includes(ENTRY)) {
      throw new Error("The page is of another version");
    }
    await Promise.all(
      FILES.map(async (file) => {
        // the name changes with the content: an earlier version's will do
        const earlier = await caches.match(file, { ignoreVary: true });
        const answer = earlier ?? (await fetch(file));
        if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
        await cache.put(file, answer);
      }),
    );
    await cache.put(PAGE, page);
  } catch (err) {
    await caches.delete(CACHE);
    throw err; // the browser tries again later
  }
}

/** Keeps this version and the one before it, which a tab may still use. */
async function dropOldVersions() {
  const others = (await caches.keys()).filter(
    (name) => name.startsWith(APP) && name !== CACHE,
  );
  await Promise.all(others.slice(0, -1).map((name) => caches.delete(name)));
}

/** The newest page from the server; without an answer the kept one. */
async function openPage(request) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(PAGE, { ignoreVary: true });
  if (!kept) return fetch(request);
  try {
    const answer = await fetch(request, {
      signal: AbortSignal.timeout(PATIENCE_MS),
    });
    return answer.status >= 500 ? kept : answer;
  } catch {
    return kept;
  }
}

async function openFile(request) {
  return (await caches.match(request, { ignoreVary: true })) ?? fetch(request);
}

self.addEventListener("install", (event) => {
  event.waitUntil(keepApp().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(dropOldVersions().then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET" || origin !== self.location.origin) return;
  if (pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") event.respondWith(openPage(request));
  else if (pathname.startsWith("/assets/")) {
    event.respondWith(openFile(request));
  }
});
