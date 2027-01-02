import { t } from "../i18n";
import { isFinal } from "../utils/competitionStatus";
import { formatDate, formatNumber } from "../utils/format";
import {
  createPdfDoc,
  addTitle,
  addAutoTable,
  addFooter,
  openPdfOnNewTab,
} from "./helpers";

// empty rows for boats that sign in on the paper
const EMPTY_ROWS = 31;
const EMPTY_ROWS_WITHOUT_BOATS = 20;

/** What the cup's situation is told by: its latest finished competition. */
function situation(competitions) {
  const latest = competitions.filter(isFinal).at(-1);
  return {
    unfinished: competitions.filter((c) => !isFinal(c)).length,
    date: formatDate(latest?.start_date ?? new Date()),
    latest: latest ? `${latest.name} (${latest.locality})` : "",
  };
}

/** A boat on each row: its placement, points by competition and the total. */
export const standingsRows = (standings, competitions) =>
  standings.map((boat) => [
    `${boat.final_placement}.`,
    `(${boat.boat_number})`,
    `${boat.captain_name}`,
    `${boat.locality}`,
    ...competitions.map(({ key_name }) => {
      const result = boat.cup_results[key_name];
      return result
        ? `${formatNumber(result.points)}p (${result.placement}.)`
        : "-";
    }),
    `${formatNumber(boat.cup_results.total)}p`,
  ]);

/**
 * A row for every boat number, with a star on those that nobody has, and
 * empty rows after them.
 * @param {object[]} boats by boat number
 */
export function boatRows(boats) {
  const rows = [];
  let number = 1;
  for (const boat of boats) {
    for (; number < boat.boat_number; number++) {
      rows.push([`${number}*`, "", "", ""]);
    }
    rows.push([
      String(boat.boat_number),
      boat.captain_name,
      boat.temp_captain_name,
      boat.locality,
    ]);
    number++;
  }
  const empty = boats.length ? EMPTY_ROWS : EMPTY_ROWS_WITHOUT_BOATS;
  for (let i = 0; i < empty; i++) rows.push([number + i, "", "", ""]);
  return rows;
}

async function save(cup, { subtitle, columns, rows, fileName, isLandscape }) {
  const doc = await createPdfDoc(isLandscape ? "landscape" : "portrait");
  const title = `${cup.name} (${cup.year})`;
  const startY = addTitle(doc, title, subtitle, null);
  addAutoTable(doc, { head: [columns], body: rows, startY });
  addFooter(doc, title);
  openPdfOnNewTab(doc, `${cup.year}_Cup_${fileName}.pdf`);
}

/**
 * The cup's standings.
 * @param {{ cup: object, competitions: object[], headers: object[],
 *   standings: object[], counted: number, showUnfinished?: boolean,
 *   showCounted?: boolean, isLandscape?: boolean }} options
 *   competitions: in the order of the table's columns
 *   counted: how many of a boat's best results count
 *   showCounted: tell it under the title
 */
export async function saveCupStandingsPdf({
  cup,
  competitions,
  headers,
  standings,
  counted,
  showUnfinished,
  showCounted,
  isLandscape,
}) {
  const { unfinished, date, latest } = situation(competitions);
  const subtitle =
    unfinished && showUnfinished
      ? [
          t("situation"),
          date,
          `${latest} (${unfinished} ${t("comp.count")} ${t("not-finished")})`,
        ]
      : [t("results"), date];
  if (showCounted) {
    subtitle.push(
      `${counted}/${competitions.length} ${t("comp.count")} ${t("taken-into-account")}`,
    );
  }
  await save(cup, {
    subtitle: subtitle.join(" · "),
    columns: headers.map(({ title, translate }) =>
      translate ? t(title) : title,
    ),
    rows: standingsRows(standings, competitions),
    fileName: "Tulokset",
    isLandscape,
  });
}

/**
 * The cup's boats, with room for new ones.
 * @param {{ cup: object, competitions: object[], boats: object[],
 *   isLandscape?: boolean }} options boats: by boat number
 */
export async function saveCupBoatsPdf({
  cup,
  competitions,
  boats,
  isLandscape,
}) {
  const { unfinished, date, latest } = situation(competitions);
  const signedUp = `${t("cup.to")} ${t("signees-signed")}`;
  await save(cup, {
    subtitle: (unfinished ? [signedUp, date, latest] : [signedUp]).join(" · "),
    columns: [
      t("boat-number"),
      t("captain-name"),
      t("temp-captain-name"),
      t("locality"),
    ],
    rows: boatRows(boats),
    fileName: "Ilmoittautuneet",
    isLandscape,
  });
}
