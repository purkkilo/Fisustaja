// The weights being typed on the weighing page, kept in localStorage in case
// the page is reloaded or the browser closes before they are saved. One per
// competition: only one boat is on the scale at a time.

const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const keyOf = (competitionId) => `weighing-draft:${competitionId}`;

/** @param {{ user_id, boat_id, weights: { id, value, parts }[], biggestFishName, biggestFishWeight }} draft */
export function saveDraft(competitionId, draft) {
  try {
    localStorage.setItem(
      keyOf(competitionId),
      JSON.stringify({ ...draft, at: Date.now() }),
    );
  } catch (err) {
    console.error(err); // no storage: the weights are only on the page
  }
}

/** The user's own draft from the last day, or null. */
export function readDraft(competitionId, userId) {
  try {
    const draft = JSON.parse(localStorage.getItem(keyOf(competitionId)));
    const fresh = draft && Date.now() - draft.at < MAX_AGE_MS;
    return fresh && draft.user_id === userId ? draft : null;
  } catch {
    return null;
  }
}

export function removeDraft(competitionId) {
  try {
    localStorage.removeItem(keyOf(competitionId));
  } catch {
    // no storage, nothing to remove
  }
}
