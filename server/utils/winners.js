const Cup = require("../models/Cup");
const Result = require("../models/Result");

/**
 * Adds the number of boats and the winners to each competition, for a list
 * that doesn't load the results: more than one winner after a tie, none
 * before the competition is finished or without any catch. `cup_public`: does
 * the cup have a page that everyone can open?
 */
async function withWinners(competitions) {
  const idOf = (c) => String(c._id);
  const [boats, firsts, cups] = await Promise.all([
    // counted by the database, which reads only the index
    Result.aggregate([
      { $match: { competition_id: { $in: competitions.map(idOf) } } },
      { $group: { _id: "$competition_id", count: { $sum: 1 } } },
    ]),
    Result.find(
      {
        competition_id: {
          $in: competitions.filter((c) => c.status === "final").map(idOf),
        },
        placement: 1,
      },
      "competition_id boat_number captain_name total_points",
    ).lean(),
    Cup.find({ isPublic: true }, "_id").lean(),
  ]);
  const publicCups = new Set(cups.map(idOf));

  const lists = new Map(
    competitions.map((c) => [idOf(c), { boats: 0, winners: [] }]),
  );
  for (const { _id, count } of boats) lists.get(_id).boats = count;
  for (const { competition_id, boat_number, captain_name, ...r } of firsts) {
    if (!(r.total_points > 0)) continue;
    lists.get(competition_id).winners.push({ boat_number, captain_name });
  }
  for (const { winners } of lists.values()) {
    winners.sort((a, b) => a.boat_number - b.boat_number);
  }
  return competitions.map((c) => ({
    ...c,
    ...lists.get(idOf(c)),
    cup_public: c.isCupCompetition !== false && publicCups.has(c.cup_id),
  }));
}

module.exports = { withWinners };
