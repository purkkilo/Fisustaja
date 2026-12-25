// Competition status, phase and countdown helpers shared by the dashboard
// and the competition header. Pure functions: pass `now` in tests.

const DAY_MS = 24 * 60 * 60 * 1000;

/** "before" | "running" | "ended" by the competition's start and end time. */
export function competitionPhase(competition, now = new Date()) {
  const start = new Date(competition.start_date);
  const end = new Date(competition.end_date);
  if (now < start) return "before";
  if (now <= end) return "running";
  return "ended";
}

// The server keeps `status`: draft -> signing -> weighing -> all-in -> final

/** Has the organizer finished the competition? */
export const isFinal = (competition) => competition?.status === "final";

/** Are boats being weighed, or all of them back but not finished yet? */
export const isWeighing = (competition) =>
  competition?.status === "weighing" || competition?.status === "all-in";

/**
 * Status shown as a chip. `color` is a theme colour: the step colours
 * signing / weighing / results, or "muted" for an unfinished competition.
 * Before weighing starts, the clock tells upcoming, running and overdue apart.
 * @returns {{ key: string, label: string, color: string }}
 */
export function competitionStatus(competition, now = new Date()) {
  const status = (key, color) => ({ key, label: `comp-status.${key}`, color });
  if (isFinal(competition)) return status("finished", "results");
  if (competition.status === "weighing") return status("weighing", "weighing");
  if (competition.status === "all-in") {
    return status("all-returned", "weighing");
  }
  const phase = competitionPhase(competition, now);
  if (phase === "ended") return status("unfinished", "muted");
  if (phase === "running") return status("running", "weighing");
  return status("upcoming", "signing");
}

/** The race-day step that needs attention for a status key from competitionStatus. */
export function activeStep(statusKey) {
  if (statusKey === "finished") return "results";
  if (statusKey === "upcoming") return "signing";
  return "weighing";
}

const sameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/**
 * The competition to show as "today" on the dashboard: one that is running,
 * or one that starts or ends today and isn't finished (weighing often goes
 * on after the end time). Running ones and ones being weighed come first,
 * and tests only when there is nothing else.
 */
export function pickTodaysCompetition(competitions, now = new Date()) {
  const rank = (c) => {
    if (competitionPhase(c, now) === "running") return 0;
    if (isWeighing(c)) return 1;
    return 2;
  };
  const candidates = (competitions || []).filter((c) => {
    if (isFinal(c)) return false;
    const start = new Date(c.start_date);
    const end = new Date(c.end_date);
    return (
      competitionPhase(c, now) === "running" ||
      sameDay(start, now) ||
      sameDay(end, now)
    );
  });
  candidates.sort(
    (a, b) =>
      !!a.isTest - !!b.isTest ||
      rank(a) - rank(b) ||
      new Date(a.start_date) - new Date(b.start_date),
  );
  return candidates[0] ?? null;
}

/** The next competition that hasn't started yet, or null. */
export function nextCompetition(competitions, now = new Date()) {
  return (
    (competitions || [])
      .filter((c) => new Date(c.start_date) > now)
      .sort((a, b) => new Date(a.start_date) - new Date(b.start_date))[0] ??
    null
  );
}

/**
 * Countdown text: "1:42" (h:mm), or "3 pv 4:05" when over a day.
 * Rounds up to the next minute so "0:00" only shows when time is up.
 */
export function formatRemaining(ms, dayUnit = "pv") {
  const minutes = Math.max(0, Math.ceil(ms / 60000));
  const days = Math.floor(minutes / (DAY_MS / 60000));
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = String(minutes % 60).padStart(2, "0");
  return days ? `${days} ${dayUnit} ${hours}:${mins}` : `${hours}:${mins}`;
}

/**
 * What the countdown shows for a competition at `now`.
 * @returns {{ phase, labelKey, text }} text is empty once it has ended
 */
export function competitionClock(competition, now = new Date(), dayUnit) {
  const phase = competitionPhase(competition, now);
  if (phase === "before") {
    return {
      phase,
      labelKey: "timer.to-start",
      text: formatRemaining(new Date(competition.start_date) - now, dayUnit),
    };
  }
  if (phase === "running") {
    return {
      phase,
      labelKey: "timer.comp-left",
      text: formatRemaining(new Date(competition.end_date) - now, dayUnit),
    };
  }
  return { phase, labelKey: "timer.comp-ended", text: "" };
}
