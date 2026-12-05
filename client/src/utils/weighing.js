// Pure helpers of the weighing page (tested in weighing.test.js).

/**
 * The fields a weighing changes on a boat's result. Only these are sent to
 * the server (`$set`), so a weighing never overwrites signing details.
 * The first weighing time stays when a catch is corrected later.
 * @param {object} boat the boat's result as last loaded
 * @param {{ id: number, value: unknown }[]} weights typed weights per species
 * @param {{ reset?: boolean, now?: Date }} [options] reset: back on the water
 */
export function catchChanges(
  boat,
  weights,
  { reset = false, now = new Date() } = {},
) {
  if (reset) return { returned: false, fishes: [], weighed_at: null };
  const fishes = weights
    .map((w) => ({ id: w.id, weights: parseInt(w.value) || 0 }))
    .filter((f) => f.weights > 0);
  return {
    returned: true,
    fishes,
    weighed_at: boat.weighed_at || now.toISOString(),
  };
}

/**
 * The race-day state the competition should be in after a weighing, or
 * null when it shouldn't change (a finished competition stays finished).
 */
export function weighingState(competition, boats) {
  if (!competition || competition.isFinished || competition.state === "ended") {
    return null;
  }
  const state = boats.some((b) => !b.returned) ? "weighting" : "all-finished";
  return competition.state === state ? null : state;
}
