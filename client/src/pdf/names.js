// PDF of the results picked on /public-names and their statistics.
import i18n, { t } from "../i18n";
import { captureChartsForPDF } from "../utils/charts";
import {
  biggestBySpecies,
  catchBySpecies,
  gramsOf,
  keyNumbers,
  placementsInOrder,
  sharedName,
} from "../utils/nameStats";
import {
  addAutoTable,
  addChartFrame,
  addFooter,
  addSectionTitle,
  addStatTiles,
  addTitle,
  createPdfDoc,
  openPdfOnNewTab,
  PDF,
} from "./helpers";

const CHART_H = 58;
// CSS pixels per mm when capturing, like the competition's statistics
const PX = 4;

const lang = () => (i18n.global.locale.value === "fi" ? "fi-FI" : "en-GB");
const number = (n, digits = 0) =>
  Number(n || 0).toLocaleString(lang(), { maximumFractionDigits: digits });
const date = (d) => new Date(d).toLocaleDateString(lang());

/** The years of the competitions: "2026" or "2024–2026". */
export function yearsOf(rows) {
  const years = rows.map((r) => new Date(r.competition.start_date));
  const all = years.map((d) => d.getFullYear());
  const [first, last] = [Math.min(...all), Math.max(...all)];
  return first === last ? String(first) : `${first}–${last}`;
}

/** The captain, and the replacement captain when there is one ("-" is none). */
const peopleOf = (r) =>
  r.temp_captain_name && r.temp_captain_name !== "-"
    ? `${r.captain_name}\n${t("temp-captain-name")}: ${r.temp_captain_name}`
    : r.captain_name;

/**
 * The picked results as a table. The captain has a column when the rows are
 * not all of the same person's (no `person`).
 * @returns {{ columns: { title, align? }[], body: string[][] }}
 */
export function resultsTable(rows, person) {
  const columns = [
    { title: t("names-page.competition") },
    { title: t("dashboard.col-date") },
    { title: t("boat-number-short"), align: "center" },
    ...(person ? [] : [{ title: t("captain-name") }]),
    { title: t("locality") },
    { title: t("placement") },
    { title: t("points"), align: "right" },
  ];
  const place = (r) => {
    if (!r.placement) return "–";
    const text = `${r.placement} / ${r.boats}`.replaceAll(" ", "\u00a0");
    return r.competition.status === "final"
      ? text
      : `${text} (${t("names-page.provisional")})`;
  };
  const body = rows.map((r) => [
    r.competition.name,
    date(r.competition.start_date),
    String(r.boat_number),
    ...(person ? [] : [peopleOf(r)]),
    r.competition.locality || "",
    place(r),
    number(r.total_points),
  ]);
  return { columns, body };
}

/**
 * What each species weighed in each competition, with totals. Species that
 * don't fit side by side continue in another table.
 * @param {number} limit species in one table
 * @returns {{ columns: { title, align? }[], body: string[][], totals: boolean }[]}
 */
export function weightTables(rows, person, limit) {
  const species = catchBySpecies(rows);
  const grams = (n) => (n ? number(n) : "–");
  const tables = [];
  for (let from = 0; from < species.length; from += limit) {
    const some = species.slice(from, from + limit);
    const last = from + limit >= species.length;
    const right = (title) => ({ title: `${title} (g)`, align: "right" });
    const columns = [
      { title: t("names-page.competition") },
      { title: t("dashboard.col-date") },
      ...(person ? [] : [{ title: t("captain-name") }]),
      ...some.map((s) => right(s.name)),
      ...(last ? [right(t("total-big"))] : []),
    ];
    const body = rows.map((r) => [
      r.competition.name,
      date(r.competition.start_date),
      ...(person ? [] : [r.captain_name]),
      ...some.map((s) => grams(gramsOf(r, s.name))),
      ...(last ? [grams(keyNumbers([r]).grams)] : []),
    ]);
    const totals = rows.length > 1;
    if (totals) {
      body.push([
        t("total-big"),
        "",
        ...(person ? [] : [""]),
        ...some.map((s) => grams(s.grams)),
        ...(last ? [grams(keyNumbers(rows).grams)] : []),
      ]);
    }
    tables.push({ columns, body, totals });
  }
  return tables;
}

