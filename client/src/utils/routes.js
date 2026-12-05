// Addresses of competition and cup pages. The id is in the address, so a
// page can be reloaded, bookmarked or opened in another tab.

export const COMPETITION_PAGES = [
  "overview",
  "signing",
  "weighing",
  "results",
  "settings",
];

/** "/c/<id>/<page>" */
export function competitionPath(id, page = "overview", query = null) {
  const path = `/c/${id}/${page}`;
  return query ? { path, query } : path;
}

/** "/cups/<id>" */
export function cupPath(id) {
  return `/cups/${id}`;
}

// Addresses before the id was in the address: page names by old path
export const LEGACY_COMPETITION_PATHS = {
  "/overview": "overview",
  "/signing": "signing",
  "/weighting": "weighing",
  "/results": "results",
  "/comp-settings": "settings",
};

const LAST_COMPETITION = "competition";
const LAST_CUP = "cup";

function read(key) {
  try {
    const value = localStorage.getItem(key);
    if (!value) return null;
    // the competition used to be stored as JSON ({ _id, ... }), the cup as an id
    return value.startsWith("{") ? (JSON.parse(value)._id ?? null) : value;
  } catch {
    return null;
  }
}

/** Remember the competition (and its cup) last opened, for old bookmarks. */
export function rememberCompetition(competition) {
  if (!competition?._id) return;
  localStorage.setItem(LAST_COMPETITION, competition._id);
  if (competition.cup_id) localStorage.setItem(LAST_CUP, competition.cup_id);
}

export function rememberCup(id) {
  if (id) localStorage.setItem(LAST_CUP, id);
}

export function forgetCompetition(id) {
  if (!id || read(LAST_COMPETITION) === id) {
    localStorage.removeItem(LAST_COMPETITION);
  }
}

export const lastCompetitionId = () => read(LAST_COMPETITION);
export const lastCupId = () => read(LAST_CUP);

/** Where an old address goes: the last competition's page, or the dashboard. */
export function legacyRedirect(oldPath, lastId = lastCompetitionId()) {
  const page = LEGACY_COMPETITION_PATHS[oldPath];
  return lastId && page ? competitionPath(lastId, page) : "/dashboard";
}
