// CSV export and import. Export uses semicolons and a BOM so Excel
// (Finnish locale) opens it with columns and UTF-8 letters intact; import
// takes semicolon or comma separated files.

// Excel runs a cell that begins like one of these as a formula. An apostrophe
// before it makes the cell text. A "-" alone is a detail that isn't given.
const FORMULA = /^(?:[=+@\t\r]|-.)/s;
const ESCAPED = /^'(?=[=+@\t\r]|-.)/s;

const quote = (value) => {
  let text = value == null ? "" : String(value);
  if (typeof value === "string" && FORMULA.test(text)) text = `'${text}`;
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * @param rows array of objects
 * @param columns [{ key, title }] in output order
 */
export function toCsv(rows, columns) {
  const lines = [columns.map((c) => quote(c.title)).join(";")];
  for (const row of rows) {
    lines.push(columns.map((c) => quote(row[c.key])).join(";"));
  }
  return lines.join("\r\n");
}

/** Start a download of `text` as `filename` in the browser. */
export function downloadCsv(filename, text) {
  const blob = new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Parse CSV text into rows of cells. Handles a BOM, quoted cells (with
 * "" for a quote and line breaks inside), CRLF, and ";" or "," as the
 * separator (whichever the first line has more of). Empty lines are skipped,
 * and the apostrophes that toCsv adds are taken away.
 * @returns {string[][]}
 */
export function parseCsv(text) {
  const input = String(text ?? "").replace(/^\uFEFF/, "");
  const firstLine = input.split(/\r?\n/, 1)[0] ?? "";
  const count = (ch) => firstLine.split(ch).length - 1;
  const sep = count(",") > count(";") ? "," : ";";

  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && input[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  rows.push(row);
  return rows
    .filter((r) => r.some((c) => c.trim() !== ""))
    .map((r) => r.map((c) => c.replace(ESCAPED, "")));
}
