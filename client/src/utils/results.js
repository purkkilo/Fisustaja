import { formatNumber, range } from "./format";

const winner_headers = [
  { title: "fish", key: "name" },
  { title: "boat-number", key: "boat_number" },
  { title: "captain-name", key: "captain_name" },
  { title: "weight", key: "weight" },
];

const all_fishes_headers = [
  { title: "placement", key: "placement" },
  { title: "boat-number", key: "boat_number" },
  { title: "captain-name", key: "captain_name" },
  { title: "fish", key: "name" },
  { title: "weight", key: "weight" },
];

const biggest_headers = [
  { title: "placement", key: "placement" },
  { title: "boat-number", key: "boat_number" },
  { title: "captain-name", key: "captain_name" },
  { title: "weight", key: "weight" },
];

export const headers = {
  winner: winner_headers,
  all: all_fishes_headers,
  fish: biggest_headers,
};

export function cupDictToArray(results, competitions, type) {
  const arr = [];
  let boat_number = 1;
  let missing_numbers = false;
  results.forEach((boat) => {
    let values = [];
    if (type === "cup_total_points") {
      values[0] = `${boat.final_placement}.`;
      values[1] = `(${boat.boat_number})`;
      values[2] = `${boat.captain_name}`;
      values[3] = `${boat.locality}`;
      let counter = 4;
      competitions.forEach((competition) => {
        if (boat.cup_results[competition.key_name]) {
          values[counter] = `${formatNumber(
            boat.cup_results[competition.key_name].points,
          )}p (${boat.cup_results[competition.key_name].placement}.)`;
        } else {
          values[counter] = "-";
        }
        counter++;
      });
      values[counter] = `${formatNumber(boat.cup_results["total"])}p`;
    }

    if (type === "signees") {
      if (boat.boat_number > boat_number) {
        // values[0] is bigger than the next boat_number should be, so there is a gap
        missing_numbers = true;
        for (let i of range(boat_number, boat.boat_number)) {
          // When the i reaches the value boat_number should be, add the next real row
          if (i === boat.boat_number) {
            values[0] = String(boat.boat_number);
            values[1] = boat.captain_name;
            values[2] = boat.temp_captain_name;
            values[3] = boat.locality;
            missing_numbers = false;
            // Else just push empty rows until then
          } else {
            boat_number++;
            arr.push([String(i) + "*", "", "", ""]);
          }
        }
      } else {
        values[0] = String(boat.boat_number);
        values[1] = boat.captain_name;
        values[2] = boat.temp_captain_name;
        values[3] = boat.locality;
      }
    }

    // If there are gaps in boat_numbers --> 1, 2, 4, 5, 7, etc.
    if (!missing_numbers) {
      boat_number++;
    }
    arr.push(values);
  });

  return arr;
}

// "Normaalikilpailu" results. Points, placements and cup points are the
// server's (server/utils/scoring.js): boats that came back in placement
// order, then the boats still on the water (no placement, no cup points).
export function calculateNormalResults(competition, signees) {
  const byNumber = (a, b) => Number(a.boat_number) - Number(b.boat_number);
  const placed = signees
    .filter((s) => s.placement != null)
    .sort((a, b) => a.placement - b.placement || byNumber(a, b));
  const onWater = signees
    .filter((s) => s.placement == null)
    .sort(
      (a, b) =>
        Number(b.total_points) - Number(a.total_points) || byNumber(a, b),
    );

  const normal_points = [];
  const normal_weights = [];
  [...placed, ...onWater].forEach((signee, index) => {
    const above = placed[index - 1];
    normal_points.push({
      placement: signee.placement ?? null,
      boat_number: signee.boat_number,
      captain_name: signee.captain_name,
      temp_captain_name: signee.temp_captain_name,
      locality: signee.locality,
      total_points: signee.total_points,
      cup_placement_points: Number(signee.cup_placement_points) || 0,
      cup_participation_points: Number(signee.cup_participation_points) || 0,
      cup_points_total: Number(signee.cup_points_total) || 0,
      // gap to the boat directly above: null for the leader and unplaced boats
      points_behind:
        signee.placement == null || !above
          ? null
          : Number(above.total_points) - Number(signee.total_points),
    });
    // For the data-table: one column per fish
    signee.fishes.forEach((f) => {
      signee[f.id] = f.weights;
    });
    normal_weights.push(signee);
  });

  return { signees: [...placed, ...onWater], normal_points, normal_weights };
}

/**
 * Team results: every member's points count, best team first, and equal
 * points share a placement. Three name columns; a fourth member and on are
 * listed in the last one.
 * @param {object[]} signees boats with their team and total_points
 */
export function calculateTeamResults(signees) {
  const teams = new Map();
  for (const signee of signees) {
    if (!signee.team || signee.team === "-") continue;
    if (!teams.has(signee.team)) teams.set(signee.team, []);
    teams.get(signee.team).push(signee);
  }
  const results = [...teams].map(([name, members]) => ({
    name,
    captain_name_1: members[0].captain_name,
    captain_name_2: members[1]?.captain_name ?? "-",
    captain_name_3:
      members
        .slice(2)
        .map((m) => m.captain_name)
        .join(", ") || "-",
    total_points: members.reduce(
      (sum, m) => sum + (Number(m.total_points) || 0),
      0,
    ),
  }));
  return rankByPoints(results);
}

/**
 * "Suurimmat kalat" and "Suurimmat saaliit": the heaviest first.
 * @param {{ name: string, weight: number }[]} catches one per boat and
 *   species, `name` is the species
 * @param {string | null} selected a species, "winners" (the heaviest of each
 *   species) or "all"
 * @param {string[]} species the competition's species, in order
 */
export function rankCatches(catches, selected, species) {
  const selected_fish = selected || "all";
  const ranked = (name) =>
    rankBy(name ? catches.filter((c) => c.name === name) : catches, "weight");
  if (selected_fish === "winners") {
    return {
      header: headers.winner,
      results: species.flatMap((name) => ranked(name).slice(0, 1)),
      selected_fish,
    };
  }
  return selected_fish === "all"
    ? { header: headers.all, results: ranked(), selected_fish }
    : { header: headers.fish, results: ranked(selected_fish), selected_fish };
}

/**
 * Copies of the rows with the biggest `field` first, each with its
 * placement. Equal ones share a placement: 1, 2, 2, 4...
 * @param {string} [placement] the field the placement goes to
 */
export function rankBy(rows, field, placement = "placement") {
  const value = (row) => Number(row[field]) || 0;
  const sorted = [...rows].sort((a, b) => value(b) - value(a));
  let last = 0;
  return sorted.map((row, index) => {
    if (!index || value(row) !== value(sorted[index - 1])) last = index + 1;
    return { ...row, [placement]: last };
  });
}

/** Boats by their points. */
export const rankByPoints = (boats) => rankBy(boats, "total_points");