function tiles(rows) {
  const n = keyNumbers(rows);
  const tile = (tone, key, value, unit) => ({
    tone,
    label: t(`names-page.${key}`),
    value,
    unit,
  });
  return [
    tile("results", "competitions", n.competitions),
    tile("signing", "wins", n.wins),
    tile("signing", "top-three", n.topThree),
    tile("weighing", "best", n.best ? `${n.best}.` : "–"),
    tile("weighing", "average", n.average ? number(n.average, 1) : "–"),
    tile("results", "catch", number(n.grams / 1000, 1), "kg"),
  ];
}

/**
 * @param {string} search the name searched for
 * @param {object[]} rows the picked rows of ResultService.byName()
 * @param {"portrait" | "landscape"} orientation
 */
export async function saveNameStatsAsPDF(search, rows, orientation) {
  const doc = await createPdfDoc(orientation);
  const wide = orientation === "landscape";
  const person = sharedName(rows, search);
  const title = t("names-page.results", { name: person || search });
  const info = `${yearsOf(rows)} · ${t("names-page.stats-of", rows.length)}`;
  const contentW = doc.internal.pageSize.getWidth() - PDF.marginX * 2;
  const bottom = doc.internal.pageSize.getHeight() - 18; // footer

  let y = addTitle(doc, title, "", info) - 4;
  const pageFor = (height) => {
    if (y + height <= bottom) return;
    doc.addPage();
    y = addTitle(doc, title, "", info);
  };
  const table = (heading, { columns, body, totals = false }) => {
    if (!body.length) return;
    // room for the heading, the column titles and a few rows
    pageFor(Math.min(20 + body.length * 10, 50));
    addAutoTable(doc, {
      head: [columns.map((c) => c.title)],
      body,
      startY: addSectionTitle(doc, heading, y),
      didParseCell({ cell, column, row, section }) {
        cell.styles.halign = columns[column.index].align || "left";
        if (totals && section === "body" && row.index === body.length - 1) {
          cell.styles.fontStyle = "bold";
        }
      },
    });
    y = doc.lastAutoTable.finalY + 14;
  };

  const numbers = tiles(rows);
  const perRow = wide ? 6 : 3;
  for (let i = 0; i < numbers.length; i += perRow) {
    y = addStatTiles(doc, numbers.slice(i, i + perRow), y) + 4;
  }
  doc.setFontSize(8);
  doc.setTextColor(...PDF.muted);
  const help = doc.splitTextToSize(t("names-page.stats-help"), contentW);
  doc.text(help, PDF.marginX, y + 3);
  y += help.length * 3.5 + 12;

  // on the page only when there are at least two placements
  const id = "name_placements_chart";
  const image =
    placementsInOrder(rows).length > 1 &&
    captureChartsForPDF([
      { id, width: (contentW - 6) * PX, height: (CHART_H - 6) * PX },
    ])[id];
  if (image) {
    pageFor(7 + CHART_H);
    y = addSectionTitle(doc, t("names-page.placements"), y);
    addChartFrame(doc, PDF.marginX + 3, y + 3, contentW - 6, CHART_H - 6);
    doc.addImage(
      image,
      "PNG",
      PDF.marginX + 3, // inside the frame
      y + 3,
      contentW - 6,
      CHART_H - 6,
      undefined,
      "FAST",
    );
    y += CHART_H + 14;
  }

  table(t("names-page.by-species"), {
    columns: [
      { title: t("fish") },
      { title: "kg", align: "right" },
      { title: t("names-page.competitions"), align: "right" },
    ],
    body: catchBySpecies(rows).map((s) => [
      s.name,
      number(s.grams / 1000, 2),
      String(s.competitions),
    ]),
  });
  const weights = weightTables(rows, person, (wide ? 9 : 5) + (person ? 1 : 0));
  weights.forEach((part, i) => {
    const which = weights.length > 1 ? ` (${i + 1}/${weights.length})` : "";
    table(t("names-page.weights") + which, part);
  });
  table(t("names-page.biggest"), {
    columns: [
      { title: t("fish") },
      { title: "g", align: "right" },
      { title: t("names-page.competition") },
      { title: t("dashboard.col-date") },
    ],
    body: biggestBySpecies(rows).map((f) => [
      f.name,
      number(f.weight),
      f.competition.name,
      date(f.competition.start_date),
    ]),
  });
  table(t("results"), resultsTable(rows, person));

  addFooter(doc, title);
  const file = title.replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, "_");
  openPdfOnNewTab(doc, `${file}.pdf`);
}
