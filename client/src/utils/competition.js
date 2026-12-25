import { validateTime } from "./format";

/** Date + "HH:mm" -> Date (local time) */
export function combineDateTime(date, time) {
  const d = new Date(date);
  const [h, m] = time.split(":").map(Number);
  d.setHours(h, m, 0, 0);
  return d;
}

/** Date -> "YYYY-MM-DD" in local time, for <input type="date"> */
export function toDateInput(date) {
  if (!date) return "";
  const d = new Date(date);
  if (isNaN(d)) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "YYYY-MM-DD" -> Date at local midnight (null when empty or invalid) */
export function fromDateInput(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text || "");
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/**
 * Checks the basic fields shared by "create competition" and "competition
 * settings". Returns translation keys of the problems found (empty = valid).
 */
export function competitionFieldErrors(f) {
  const errors = [];
  if (!f.name) errors.push("errors.missing-comp-name");
  if (!f.locality) errors.push("errors.missing-comp-locality");
  if (f.isCupCompetition) {
    if (!f.cup?._id) errors.push("errors.cup-not-selected");
    if (!f.placementPoints?.length)
      errors.push("errors.missing-placement-points");
    if (f.participationPoints === "" || f.participationPoints == null)
      errors.push("errors.missing-participation-points");
    if (!f.pointsMultiplier) errors.push("errors.missing-multiplier");
    else if (f.pointsMultiplier < 0.1) errors.push("errors.invalid-multiplier");
  }
  if (!f.startTime) errors.push("errors.missing-start-time");
  else if (!validateTime(f.startTime)) errors.push("errors.invalid-time");
  if (!f.endTime) errors.push("errors.missing-end-time");
  else if (!validateTime(f.endTime)) errors.push("errors.invalid-time");
  if (!f.startDate || isNaN(new Date(f.startDate)))
    errors.push("errors.missing-start-date");
  if (!f.endDate || isNaN(new Date(f.endDate)))
    errors.push("errors.missing-end-date");
  if (!errors.length) {
    const start = combineDateTime(f.startDate, f.startTime);
    const end = combineDateTime(f.endDate, f.endTime);
    if (end < start) errors.push("errors.invalid-times");
  }
  return errors;
}

/** The cup fields saved on a competition (placement points include the multiplier). */
export function cupFields(f) {
  const multiplier = Number(f.pointsMultiplier);
  return {
    cup_id: f.cup._id,
    cup_name: f.cup.name,
    cup_participation_points: Number(f.participationPoints),
    cup_placement_points: f.placementPoints.map((p, i) => ({
      placement: i + 1,
      points: Number(p.points) * multiplier,
    })),
    cup_points_multiplier: multiplier,
  };
}

/**
 * Fish species as rows of the settings form. A species keeps its id: the
 * saved catches refer to it, whatever the order or number of species.
 */
export function editableFishes(fishes) {
  const used = new Set();
  let next = nextFishId(fishes);
  return (fishes || []).map((fish) => {
    // a missing or repeated id can't be referred to: give it a new one
    const id = fish.id == null || used.has(fish.id) ? next++ : fish.id;
    used.add(id);
    return {
      id,
      name: fish.name,
      multiplier: Number(fish.multiplier),
      minsize: fish.minsize,
      weights: Number(fish.weights) || 0,
      color: fish.color,
    };
  });
}

/**
 * An id for a new species: above every species and every catch, so the
 * catches of a deleted species never become the new one's.
 */
export function nextFishId(fishes, results = []) {
  const caught = (results || []).flatMap((r) => r.fishes || []);
  const ids = [...(fishes || []), ...caught].map((f) => Number(f.id));
  return Math.max(-1, ...ids.filter(Number.isFinite)) + 1;
}

/** Cups for a list, the newest first: by year, then by when they were made. */
export function newestCupsFirst(cups) {
  const made = (cup) => new Date(cup.createdAt ?? 0).getTime() || 0;
  return [...(cups || [])].sort(
    (a, b) =>
      (Number(b.year) || 0) - (Number(a.year) || 0) ||
      made(b) - made(a) ||
      String(a.name).localeCompare(String(b.name)),
  );
}

/** The competition of a cup that started last (before `exceptId`), or null. */
export function latestCompetition(competitions, exceptId = null) {
  return (
    [...(competitions || [])]
      .filter((c) => c._id !== exceptId)
      .sort((a, b) => new Date(b.start_date) - new Date(a.start_date))[0] ??
    null
  );
}

/**
 * Settings to copy from an earlier competition: fish species with their
 * multipliers, minimum sizes and colours, and the cup points (placement
 * points as base points, without the cup multiplier).
 */
export function settingsFrom(competition) {
  const multiplier = Number(competition.cup_points_multiplier) || 1;
  return {
    isTeamCompetition: !!competition.isTeamCompetition,
    participationPoints: Number(competition.cup_participation_points) || 0,
    pointsMultiplier: multiplier,
    placementPoints: (competition.cup_placement_points || []).map((p, i) => ({
      placement: Number(p.placement) || i + 1,
      points: Math.round((Number(p.points) / multiplier) * 100) / 100,
    })),
    fishes: (competition.fishes || []).map((f) => ({
      name: f.name,
      multiplier: Number(f.multiplier),
      minsize: String(f.minsize ?? "0"),
      color: f.color,
    })),
  };
}

/** How many cups the dashboard shows before "show all". */
export const CUPS_AT_FIRST = 4;

/** Cups whose name and year have every word of the search, in any order. */
export function findCups(cups, search) {
  const words = (search ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  return cups.filter((cup) => {
    const text = `${cup.name} ${cup.year}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
