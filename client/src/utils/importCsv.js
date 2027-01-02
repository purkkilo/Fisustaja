// Boats from a CSV file: their signing details, and the catches when the
// file has a column for some of the competition's species.
import { parseCsv } from "./csv";
import { emptySigneeForm, normalizeSignee } from "./signees";
import { inPoints, unitOf } from "./species";

// Column names recognised in an imported file (lower case, letters only),
// in Finnish and English; the app's own CSV export uses these too.
const CSV_COLUMNS = {
  boat_number: [
    "venenumero",
    "veneennumero",
    "numero",
    "nro",
    "boatnumber",
    "number",
    "no",
  ],
  captain_name: [
    "kapteeni",
    "kapteeninnimi",
    "captain",
    "captainname",
    "nimi",
    "name",
  ],
  temp_captain_name: [
    "varakapteeni",
    "replacementcaptainsname",
    "replacementcaptain",
    "tempcaptain",
  ],
  locality: [
    "seurapaikkakunta",
    "paikkakunta",
    "seura",
    "teamlocality",
    "locality",
    "club",
  ],
  starting_place: ["lähtöpaikka", "startingplace", "start"],
  team: ["tiimi", "joukkue", "team"],
};
// without a recognised header: the columns in the export's order
const DEFAULT_ORDER = Object.keys(CSV_COLUMNS);

const lettersOf = (title) =>
  String(title)
    .toLowerCase()
    .replace(/[^\p{L}]/gu, "");
// species are told apart by numbers too ("Hauki +5kg")
const speciesKey = (name) =>
  String(name)
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

// "Hauki (kg)": the unit in the brackets; grams without it
const UNIT = /\s*\((g|kg|p)\)\s*$/i;
const BIGGEST = /^\s*(suurin|isoin|biggest|largest)\s+/i;

/**
 * What a column of the file is.
 * @returns {{ detail?: string } | { fish: object, biggest: boolean,
 *   unit: string } | null} null: not known
 */
function columnOf(title, species) {
  const letters = lettersOf(title);
  const detail = DEFAULT_ORDER.find((key) =>
    CSV_COLUMNS[key].includes(letters),
  );
  if (detail) return { detail };

  const unit = title.match(UNIT)?.[1].toLowerCase() ?? "g";
  const name = title.replace(UNIT, "");
  const find = (text) =>
    species.find((f) => speciesKey(f.name) === speciesKey(text));
  // the whole name first: a species may be called "Hauki suurin"
  const fish = find(title) ?? find(name);
  if (fish) return { fish, biggest: false, unit };
  const caught = BIGGEST.test(name) && find(name.replace(BIGGEST, ""));
  return caught && !inPoints(caught)
    ? { fish: caught, biggest: true, unit }
    : null;
}

/** The file's columns, or null when its first row isn't a header. */
function headerColumns(cells, species) {
  const seen = new Set();
  const columns = cells.map((cell) => {
    const column = columnOf(cell, species);
    const id = column?.fish && `${column.fish.id} ${column.biggest}`;
    // the same species twice: the first one counts
    if (id && seen.has(id)) return null;
    seen.add(id);
    return column;
  });
  const has = (key) => columns.some((c) => c?.detail === key);
  return has("boat_number") &&
    (has("captain_name") || columns.some((c) => c?.fish))
    ? columns
    : null;
}

/**
 * A weight as whole grams: "12 500", "12,5" in a column of kilos, "2,5 kg".
 * @returns {number | null} null for an empty cell, NaN when it isn't a weight
 */
export function gramsFrom(cell, unit = "g") {
  const text = String(cell ?? "").trim();
  if (!text) return null;
  if (/^[-–]$/.test(text)) return 0;
  const [, number, own] = text.match(/^([\d\s.,]+?)\s*(k?g)?$/i) ?? [];
  if (!number) return NaN;
  const digits = number.replace(/\s/g, "");
  if ((own ?? unit).toLowerCase() === "kg") {
    return /^\d+([.,]\d+)?$/.test(digits)
      ? Math.round(Number(digits.replace(",", ".")) * 1000)
      : NaN;
  }
  // "1.250" could be either: only whole numbers are grams
  return /^\d+$/.test(digits) ? Number(digits) : NaN;
}

/** The catch of a row: { fishes, biggest, given, errors }. */
function catchOf(cells, columns, species) {
  const fishes = [];
  const biggest = [];
  const errors = [];
  let given = false;
  columns.forEach((column, i) => {
    if (!column?.fish) return;
    const weights = gramsFrom(cells[i], column.unit);
    if (weights === null) return;
    given = true;
    const { id, name } = column.fish;
    if (Number.isNaN(weights)) {
      errors.push({
        key: "import-page.bad-weight",
        params: { fish: name, value: cells[i].trim() },
      });
    } else if (weights > 0) {
      (column.biggest ? biggest : fishes).push({ id, name, weights });
    }
  });
  // a fish heavier than the whole catch: a typo, or kilos as grams
  const total = fishes.reduce((sum, f) => sum + f.weights, 0);
  const heavy = biggest.find((f) => f.weights > total);
  if (heavy && !errors.length && !species.some(inPoints)) {
    errors.push({
      key: "import-page.too-heavy",
      params: { fish: heavy.name },
    });
  }
  return { fishes, biggest, given, errors };
}

