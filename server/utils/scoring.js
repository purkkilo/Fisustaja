// Points, placements, cup points and the race-day status of a competition.
// The server is the only place these are calculated; the client shows them.
//
// Rules:
// - points = catch weight (g) x the species multiplier
// - only boats that have come back are placed; equal points share a
//   placement and the next one skips (1, 1, 3)
// - cup placement points (already multiplied by the cup multiplier when
//   saved) go to placed boats with more than 0 points
// - cup participation points go to every boat that came back, with or
//   without a catch; a boat still on the water gets no cup points

const STATUSES = ["draft", "signing", "weighing", "all-in", "final"];

const SCORE_FIELDS = [
  "total_points",
  "placement",
  "cup_placement_points",
  "cup_participation_points",
  "cup_points_total",
];

const num = (value) => Number(value) || 0;

/** Points of one result from its catch. Unknown species count 0. */
function resultPoints(result, competition) {
  const fishes = competition.fishes || [];
  return (result.fishes || []).reduce((sum, caught) => {
    const fish = fishes.find((f) => String(f.id) === String(caught.id));
    return sum + (fish ? num(caught.weights) * num(fish.multiplier) : 0);
  }, 0);
}

/**
 * Score fields of every result of a competition, by result _id.
 * @returns {Map<string, {total_points, placement, cup_placement_points, cup_participation_points, cup_points_total}>}
 */
function scoreCompetition(competition, results) {
  const isCup = !!competition.isCupCompetition;
  const placementPoints = isCup ? competition.cup_placement_points || [] : [];
  const participation = isCup ? num(competition.cup_participation_points) : 0;

  const scored = results.map((r) => ({
    id: String(r._id),
    returned: !!r.returned,
    total_points: resultPoints(r, competition),
  }));
  const placed = scored
    .filter((r) => r.returned)
    .sort((a, b) => b.total_points - a.total_points);

  const scores = new Map();
  let lastPoints = null;
  let lastPlacement = 0;
  placed.forEach((r, index) => {
    if (r.total_points !== lastPoints) {
      lastPlacement = index + 1;
      lastPoints = r.total_points;
    }
    const entry = placementPoints.find(
      (p) => num(p.placement) === lastPlacement,
    );
    const cupPlacement = entry && r.total_points > 0 ? num(entry.points) : 0;
    scores.set(r.id, {
      total_points: r.total_points,
      placement: lastPlacement,
      cup_placement_points: cupPlacement,
      cup_participation_points: participation,
      cup_points_total: cupPlacement + participation,
    });
  });
  for (const r of scored.filter((s) => !s.returned)) {
    scores.set(r.id, {
      total_points: r.total_points,
      placement: null,
      cup_placement_points: 0,
      cup_participation_points: 0,
      cup_points_total: 0,
    });
  }
  return scores;
}

/** The status the boats put the competition in ("final" is set by hand). */
function statusFromBoats(results) {
  if (!results.length) return "draft";
  const back = results.filter((r) => r.returned).length;
  if (back === 0) return "signing";
  return back === results.length ? "all-in" : "weighing";
}

/**
 * A competition's status. Documents saved before `status` still have
 * `state` / `isFinished`, which decide whether they are final.
 */
function currentStatus(competition, results) {
  const legacy =
    competition.state !== undefined || competition.isFinished !== undefined;
  const final = legacy
    ? !!competition.isFinished || competition.state === "ended"
    : competition.status === "final";
  return final ? "final" : statusFromBoats(results);
}

module.exports = {
  STATUSES,
  SCORE_FIELDS,
  resultPoints,
  scoreCompetition,
  statusFromBoats,
  currentStatus,
};
