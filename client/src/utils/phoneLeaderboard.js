import { formatNumber } from "./format";
import { unitOf } from "./species";

// Rows of the phone leaderboard (PhoneLeaderboard.vue). The list follows
// the same view switch and search box as the full table.

const shown = (v) => v != null && v !== "" && v !== "-";

/**
 * @param {object[]} rows normal_points: leaderboard order, with cup points
 * @param {{ view?: "fishes"|"points"|"signees-signed", weights?: object[],
 *   fishes?: object[], search?: string, showCup?: boolean,
 *   started?: boolean }} options
 *   weights: normal_weights (a column per fish id), fishes: the species
 * @returns {{ key, placement, captain, boat, details: object[], points }[]}
 *   details are { key, params } translation parts, or { text }
 */
export function phoneLeaderboardRows(
  rows,
  {
    view = "fishes",
    weights = [],
    fishes = [],
    search = "",
    showCup = false,
    started = true,
  } = {},
) {
  const text = String(search || "")
    .trim()
    .toLowerCase();
  const matches = (r) =>
    !text ||
    [r.boat_number, r.captain_name, r.temp_captain_name, r.locality].some(
      (v) => shown(v) && String(v).toLowerCase().includes(text),
    );

  return rows.filter(matches).map((r) => {
    const details = [];
    if (view === "signees-signed") {
      if (shown(r.locality)) details.push({ text: r.locality });
      if (shown(r.temp_captain_name)) {
        details.push({
          key: "phone-board.temp",
          params: { name: r.temp_captain_name },
        });
      }
    } else if (view === "fishes") {
      const catchRow = weights.find(
        (w) => Number(w.boat_number) === Number(r.boat_number),
      );
      for (const fish of fishes) {
        const grams = Number(catchRow?.[fish.id]) || 0;
        if (grams)
          details.push({
            text: `${fish.name} ${formatNumber(grams)} ${unitOf(fish)}`,
          });
      }
      if (!details.length && r.placement != null) {
        details.push({ key: "phone-board.no-catch" });
      }
    } else if (showCup && r.placement != null) {
      details.push({
        key: "phone-board.cup",
        params: { n: r.cup_points_total },
      });
    }
    if (started && r.placement == null) {
      details.push({ key: "public-page.on-water" });
    }
    return {
      key: r.boat_number,
      placement: r.placement ?? null,
      captain: r.captain_name,
      boat: r.boat_number,
      details,
      points: Number(r.total_points) || 0,
    };
  });
}
