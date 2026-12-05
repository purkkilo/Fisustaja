// Pure helpers of the weighing page (tested in weighing.test.js). The server
// scores a weighing (PUT /api/results/:id/weigh); these build what is sent.

/** Typed weights as a weighing: [{ id, weights }] in whole grams, no zeros. */
export function typedCatch(weights) {
  return weights
    .map((w) => ({ id: w.id, weights: parseInt(w.value) || 0 }))
    .filter((f) => f.weights > 0);
}

/** The weighing that puts a boat back as it is now (for "Undo"). */
export function undoWeighing(boat) {
  return boat.returned
    ? {
        fishes: (boat.fishes || []).map((f) => ({
          id: f.id,
          weights: f.weights,
        })),
      }
    : { returned: false };
}

/**
 * Boats matching what is typed in the boat number field: numbers that
 * start with it, or captains whose name contains it. Empty: all boats.
 */
export function filterBoats(boats, typed) {
  const text = String(typed ?? "")
    .trim()
    .toLowerCase();
  if (!text) return boats;
  return boats.filter(
    (b) =>
      String(b.boat_number).startsWith(text) ||
      String(b.captain_name ?? "")
        .toLowerCase()
        .includes(text),
  );
}
