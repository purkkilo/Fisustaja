// The cup standings on the server, for the records and the link previews.
// The cup's own page counts them in the browser, where the visitor can choose
// what counts (client/src/utils/cupResults.js): a client test checks that
// both give the same.
const num = (value) => Number(value) || 0;

/**
 * @param {object[]} competitions the ones that count, oldest first
 * @param {object[]} results the boats of at least those competitions
 * @param {{ signees?: object[], meaningful_competitions?: number }} cup
 *   how many of a boat's best competitions count in full (none or -1: all);
 *   the rest give participation points
 * @returns {{ boat_number: number, captain_name: string, points: number,
 *   placement: number }[]} the best boat first; equal points share a placement
 */
function cupStandings(competitions, results, cup) {
  const byId = new Map(competitions.map((c) => [String(c._id), c]));
  const inOrder = [...byId.keys()];
  const boats = new Map();
  const counted = results
    .filter((r) => r.returned && r.placement && byId.has(r.competition_id))
    .sort(
      (a, b) =>
        inOrder.indexOf(a.competition_id) - inOrder.indexOf(b.competition_id),
    );
  for (const result of counted) {
    const number = num(result.boat_number);
    if (!boats.has(number)) {
      const signee = (cup.signees || []).find(
        (s) => num(s?.boat_number) === number,
      );
      boats.set(number, {
        boat_number: number,
        captain_name: signee?.captain_name ?? result.captain_name,
        races: [],
      });
    }
    boats.get(number).races.push({
      points: num(result.cup_points_total),
      participation: num(
        byId.get(result.competition_id).cup_participation_points,
      ),
    });
  }

  const limit = num(cup.meaningful_competitions);
  const standings = [...boats.values()].map(({ races, ...boat }) => {
    races.sort((a, b) => b.points - a.points);
    return {
      ...boat,
      points: races.reduce(
        (sum, race, i) =>
          sum + (limit > 0 && i >= limit ? race.participation : race.points),
        0,
      ),
    };
  });
  standings.sort(
    (a, b) => b.points - a.points || a.boat_number - b.boat_number,
  );
  let placement = 0;
  return standings.map((boat, i) => {
    if (boat.points !== standings[i - 1]?.points) placement = i + 1;
    return { ...boat, placement };
  });
}

module.exports = { cupStandings };
