// Data of the big screen (/screen/:id): what a TV at the venue shows while
// the competition runs. Pure functions; the server has scored the results.

const byNumber = (a, b) => Number(a.boat_number) - Number(b.boat_number);

/** Boats signed in, still on the water and weighed. */
export function screenCounts(results) {
  const weighed = results.filter((r) => r.returned).length;
  return {
    boats: results.length,
    onWater: results.length - weighed,
    weighed,
  };
}

/** Placed boats in placement order (boats on the water are not listed). */
export function screenLeaderboard(results) {
  return results
    .filter((r) => r.placement != null)
    .sort((a, b) => a.placement - b.placement || byNumber(a, b));
}

/** The boats weighed last, newest first. */
export function latestWeighed(results, count = 4) {
  return results
    .filter((r) => r.returned && r.weighed_at)
    .sort((a, b) => new Date(b.weighed_at) - new Date(a.weighed_at))
    .slice(0, count);
}

/**
 * The heaviest single fish of each species so far, in the competition's
 * species order. Species without a fish yet are left out.
 * @param fishes biggest-fish entries ({ name, weight, boat_number, captain_name })
 * @param species the competition's fishes ({ name, color })
 */
export function biggestBySpecies(fishes, species = []) {
  const best = new Map();
  for (const f of fishes) {
    const weight = Number(f.weight) || 0;
    if (weight > (best.get(f.name)?.weight ?? 0)) {
      best.set(f.name, { ...f, weight });
    }
  }
  return species
    .filter((s) => best.has(s.name))
    .map((s) => ({ ...best.get(s.name), color: s.color }));
}

/** How many pages `rows` take at `size` rows per page (at least 1). */
export const pageCount = (rows, size) =>
  Math.max(1, Math.ceil(rows.length / size));

/** Rows of page `page` (0-based); wraps around past the last page. */
export function pageRows(rows, page, size) {
  const start = (page % pageCount(rows, size)) * size;
  return rows.slice(start, start + size);
}

/**
 * Boats whose weighing is new since the previous refresh: ids weighed now
 * that were not weighed then. Nothing is new on the first load.
 */
export function newlyWeighed(previous, results) {
  if (!previous) return new Set();
  return new Set(
    results
      .filter((r) => r.returned && !previous.has(String(r._id)))
      .map((r) => String(r._id)),
  );
}

/** Ids of the weighed boats, to compare with the next refresh. */
export const weighedIds = (results) =>
  new Set(results.filter((r) => r.returned).map((r) => String(r._id)));

// ---- views the screen can cycle through ----

/** Every view, in the order they are shown. "cup" only for cup competitions. */
export const SCREEN_VIEWS = [
  "overview",
  "standings",
  "biggest",
  "catch",
  "cup",
];
export const SCREEN_INTERVALS = [15, 30, 60, 120]; // seconds
const DEFAULT_SETTINGS = {
  views: ["overview", "standings", "biggest"],
  seconds: 30,
  cycle: true,
};

/** Views that make sense for this competition. */
export function availableViews(competition) {
  return SCREEN_VIEWS.filter(
    (v) => v !== "cup" || !!competition?.isCupCompetition,
  );
}

/**
 * Screen settings from what was saved (localStorage), checked against the
 * views this competition has. Unknown values fall back to the defaults.
 * @returns {{ views: string[], seconds: number, cycle: boolean }}
 */
export function screenSettings(saved, available = SCREEN_VIEWS) {
  const s = saved && typeof saved === "object" ? saved : {};
  let views = Array.isArray(s.views)
    ? SCREEN_VIEWS.filter((v) => s.views.includes(v) && available.includes(v))
    : DEFAULT_SETTINGS.views.filter((v) => available.includes(v));
  if (!views.length) views = [available[0] ?? "overview"];
  return {
    views,
    seconds: SCREEN_INTERVALS.includes(Number(s.seconds))
      ? Number(s.seconds)
      : DEFAULT_SETTINGS.seconds,
    cycle: typeof s.cycle === "boolean" ? s.cycle : DEFAULT_SETTINGS.cycle,
  };
}

/** The view after `current` (or before it with step -1), wrapping around. */
export function nextView(views, current, step = 1) {
  if (!views.length) return "overview";
  const index = views.indexOf(current);
  if (index === -1) return views[0];
  return views[(index + step + views.length) % views.length];
}

/**
 * The `count` heaviest single fish of each species, in species order.
 * Species without a fish yet are left out.
 */
export function topFishesBySpecies(fishes, species = [], count = 3) {
  return species
    .map((s) => ({
      name: s.name,
      color: s.color,
      fishes: fishes
        .filter((f) => f.name === s.name && Number(f.weight) > 0)
        .map((f) => ({ ...f, weight: Number(f.weight) }))
        .sort((a, b) => b.weight - a.weight)
        .slice(0, count),
    }))
    .filter((s) => s.fishes.length);
}