const sameName = (a, b) =>
  String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
/** Signed in, but not weighed or marked as returned. */
const notWeighed = (boat) => !boat.returned && !boat.fishes?.length;

/**
 * Boats from an imported CSV file, checked like the signing form and
 * against the boats already signed in: one that isn't weighed yet gets its
 * catch from the file.
 * @param {string} text the file's content
 * @param {{ existing?: object[], species?: object[] }} competition the boats
 *   already in it and its species
 * @returns {{ rows: object[], weights: string[], unknown: string[] }}
 *   rows: { line, signee, errors: { key, params }[], clash, duplicate, known,
 *   catch: { fishes, biggest } | null, ok }, line 1 is the file's first
 *   weights: titles of the columns with weights, unknown: those left out
 */
export function boatsFromCsv(text, { existing = [], species = [] } = {}) {
  const lines = parseCsv(text);
  if (!lines.length) return { rows: [], weights: [], unknown: [] };
  const header = headerColumns(lines[0], species);
  const columns = header ?? DEFAULT_ORDER.map((detail) => ({ detail }));
  const titles = (test) =>
    header ? lines[0].map((s) => s.trim()).filter((s, i) => s && test(i)) : [];
  const weights = titles((i) => columns[i]?.fish);

  const seen = new Set();
  const rows = lines.slice(header ? 1 : 0).map((cells, index) => {
    const form = emptySigneeForm();
    columns.forEach((column, i) => {
      if (column?.detail && cells[i] !== undefined) {
        form[column.detail] = cells[i].trim();
      }
    });
    const { errors: wrong, signee } = normalizeSignee(form);
    const number = signee.boat_number;
    const boat = existing.find((s) => Number(s.boat_number) === number) ?? null;
    // the number is enough for a boat that has signed in
    const known =
      !!boat &&
      weights.length > 0 &&
      notWeighed(boat) &&
      (!signee.captain_name ||
        sameName(signee.captain_name, boat.captain_name));
    const caught = weights.length ? catchOf(cells, columns, species) : null;
    const errors = [
      ...(known ? [] : wrong.map((key) => ({ key }))),
      ...(caught?.errors ?? []),
    ];
    const clash = known ? null : boat;
    const duplicate = number > 0 && seen.has(number);
    if (number > 0) seen.add(number);
    return {
      line: index + (header ? 2 : 1),
      signee: known ? { ...boat } : signee,
      errors,
      clash,
      duplicate,
      known,
      // no weight in any column: the page asks what it means
      catch: caught?.given
        ? { fishes: caught.fishes, biggest: caught.biggest }
        : null,
      ok: !errors.length && !clash && !duplicate,
    };
  });
  return { rows, weights, unknown: titles((i) => !columns[i]) };
}

/**
 * What to send to the server of the rows that are fine.
 * @param {boolean} emptyReturned boats without weights came back without a
 *   catch; otherwise they are only signed in
 */
export function boatsToImport({ rows, weights }, emptyReturned) {
  const only = (list = []) => list.map(({ id, weights }) => ({ id, weights }));
  return rows
    .filter((row) => row.ok)
    .map(({ signee, known, catch: caught }) => ({
      details: known ? { boat_number: signee.boat_number } : signee,
      known,
      returned: !!caught || (weights.length > 0 && emptyReturned),
      fishes: only(caught?.fishes),
      biggest: only(caught?.biggest),
    }))
    .filter((boat) => boat.returned || !boat.known)
    .map(({ known: _, ...boat }) => boat);
}

/**
 * Columns of a file to fill in: the boat's details, its catch and the
 * biggest fishes, named as boatsFromCsv() knows them.
 * @param {(key: string) => string} t
 */
export function templateColumns(competition, t) {
  const species = competition?.fishes ?? [];
  return [
    { key: "boat_number", title: t("boat-number") },
    { key: "captain_name", title: t("captain-name") },
    { key: "temp_captain_name", title: t("temp-captain-name") },
    { key: "locality", title: t("locality-team") },
    { key: "starting_place", title: t("starting-place") },
    ...(competition?.isTeamCompetition
      ? [{ key: "team", title: t("team") }]
      : []),
    ...species.map((f) => ({
      key: `weight-${f.id}`,
      title: `${f.name} (${unitOf(f)})`,
    })),
    ...species
      .filter((f) => !inPoints(f))
      .map((f) => ({
        key: `biggest-${f.id}`,
        title: `${t("import-page.biggest")} ${f.name} (g)`,
      })),
  ];
}
