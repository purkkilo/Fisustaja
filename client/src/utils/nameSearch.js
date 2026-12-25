// Search of the public results by name (/public-names). The server does the
// searching: server/utils/nameSearch.js.
import { placementCounts } from "./nameStats";

/** At least three letters, like the server asks for. */
export const searchable = (text) =>
  (String(text ?? "").match(/\p{L}/gu) || []).length >= 3;

/**
 * The address with everyone's results of this name.
 * @param {string} own the picked results, from encodeIds()
 */
export const nameRoute = (name, own) => ({
  name: "PublicNames",
  query: name ? { name, ...(own && { own }) } : {},
});

const key = (place) =>
  String(place ?? "")
    .trim()
    .toLowerCase();

/** Is the result from this place? No place: all of them are. */
export const fromPlace = (row, place) =>
  !place || key(row.locality) === key(place);

/**
 * The places in the results, most results first: they tell apart people with
 * the same name.
 * @returns {{ name: string, count: number }[]}
 */
export function placesOf(rows) {
  const places = new Map();
  for (const { locality } of rows) {
    const id = key(locality);
    if (!id || id === "-") continue;
    const place = places.get(id) || { name: locality.trim(), count: 0 };
    place.count++;
    places.set(id, place);
  }
  return [...places.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name, "fi"),
  );
}

/**
 * Key numbers of the results (placementCounts tells which placements count).
 * @returns {{ competitions: number, best: number | null, wins: number }}
 */
export function summaryOf(rows) {
  const placements = rows.filter(placementCounts).map((r) => r.placement);
  return {
    competitions: new Set(rows.map((r) => r.competition._id)).size,
    best: placements.length ? Math.min(...placements) : null,
    wins: placements.filter((p) => p === 1).length,
  };
}
