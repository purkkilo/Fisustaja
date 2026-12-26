// What is being typed on the weighing and signing pages, kept in localStorage
// in case the page is reloaded or the browser closes before it is saved. One
// per competition and page: only one boat is in the form at a time.

const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const keyOf = (page, competitionId) => `${page}-draft:${competitionId}`;

/**
 * @param {"weighing" | "signing"} page
 * @param {string} competitionId
 * @param {{ user_id: string }} draft with what is typed on the page
 */
export function saveDraft(page, competitionId, draft) {
  try {
    localStorage.setItem(
      keyOf(page, competitionId),
      JSON.stringify({ ...draft, at: Date.now() }),
    );
  } catch (err) {
    console.error(err); // no storage: it is only on the page
  }
}

/** The user's own draft from the last day, or null. */
export function readDraft(page, competitionId, userId) {
  try {
    const draft = JSON.parse(localStorage.getItem(keyOf(page, competitionId)));
    const fresh = draft && Date.now() - draft.at < MAX_AGE_MS;
    return fresh && draft.user_id === userId ? draft : null;
  } catch {
    return null;
  }
}

export function removeDraft(page, competitionId) {
  try {
    localStorage.removeItem(keyOf(page, competitionId));
  } catch {
    // no storage, nothing to remove
  }
}
