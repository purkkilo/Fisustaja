// Pure helpers of the weighing page (tested in weighing.test.js). The server
// scores a weighing (PUT /api/results/:id/weigh); these build what is sent.

// Heavier ones are asked about before saving. Of the boats in the real
// competitions one in a hundred has had over 50 kg of a species, and the
// biggest single fish has been 13 kg.
export const HEAVY_CATCH = 50000;
export const HEAVY_FISH = 25000;
// the server refuses more (server/utils/weighing.js)
export const MAX_GRAMS = 1000000;

/** What is left of the text typed in a weight field: digits, comma and dot. */
export const weightText = (value) =>
  String(value ?? "").replace(/[^\d.,]/g, "");

/** "1,5": probably kilos, and not grams in any case. */
export const isDecimal = (value) =>
  typeof value === "string" && /[.,]/.test(value);

/** Typed grams; 0 for an empty field and for what isn't whole grams. */
export const gramsOf = (value) =>
  isDecimal(value) ? 0 : Math.trunc(Number(value)) || 0;

/** "1,5" and "1.500" as kilos in grams (1500), or null. */
export function kilosAsGrams(value) {
  const [, kilos, rest] = /^(\d+)[.,](\d{1,3})$/.exec(value ?? "") ?? [];
  return kilos ? Number(kilos) * 1000 + Number(rest.padEnd(3, "0")) : null;
}

/** Typed weights as a weighing: [{ id, weights }] in whole grams, no zeros. */
export function typedCatch(weights) {
  return weights
    .map((w) => ({ id: w.id, weights: gramsOf(w.value) }))
    .filter((f) => f.weights > 0);
}

/**
 * What is wrong or unlikely in the typed weights.
 * @param {{ id, name: string, value: unknown }[]} weights the catch
 * @param {{ name: string | null, value: unknown }} biggest the single fish
 * @param {{ id, weights: number }[]} saved the boat's catch before: what was
 *   accepted once isn't asked about again
 * @returns {{ problem: "not-grams" | "too-heavy" | null,
 *   heavy: { name: string, grams: number, single: boolean }[] }}
 */
export function checkWeights(weights, biggest, saved = []) {
  const typed = [
    ...weights.map((w) => ({
      name: w.name,
      value: w.value,
      limit: HEAVY_CATCH,
      before: saved.find((f) => f.id === w.id)?.weights,
      single: false,
    })),
    { ...biggest, limit: HEAVY_FISH, single: true },
  ].map((w) => ({ ...w, grams: gramsOf(w.value) }));
  const problem = typed.some((w) => isDecimal(w.value))
    ? "not-grams"
    : typed.some((w) => w.grams > MAX_GRAMS)
      ? "too-heavy"
      : null;
  return {
    problem,
    heavy: typed
      .filter((w) => w.grams > w.limit && w.grams !== Number(w.before))
      .map(({ name, grams, single }) => ({ name, grams, single })),
  };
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
