import i18n, { t } from "../i18n";
import {
  formatDate,
  formatNumber,
  minSizeText,
  validateTime,
} from "../utils/format";
import { inPoints, onlyPoints, unitOf } from "../utils/species";
import { rankBy } from "../utils/results";
import { captureChartsForPDF, setChartsResponsive } from "../utils/charts";
import { chartRows, statsSummary } from "../utils/competitionStats";
import {
  addTitle,
  addSectionTitle,
  addAutoTable,
  addChartFrame,
  addStatTiles,
  PDF,
} from "./helpers";

export function competitionHeading(competition) {
  const title = `${competition.name}`;
  const start = formatDate(competition.start_date);
  const end = formatDate(competition.end_date);
  const date = start === end ? String(start) : `${start} - ${end}`;
  // the oldest results don't tell the time
  const time = validateTime(competition.start_time)
    ? `${date}, ${t("timer.at")} ${competition.start_time} - ${competition.end_time}`
    : date;
  return { title, time, year: new Date(competition.start_date).getFullYear() };
}

/** Start a content page with header + section title. Returns table startY. */
export function beginSection(doc, { title, cup, time, heading, newPage }) {
  if (newPage) doc.addPage();
  const y = addTitle(doc, title, cup, time);
  return addSectionTitle(doc, heading, y);
}

// a boat still on the water has no placement
const placeText = (placement) => (placement == null ? "–" : `${placement}.`);

export function columnsNormalPoints(competition) {
  const columns = [
    t("placement"),
    t("boat-number-short"),
    t("captain-name"),
    t("temp-captain-name"),
    t("locality"),
    `${t("result")} (p)`,
  ];
  if (competition.isCupCompetition) columns.push("Cup (p)");
  return columns;
}

export function rowsNormalPoints(normal_points, competition) {
  return normal_points.map((b) => {
    const row = [
      placeText(b.placement),
      `(${b.boat_number})`,
      b.captain_name,
      b.temp_captain_name,
      b.locality,
      formatNumber(b.total_points),
    ];
    if (competition.isCupCompetition)
      row.push(formatNumber(b.cup_points_total));
    return row;
  });
}

export function columnsNormalFishes(fishes) {
  return [
    t("placement"),
    t("boat-number-short"),
    t("captain-name"),
    ...fishes.map((f) => `${f.name} (${unitOf(f)})`),
    `${t("result")} (p)`,
  ];
}

export function rowsNormalFishes(normal_weights, competition) {
  return normal_weights.map((b) => {
    const row = [placeText(b.placement), `(${b.boat_number})`, b.captain_name];
    competition.fishes.forEach((f) => {
      const { weights } = b.fishes.find((item) => item.id === f.id) ?? {};
      // "-" when the boat didn't catch the species (useCompetitionResults)
      row.push(Number.isFinite(Number(weights)) ? formatNumber(weights) : "-");
    });
    row.push(formatNumber(b.total_points));
    return row;
  });
}

export function columnsTeam() {
  return [
    t("placement"),
    t("team"),
    `${t("member")} 1`,
    `${t("member")} 2`,
    `${t("member")} 3`,
    `${t("result")} (p)`,
  ];
}

export function rowsTeam(team_results) {
  return team_results.map((b) => [
    placeText(b.placement),
    b.name,
    b.captain_name_1 ?? "",
    b.captain_name_2 ?? "",
    b.captain_name_3 ?? "",
    formatNumber(b.total_points),
  ]);
}

export function columnsBiggestFishes(mode = "all") {
  if (mode === "winners") {
    return [
      t("fish"),
      t("boat-number"),
      t("captain-name"),
      `${t("weight")} (g)`,
    ];
  }
  return [
    t("placement"),
    t("boat-number"),
    t("captain-name"),
    t("fish"),
    `${t("weight")} (g)`,
  ];
}

export function rowsBiggestFishes(results, mode = "all") {
  if (mode === "winners") {
    return results.map((f) => [
      f.name,
      `(${f.boat_number})`,
      f.captain_name,
      formatNumber(f.weight),
    ]);
  }
  return results.map((f) => [
    `${f.placement}.`,
    `(${f.boat_number})`,
    f.captain_name,
    f.name,
    formatNumber(f.weight),
  ]);
}

/** The biggest fish or catches of one species. */
export function columnsOneSpecies() {
  return [
    t("placement"),
    t("boat-number"),
    t("captain-name"),
    `${t("weight")} (g)`,
  ];
}

export function rowsOneSpecies(results) {
  return results.map((f) => [
    `${f.placement}.`,
    `(${f.boat_number})`,
    f.captain_name,
    formatNumber(f.weight),
  ]);
}

export function columnsBiggestAmounts(mode = "all") {
  if (mode === "winners") {
    return [
      t("fish"),
      t("boat-number"),
      t("captain-name"),
      `${t("weight")} (g)`,
    ];
  }
  return [t("fish"), t("boat-number"), t("captain-name"), `${t("weight")} (g)`];
}

export function rowsBiggestAmounts(results) {
  return results.map((f) => [
    f.name,
    `(${f.boat_number})`,
    f.captain_name,
    formatNumber(f.weight),
  ]);
}

/**
 * Writes tables one after another. Each starts a new page, but one that
 * continues the previous subject goes under it when there is room.
 * @param {{ title, cup, time }} head the header of the pages
 */
