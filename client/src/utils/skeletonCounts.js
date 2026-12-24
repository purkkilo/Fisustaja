// How long each list was last time (this browser), so its loading
// placeholder takes the same space. Only counts are stored, never content.
const KEY = "skeleton-counts";

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {}; // blocked or broken storage: the defaults will do
  }
}

/** The remembered count between `min` and `max`, or `fallback`. */
export function skeletonCount(key, { fallback = 8, min = 1, max = 25 } = {}) {
  const saved = read()[key];
  const count = Number.isInteger(saved) ? saved : fallback;
  return Math.min(max, Math.max(min, count));
}

export function rememberSkeletonCount(key, count) {
  const all = read();
  if (all[key] === count) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...all, [key]: count }));
  } catch {
    // storage full or blocked
  }
}
