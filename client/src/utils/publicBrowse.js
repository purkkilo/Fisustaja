// Groups for the public browse page (/public-results without an id).
import {
  competitionPhase,
  competitionStatus,
  isFinal,
  isWeighing,
} from "./competitionStatus";

/**
 * What is on now and what is next, the soonest first:
 * - live: running by the clock, or being weighed, and not finished
 * - upcoming: not started yet, the next `upcomingCount`
 */
export function browseGroups(
  competitions,
  now = new Date(),
  { upcomingCount = 3 } = {},
) {
  const live = [];
  const upcoming = [];
  for (const c of competitions || []) {
    if (isFinal(c)) continue;
    const phase = competitionPhase(c, now);
    if (phase === "running" || isWeighing(c)) live.push(c);
    else if (phase === "before") upcoming.push(c);
  }
  const byStart = (a, b) => new Date(a.start_date) - new Date(b.start_date);
  return {
    live: live.sort(byStart),
    upcoming: upcoming.sort(byStart).slice(0, upcomingCount),
  };
}

/** The text of a link to a competition: before the race it has no results. */
export const openingText = (competition) =>
  competitionStatus(competition).key === "upcoming"
    ? "public-page.open-race"
    : "public-page.open-results";

/**
 * How often the page asks for the list again: often when something in it is
 * on now. At other times it hardly changes.
 */
export const listRefreshMs = ({ live }) =>
  live.length ? 60 * 1000 : 15 * 60 * 1000;

const yearOf = (c) => new Date(c.start_date).getFullYear();

/**
 * The years with competitions, the newest first, and the one to open: that
 * of the latest competition that has started, so next year's first one
 * doesn't hide this year's results.
 */
export function competitionYears(competitions, now = new Date()) {
  const newestFirst = (list) =>
    [...new Set(list.map(yearOf))].sort((a, b) => b - a);
  const years = newestFirst(competitions);
  const started = competitions.filter((c) => new Date(c.start_date) <= now);
  return { years, latest: newestFirst(started)[0] ?? years.at(-1) ?? null };
}

/** The year's competitions for RacesTable, the newest first. */
export function racesOfYear(competitions, year) {
  return competitions
    .filter((c) => yearOf(c) === year)
    .sort((a, b) => new Date(b.start_date) - new Date(a.start_date))
    .map((c) => ({ ...c, final: isFinal(c), winners: c.winners ?? [] }));
}

/** Competitions of each cup: { [cup_id]: { done, total } } */
export function cupProgress(competitions) {
  const progress = {};
  for (const c of competitions || []) {
    if (!c.cup_id) continue;
    const entry = (progress[c.cup_id] ??= { total: 0, done: 0 });
    entry.total++;
    if (isFinal(c)) entry.done++;
  }
  return progress;
}

/** Cups grouped by year, the newest year first: [{ year, cups }] */
export function cupsByYear(cups) {
  const years = new Map();
  for (const cup of cups || []) {
    const year = String(cup.year ?? "");
    if (!years.has(year)) years.set(year, []);
    years.get(year).push(cup);
  }
  return [...years]
    .map(([year, list]) => ({
      year,
      cups: list.sort((a, b) => a.name.localeCompare(b.name, "fi")),
    }))
    .sort((a, b) => Number(b.year) - Number(a.year));
}
