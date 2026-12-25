// Groups for the public browse page (/public-results without an id).
import { competitionPhase, isFinal, isWeighing } from "./competitionStatus";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Public competitions in three groups, each newest-relevant first:
 * - live: running by the clock, or being weighed, and not finished
 * - recent: finished (or over) within `recentDays`, at most `recentCount`
 * - upcoming: not started yet, the next `upcomingCount`
 */
export function browseGroups(
  competitions,
  now = new Date(),
  { recentDays = 60, recentCount = 9, upcomingCount = 3 } = {},
) {
  const live = [];
  const recent = [];
  const upcoming = [];
  for (const c of competitions || []) {
    const phase = competitionPhase(c, now);
    if (!isFinal(c) && (phase === "running" || isWeighing(c))) {
      live.push(c);
    } else if (phase === "before" && !isFinal(c)) {
      upcoming.push(c);
    } else if (now - new Date(c.end_date) <= recentDays * DAY_MS) {
      recent.push(c);
    }
  }
  const byStart = (a, b) => new Date(a.start_date) - new Date(b.start_date);
  return {
    live: live.sort(byStart),
    recent: recent
      .sort((a, b) => new Date(b.end_date) - new Date(a.end_date))
      .slice(0, recentCount),
    upcoming: upcoming.sort(byStart).slice(0, upcomingCount),
  };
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
