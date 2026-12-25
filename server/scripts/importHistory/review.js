// The list of what the organizer should check after an import.
const { inText, similarNames } = require("./clean");

const yearOf = (cup) => Number(cup.year);

/**
 * Compares every cup's standings, counted by the app's rules, with the
 * printed table: the totals, and the names the standings show.
 * @returns {{ year, rows, wrong: { boat_number, text, printed, app }[],
 *   names: { boat_number, text, app }[] }[]}
 */
function cupDifferences(tables, { cups, competitions, results }) {
  return cups
    .map((cup) => {
      const year = yearOf(cup);
      const counted = competitions.filter(
        (c) => c.cup_id === String(cup._id) && c.status === "final",
      );
      const participation = new Map(
        counted.map((c) => [
          String(c._id),
          Number(c.cup_participation_points) || 0,
        ]),
      );
      const byBoat = new Map();
      const captains = new Map();
      for (const r of results) {
        if (!participation.has(r.competition_id)) continue;
        const list = byBoat.get(r.boat_number) ?? [];
        list.push({
          points: r.cup_points_total,
          least: participation.get(r.competition_id),
        });
        byBoat.set(r.boat_number, list);
        captains.set(r.boat_number, r.captain_name);
      }
      // the standings show the name of the cup's list, when it has the boat
      for (const s of cup.signees ?? []) {
        if (captains.has(s.boat_number)) {
          captains.set(s.boat_number, s.captain_name);
        }
      }
      const best =
        cup.meaningful_competitions > 0
          ? cup.meaningful_competitions
          : Infinity;
      const total = (number) =>
        (byBoat.get(number) ?? [])
          .sort((a, b) => b.points - a.points)
          .reduce((sum, r, i) => sum + (i < best ? r.points : r.least), 0);
      const rows = tables.get(year) ?? [];
      return {
        year,
        rows: rows.length,
        wrong: rows
          .map((row) => ({
            boat_number: row.boat_number,
            text: row.text,
            printed: row.total,
            app: total(row.boat_number),
          }))
          .filter((row) => Math.abs(row.printed - row.app) > 0.01),
        names: rows
          .filter((row) => captains.has(row.boat_number))
          .map((row) => ({
            boat_number: row.boat_number,
            text: row.text,
            app: captains.get(row.boat_number),
          }))
          .filter((row) => !inText(row.app, row.text)),
      };
    })
    .sort((a, b) => a.year - b.year);
}

const table = (head, rows) =>
  rows.length
    ? [
        `| ${head.join(" | ")} |`,
        `|${head.map(() => "---").join("|")}|`,
        ...rows.map((r) => `| ${r.map((v) => v ?? "").join(" | ")} |`),
        "",
      ]
    : ["Nothing.", ""];

const REASONS = {
  corrections: "chosen by hand",
  table: "the cup table's number",
  shared: "two boats had the same number",
  free: "no number found",
};

/** Each corrected captain once: [was, now, how many results]. */
function renamed(changed) {
  const counts = new Map();
  for (const { collection, before, after } of changed) {
    if (collection !== "results" || !after.captain_name) continue;
    const key = [before.captain_name, after.captain_name].join("|");
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].map(([key, count]) => [...key.split("|"), count]);
}

/** @returns {string} Markdown */
function reviewText({ plan, changed, cups }) {
  const { open, competitions, results } = plan;
  const years = new Map(competitions.map((c) => [c._id, c.year]));
  const pairs = similarNames(results, (r) => years.get(r.competition_id)).sort(
    (a, b) => b.sameBoat - a.sameBoat || a.common.localeCompare(b.common, "fi"),
  );
  const names = (list) =>
    table(
      ["Written once or rarely", "Times", "More common", "Times"],
      list.map((p) => [p.rare, p.counts[0], p.common, p.counts[1]]),
    );
  const numbers = open.numbers.filter((n) => n.why !== "year");
  return [
    "# To check after the import",
    "",
    "Corrections go to `import/corrections.json`; then run the import again.",
    "",
    `## Dates (${open.dates.length})`,
    "",
    "These are likely but not certain. Without any date the competition has",
    'a temporary one, and "(päivä puuttuu)" in its name.',
    "",
    ...table(
      ["Competition", "Id", "Likely"],
      open.dates.map((d) => [d.label, d.id, d.guess]),
    ),
    `## Names that are probably the same person (${pairs.length})`,
    "",
    "These were not changed. These had the same boat number in the same year:",
    "",
    ...names(pairs.filter((p) => p.sameBoat)),
    "These only look alike, and may be two people:",
    "",
    ...names(pairs.filter((p) => !p.sameBoat)),
    `## Boat numbers that were changed or chosen (${numbers.length})`,
    "",
    ...table(
      ["Competition", "Captain", "Printed", "Now", "Why", ""],
      numbers.map((n) => [
        n.label,
        n.captain,
        n.old ?? "–",
        n.boat_number,
        REASONS[n.why],
        n.sure ? "" : "**guess**",
      ]),
    ),
    `${open.numbers.length - numbers.length} more were missing and found in the same year's other results.`,
    "",
    "## Competitions with points instead of grams",
    "",
    ...table(
      ["Competition", "Columns"],
      open.points.map((p) => [p.label, p.species.join(", ")]),
    ),
    "## Biggest fishes left out",
    "",
    ...table(
      ["Competition", "Captain", "Fish"],
      open.fishes.map((f) => [f.label, f.captain, `${f.name} ${f.weight} g`]),
    ),
    "## Changed in the app's own competitions and cups",
    "",
    ...table(
      ["What", "Changed"],
      changed
        .filter((c) => !["results", "fishes"].includes(c.collection))
        .map((c) => [c.name, Object.keys(c.after).join(", ")]),
    ),
    "Names corrected in the app's own results:",
    "",
    ...table(["Was", "Now", "Results"], renamed(changed)),
    "## Cup totals that differ from the printed table",
    "",
    ...cups.flatMap((c) => [
      `### ${c.year}: ${c.rows - c.wrong.length} / ${c.rows} the same`,
      "",
      ...(c.wrong.length
        ? table(
            ["Boat", "Printed as", "Printed", "App"],
            c.wrong.map((w) => [w.boat_number, w.text, w.printed, w.app]),
          )
        : []),
    ]),
    "## Captains whose name differs from the printed table",
    "",
    ...table(
      ["Year", "Boat", "Printed as", "App"],
      cups.flatMap((c) =>
        c.names.map((n) => [c.year, n.boat_number, n.text, n.app]),
      ),
    ),
    `## Boats added from the cup tables, without a catch (${open.added.length})`,
    "",
    ...table(
      ["Competition", "Boat", "Captain", "Place"],
      open.added.map((a) => [
        a.label,
        a.boat_number,
        a.captain_name,
        a.locality,
      ]),
    ),
  ].join("\n");
}

module.exports = { cupDifferences, reviewText };