export function tableWriter(doc, head) {
  let started = false;
  return {
    /** Has anything been written yet? */
    get started() {
      return started;
    },
    table({ heading, columns, rows, continues = false }) {
      if (!rows?.length) return;
      const bottom = doc.internal.pageSize.getHeight() - 18; // footer
      const below = started ? doc.lastAutoTable.finalY + 14 : 0;
      // room for the heading, the column titles and a few rows
      const fits = continues && started && below + 50 <= bottom;
      const startY = fits
        ? addSectionTitle(doc, heading, below)
        : beginSection(doc, { ...head, heading, newPage: started });
      addAutoTable(doc, { head: [columns], body: rows, startY: startY + 3 });
      started = true;
    },
  };
}

export function fishSpecsRows(competition) {
  const rows = competition.fishes.map((f) => [
    f.name,
    `x ${formatNumber(f.multiplier)}`,
    minSizeText(f.minsize) || "–",
    inPoints(f)
      ? `${formatNumber(f.weights)} p`
      : `${formatNumber(Math.round((f.weights / 1000 + Number.EPSILON) * 100) / 100)} kg`,
  ]);
  const total =
    Math.round((competition.total_weights / 1000 + Number.EPSILON) * 100) / 100;
  if (!onlyPoints(competition))
    rows.push([t("total-big"), "", "", `${formatNumber(total)} kg`]);
  return rows;
}

/** Charts of the statistics view, in PDF order. Missing ones are skipped. */
const STATS_CHARTS = [
  { id: "species_chart", title: "stats-page.species" },
  { id: "top_boats_chart", title: "stats-page.top-boats" },
  { id: "points_spread_chart", title: "stats-page.spread" },
  { id: "biggest_fish_chart", title: "stats-page.biggest" },
  { id: "catch_timeline_chart", title: "stats-page.timeline", wide: true },
];

/**
 * Stats page: number tiles, every chart that is on screen, fish specs.
 * @returns {boolean} whether the charts were captured
 */
export function renderStatsSection(
  doc,
  {
    title,
    cup,
    time,
    competition,
    signees,
    hasGottenFishCount,
    newPage = false,
  },
) {
  if (newPage) doc.addPage();
  // the header is taller when there is a cup line: start below it
  const contentTop = addTitle(doc, title, cup, time);
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const bottom = pageH - 18; // footer
  const contentW = pageW - PDF.marginX * 2;
  const gap = 8;
  const titleH = 7;
  const boxW = (contentW - gap) / 2;
  const boxH = Math.min(boxW * 0.78, 78);
  const wideH = 58;
  // CSS pixels per mm when capturing: the charts' 12 px text becomes ~8.5 pt
  const PX = 4;

  const lang = i18n.global.locale.value === "fi" ? "fi-FI" : "en-GB";
  const tiles = statsSummary(
    competition,
    signees,
    hasGottenFishCount,
    lang,
  ).map((tile) => ({ ...tile, label: t(tile.label) }));
  let y = addStatTiles(doc, tiles, contentTop - 4) + 10;

  // capture every chart at the shape it gets on the page
  const images = captureChartsForPDF(
    STATS_CHARTS.map((c) => ({
      id: c.id,
      width: (c.wide ? contentW : boxW) * PX,
      height: (c.wide ? wideH : boxH) * PX,
    })),
  );
  const present = STATS_CHARTS.filter((c) => images[c.id]);

  const newPageIfNeeded = (height) => {
    if (y + height <= bottom) return;
    doc.addPage();
    y = addTitle(doc, title, cup, time) - 4;
  };

  for (const row of chartRows(present)) {
    const h = row[0].wide ? wideH : boxH;
    newPageIfNeeded(titleH + h + 4);
    row.forEach((chart, i) => {
      const w = chart.wide ? contentW : boxW;
      const x = PDF.marginX + i * (boxW + gap);
      doc.setFont(PDF.font, "bold");
      doc.setFontSize(9.5);
      doc.text(doc.splitTextToSize(t(chart.title), w)[0], x, y + 3);
      doc.setFont(PDF.font, "normal");
      addChartFrame(doc, x + 3, y + titleH + 3, w - 6, h - 6);
      doc.addImage(
        images[chart.id],
        "PNG",
        x,
        y + titleH,
        w,
        h,
        undefined,
        "FAST", // compressed: megabytes smaller
      );
    });
    y += titleH + h + 10;
  }

  newPageIfNeeded(40);
  const specsY = addSectionTitle(doc, t("fish-specs"), y + 2);
  const specsHead = [
    t("fish"),
    t("multiplier"),
    t("min-size"),
    t("total-weights"),
  ];
  const specsBody = fishSpecsRows(competition);
  addAutoTable(doc, {
    head: [specsHead],
    body: specsBody,
    startY: specsY,
    didParseCell(data) {
      // Bold the totals row
      if (
        data.section === "body" &&
        data.row.index === competition.fishes.length
      ) {
        data.cell.styles.fontStyle = "bold";
      }
    },
  });

  setChartsResponsive();
  // the first two are always on screen when there is a catch
  return !!(images.species_chart && images.top_boats_chart);
}

export function optionLabel(item) {
  return item === "all" || item === "winners" ? t(item) : item;
}

/** One species' biggest fish and catches. The entries are copied: working
 *  out their placements must not change the tables on screen. */
export function biggestOfSpecies(fishes, amounts, name) {
  const ranked = (list) =>
    rankBy(
      (list ?? []).filter((item) => item.name === name),
      "weight",
    );
  return { fishes: ranked(fishes), amounts: ranked(amounts) };
}

export { PDF };
