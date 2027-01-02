// Test helper: results scored by the server's own rules, so the client
// tests run on the same numbers the API would send.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { scoreCompetition } = require("../../../server/utils/scoring.js");
export const {
  cupStandings,
} = require("../../../server/utils/cupStandings.js");

/** Results of `competitions` (matched by competition_id) with their scores. */
export function scored(competitions, results) {
  const list = Array.isArray(competitions) ? competitions : [competitions];
  return results.map((r, index) => {
    const competition = list.find((c) => c._id === r.competition_id) ?? list[0];
    const same = results
      .map((x, i) => ({ _id: `r${i}`, ...x }))
      .filter((x) => (x.competition_id ?? null) === (r.competition_id ?? null));
    const score = scoreCompetition(
      { isCupCompetition: true, ...competition },
      same,
    ).get(`r${index}`);
    return { ...r, ...score };
  });
}
