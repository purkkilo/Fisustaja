// CompetitionLayout loads the competition and its boats, and then opens the
// page under it. That page takes them from here instead of asking again. Only
// the first page does: anything may have been saved before the next one opens.
let loaded = null;

/** @param {object | null} competition with its boats (signees); null: forget */
export function rememberLoaded(competition) {
  loaded = competition && structuredClone(competition);
}

/** @returns {object | null} the competition, when it was loaded just now */
export function takeLoaded(id) {
  const taken = loaded?._id === id ? loaded : null;
  loaded = null;
  return taken;
}
