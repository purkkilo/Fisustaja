import { unitOf } from "./species";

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

// Sizes of the view with every placement, in ems of its own text. The row
// height is the one in BigScreen.vue (.screen__all-row).
export const COLUMN_GAP = 2.2;
const ROW_HEIGHT = 1.4;
const MIN_COLUMN = 20; // place, boat, a whole name and the points
// narrower than that, step by step, if more boats fit: long names are cut
const TIGHTER = [0, 1, 1.75, 2.5];
const LOCALITY = 10; // more than that: room for the locality too
const MAX_COLUMNS = 6;

/**
 * Text size and columns that show `count` boats at once, with the text as
 * large as possible. When they don't fit, the columns get tighter, and
 * after that the rest go on further pages.
 * @param {{ width: number, height: number, text: number }} room in pixels;
 *   `text` is the screen's normal text size
 * @param {number} extra width of the catch columns, in ems
 * @returns {{ text: number, columns: number, rows: number, pages: number,
 *   wide: boolean }} rows: per column, without the column labels
 */
export function fitColumns(count, { width, height, text }, extra = 0) {
  const smallest = Math.max(12, text * 0.6);
  const whole = MIN_COLUMN + extra;
  const tight = whole - TIGHTER.at(-1);
  const sizes = [smallest];
  for (let size = text * 1.4; size > smallest; size -= 0.5) {
    sizes.splice(-1, 0, size); // from the largest to exactly the smallest
  }
  const layout = (size, columns, minColumn) => {
    const column = (width / size - (columns - 1) * COLUMN_GAP) / columns;
    return {
      text: size,
      columns,
      rows: Math.max(1, Math.floor(height / size / ROW_HEIGHT) - 1),
      wide: column >= whole + LOCALITY,
      fits: column >= minColumn,
    };
  };
  for (const minColumn of TIGHTER.map((less) => whole - less)) {
    for (const size of sizes) {
      for (let columns = 1; columns <= MAX_COLUMNS; columns++) {
        const { fits, ...found } = layout(size, columns, minColumn);
        if (!fits) break;
        if (columns * found.rows >= count) {
          // even columns instead of a short last one
          return { ...found, rows: Math.ceil(count / columns) || 1, pages: 1 };
        }
      }
    }
  }
  let best = layout(smallest, 1, tight);
  for (let columns = 2; columns <= MAX_COLUMNS; columns++) {
    const next = layout(smallest, columns, tight);
    if (next.fits) best = next;
  }
  const { fits: _, ...found } = best;
  return { ...found, pages: Math.ceil(count / (found.columns * found.rows)) };
}

/** The competition's species that someone has caught, in its own order. */
export function caughtSpecies(results, species = []) {
  const caught = new Set(
    results.flatMap((r) =>
      (r.fishes ?? []).filter((f) => f.weights > 0).map((f) => String(f.id)),
    ),
  );
  return species.filter((s) => caught.has(String(s.id)));
}

/** Width of a number (12 345) in ems of its text; the figures are bold. */
export function numberWidth(value) {
  const digits = String(Math.round(Number(value) || 0)).length;
  return digits * 0.66 + Math.floor((digits - 1) / 3) * 0.3;
}

/**
 * The caught species as columns, each as wide as its longest weight or its
 * label ("Hauki (g)" in smaller text), with space before it.
 * @returns {{ id, name: string, color: string, unit: string, width: number }[]}
 *   width in ems
 */
export function catchColumns(results, species) {
  const caught = caughtSpecies(results, species);
  const catches = results.map((r) => catchBySpecies(r, caught));
  return caught.map((s, i) => {
    const heaviest = Math.max(...catches.map((weights) => weights[i]));
    const label = Math.min(6, (String(s.name).length + 4) * 0.39 + 0.6);
    return {
      id: s.id,
      name: s.name,
      color: s.color,
      unit: unitOf(s),
      width: Math.max(numberWidth(heaviest) + 0.7, label),
    };
  });
}

/** A boat's catch in grams for each of `species`; 0 when it has none. */
export function catchBySpecies(result, species) {
  const weights = new Map(
    (result?.fishes ?? []).map((f) => [String(f.id), Number(f.weights) || 0]),
  );
  return species.map((s) => weights.get(String(s.id)) ?? 0);
}

/** Rows split into columns of `size`, read from top to bottom. */
export function columnsOf(rows, size) {
  const columns = [];
  for (let i = 0; i < rows.length; i += size) {
    columns.push(rows.slice(i, i + size));
  }
  return columns;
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
  "all",
  "standings",
  "biggest",
  "catch",
  "cup",
];
export const SCREEN_INTERVALS = [15, 30, 60, 120]; // seconds
// "all" is for large fields: larger text than in the standings, no catch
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
  const chosen = Array.isArray(s.views) ? s.views : DEFAULT_SETTINGS.views;
  let views = SCREEN_VIEWS.filter(
    (v) => chosen.includes(v) && available.includes(v),
  );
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
