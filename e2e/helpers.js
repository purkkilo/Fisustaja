const { expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");

const RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** A cup, a competition in it and weighed boats, straight through the API. */
async function addCompetition(request, name) {
  const post = async (url, item) => {
    const res = await request.post(url, { data: [item] });
    expect(res.status(), await res.text()).toBe(201);
    return (await res.json()).data._id;
  };
  const cup_id = await post("/api/cups", {
    name,
    year: "2026",
    isPublic: true,
    meaningful_competitions: -1,
  });
  const fish = (id, name, color) => ({
    id,
    name,
    color,
    multiplier: id + 1,
    minsize: "40",
    weights: 0,
  });
  const id = await post("/api/competitions", {
    name,
    locality: "Kuopio",
    start_date: new Date(Date.now() - 36e5).toISOString(),
    end_date: new Date(Date.now() + 36e5).toISOString(),
    start_time: "08:00",
    end_time: "16:00",
    isPublic: true,
    isTeamCompetition: false,
    isCupCompetition: true,
    cup_id,
    cup_points_multiplier: 1,
    cup_participation_points: 5,
    cup_placement_points: [{ placement: 1, points: 50 }],
    fishes: [
      fish(0, "Hauki", "#EF5350"),
      fish(1, "Kuha", "#66BB6A"),
      fish(2, "Ahven", "#42A5F5"),
    ],
  });
  for (const n of [1, 2, 3, 4]) {
    await post("/api/results", {
      competition_id: id,
      boat_number: n,
      captain_name: `Kippari ${n}`,
      temp_captain_name: n === 2 ? "Varakippari" : "-",
      locality: "Kuopio",
      starting_place: "-",
      team: "-",
      returned: n < 4,
      fishes: n < 4 ? [{ id: 0, weights: 1000 * n }] : [],
    });
  }
  return { id, cup_id };
}

/** axe finds no accessibility faults on the page. */
async function expectAccessible(page, name) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(RULES)
    .analyze();
  const found = violations.flatMap(({ id, nodes }) =>
    nodes.map((node) => `${name}: ${id} ${node.target} ${node.html}`),
  );
  expect.soft(found).toEqual([]);
}

module.exports = { addCompetition, expectAccessible };
