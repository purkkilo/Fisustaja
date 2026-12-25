import { t } from "../i18n";
import { replaceAll } from "../utils/format";
import { weighedSpecies } from "../utils/species";
import {
  createPdfDoc,
  addTitle,
  addSectionTitle,
  addAutoTable,
  addFooter,
  openPdfOnNewTab,
} from "./helpers";
import {
  competitionHeading,
  columnsNormalPoints,
  rowsNormalPoints,
  columnsNormalFishes,
  rowsNormalFishes,
  columnsTeam,
  rowsTeam,
  columnsBiggestFishes,
  rowsBiggestFishes,
  columnsBiggestAmounts,
  rowsBiggestAmounts,
  columnsOneSpecies,
  rowsOneSpecies,
  tableWriter,
  renderStatsSection,
  biggestOfSpecies,
  optionLabel,
} from "./sections";

function finish(doc, title, fileName) {
  addFooter(doc, title);
  openPdfOnNewTab(doc, fileName);
}

export async function saveAsPDF(
  competition_type,
  table_id,
  orientation = "portrait",
  competition,
  signees,
  selected_normal,
  selected_biggest_fish,
  selected_biggest_amount,
  normal_points,
  normal_weights,
  biggest_fishes_results,
  biggest_amounts_results,
  team_results,
) {
  const doc = await createPdfDoc(orientation);
  const { title, time, year } = competitionHeading(competition);
  let columns = [];
  let rows = [];
  let pdf_competition_type = replaceAll(String(competition_type), " ", "");

  // the header is taller with a cup line: the table starts below it
  const contentTop = addTitle(doc, title, competition.cup_name, time);

  if (table_id === "#normal-table") {
    pdf_competition_type = `${replaceAll(t("normal-comp"), " ", "")}${selected_normal}`;
    if (selected_normal === "points") {
      columns = columnsNormalPoints(competition);
      rows = rowsNormalPoints(normal_points, competition);
    } else if (selected_normal === "fishes") {
      columns = columnsNormalFishes(competition.fishes);
      rows = rowsNormalFishes(normal_weights, competition);
    } else if (selected_normal === "signees-signed") {
      columns = [
        t("boat-number"),
        t("captain-name"),
        t("temp-captain-name"),
        t("locality"),
        t("starting-place"),
      ];
      if (competition.isTeamCompetition) columns.push(t("team"));
      rows = signees.map((b) => {
        const row = [
          `(${b.boat_number})`,
          b.captain_name,
          b.temp_captain_name,
          b.locality,
          b.starting_place,
        ];
        if (competition.isTeamCompetition) row.push(b.team);
        return row;
      });
    }
  } else if (table_id === "#team-table") {
    pdf_competition_type = t("team-comp");
    columns = columnsTeam();
    rows = rowsTeam(team_results);
  } else if (table_id === "#biggest-fishes-table") {
    pdf_competition_type = `${replaceAll(t("biggest-fishes"), " ", "")}${optionLabel(selected_biggest_fish)}`;
    if (
      selected_biggest_fish === "all" ||
      selected_biggest_fish === "winners"
    ) {
      columns = columnsBiggestFishes(selected_biggest_fish);
      rows = rowsBiggestFishes(biggest_fishes_results, selected_biggest_fish);
    } else {
      columns = columnsOneSpecies();
      rows = rowsOneSpecies(biggest_fishes_results);
    }
  } else if (table_id === "#biggest-amounts-table") {
    pdf_competition_type = `${replaceAll(t("biggest-amounts"), " ", "")}${optionLabel(selected_biggest_amount)}`;
    if (
      selected_biggest_amount === "all" ||
      selected_biggest_amount === "winners"
    ) {
      columns = columnsBiggestAmounts(selected_biggest_amount);
      rows = rowsBiggestAmounts(biggest_amounts_results);
    } else {
      columns = columnsOneSpecies();
      rows = rowsOneSpecies(biggest_amounts_results);
    }
  }

  const startY = addSectionTitle(doc, competition_type, contentTop);
  addAutoTable(doc, { head: [columns], body: rows, startY: startY + 2 });
  finish(
    doc,
    title,
    `${year}_${replaceAll(competition.name, " ", "")}_${pdf_competition_type}.pdf`,
  );
}

export async function saveStatsAsPDF(
  orientation = "portrait",
  competition,
  signees,
  hasGottenFishCount,
) {
  const doc = await createPdfDoc(orientation);
  const { title, time, year } = competitionHeading(competition);
  const chartsLoaded = renderStatsSection(doc, {
    title,
    cup: competition.cup_name,
    time,
    competition,
    signees,
    hasGottenFishCount,
  });
  finish(
    doc,
    title,
    `${year}_${replaceAll(competition.name, " ", "")}_${replaceAll(t("statistics"), " ", "")}.pdf`,
  );
  return { chartsLoaded };
}

/**
 * All the results in one PDF, each thing once: points, catches, teams, the
 * biggest fish and catches of every species, and the statistics.
 */
export async function saveAllAsPDF(
  orientation = "portrait",
  {
    competition,
    signees,
    hasGottenFishCount,
    biggest_fishes,
    biggest_amounts,
    normal_points,
    normal_weights,
    team_results,
    stats = true,
  },
) {
  const doc = await createPdfDoc(orientation);
  const { title, time, year } = competitionHeading(competition);
  const head = { title, cup: competition.cup_name, time };
  const writer = tableWriter(doc, head);

  writer.table({
    heading: `${t("normal-results")} (${t("points")})`,
    columns: columnsNormalPoints(competition),
    rows: rowsNormalPoints(normal_points, competition),
  });
  writer.table({
    heading: `${t("normal-results")} (${t("fishes")})`,
    columns: columnsNormalFishes(competition.fishes),
    rows: rowsNormalFishes(normal_weights, competition),
  });
  writer.table({
    heading: t("team-results"),
    columns: columnsTeam(),
    rows: rowsTeam(team_results),
  });

  const species = weighedSpecies(competition).map(({ name }) => ({
    name,
    ...biggestOfSpecies(biggest_fishes, biggest_amounts, name),
  }));
  for (const [key, label] of [
    ["fishes", "biggest-fishes"],
    ["amounts", "biggest-amounts"],
  ]) {
    species
      .filter((s) => s[key].length)
      .forEach((s, i) =>
        writer.table({
          heading: `${t(label)} (${s.name})`,
          columns: columnsOneSpecies(),
          rows: rowsOneSpecies(s[key]),
          continues: i > 0,
        }),
      );
  }

  let chartsLoaded = true;
  if (stats) {
    chartsLoaded = renderStatsSection(doc, {
      ...head,
      competition,
      signees,
      hasGottenFishCount,
      newPage: writer.started,
    });
  } else if (!writer.started) {
    addTitle(doc, title, head.cup, time);
  }

  finish(
    doc,
    title,
    `${year}_${replaceAll(competition.name, " ", "")}_${t("results")}.pdf`,
  );
  return { chartsLoaded };
}
