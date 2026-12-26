// Pure helpers of the weighing page (tested in weighing.test.js). The server
// scores a weighing (PUT /api/results/:id/weigh); these build what is sent.

/** Typed weights as a weighing: [{ id, weights }] in whole grams, no zeros. */
export function typedCatch(weights) {
  return weights
    .map((w) => ({ id: w.id, weights: parseInt(w.value) || 0 }))
    .filter((f) => f.weights > 0);
}

/** Points of a weighing's catch, before the server has scored it. */
export function catchPoints(fishes, species) {
  return (fishes ?? []).reduce((sum, caught) => {
    const fish = (species ?? []).find((f) => f.id === caught.id);
    return sum + (fish ? caught.weights * fish.multiplier : 0);
  }, 0);
}

/**
 * The species that weigh differently in two catches of a boat.
 * @returns {{ name: string, grams: [number, number] }[]}
 */
export function changedWeights(a, b, competition) {
  const weightOf = (fishes, id) =>
    Number((fishes ?? []).find((f) => f.id === id)?.weights) || 0;
  return (competition.fishes ?? [])
    .map(({ id, name }) => ({
      name,
      grams: [weightOf(a, id), weightOf(b, id)],
    }))
    .filter(({ grams: [mine, theirs] }) => mine !== theirs);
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

const searchText = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase();

/** The replacement captain's name, or "" ("-" is saved for none). */
export const tempCaptain = (boat) =>
  boat?.temp_captain_name && boat.temp_captain_name !== "-"
    ? boat.temp_captain_name
    : "";

/** The first of the crew whose name contains what is typed, or "". */
export function crewFound(boat, typed) {
  const text = searchText(typed);
  if (!text) return "";
  return (boat?.crew ?? []).find((n) => searchText(n).includes(text)) ?? "";
}

/**
 * Boats matching what is typed in the search field: numbers that start with
 * it, or captains, replacement captains and crew whose name contains it.
 * Empty: all boats.
 */
export function filterBoats(boats, typed) {
  const text = searchText(typed);
  if (!text) return boats;
  return boats.filter(
    (b) =>
      String(b.boat_number).startsWith(text) ||
      searchText(b.captain_name).includes(text) ||
      searchText(tempCaptain(b)).includes(text) ||
      !!crewFound(b, text),
  );
}

/**
 * The boat Enter opens. A number has to be the whole boat number (1 is not
 * boat 12); a name has to match one boat only.
 * @returns {{ boat: object | null, several: boolean }}
 */
export function boatToOpen(boats, typed) {
  const text = searchText(typed);
  if (!text) return { boat: null, several: false };
  if (/^\d+$/.test(text)) {
    const boat = boats.find((b) => Number(b.boat_number) === Number(text));
    return { boat: boat ?? null, several: false };
  }
  const found = filterBoats(boats, text);
  return {
    boat: found.length === 1 ? found[0] : null,
    several: found.length > 1,
  };
}
