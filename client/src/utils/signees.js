// Signee (boat) form helpers shared by the signing views.
import { isLockedError } from "@/composables/useToast";
import { capitalize_words } from "./format";
import { parseCsv } from "./csv";

export const TEAM_MAX_LENGTH = 40;

export const emptySigneeForm = () => ({
  boat_number: null,
  captain_name: "",
  temp_captain_name: "",
  crew: [],
  locality: "",
  starting_place: "",
  team: "",
});

/** A saved boat's signing details, to compare and to send. */
export const signingDetails = (boat) =>
  Object.fromEntries(
    Object.keys(emptySigneeForm()).map((key) => [key, boat[key]]),
  );

/**
 * An id for a new boat, in the database's form: 8 characters of time and 16
 * random ones. With it a boat can be sent again without getting it twice.
 */
export function newBoatId() {
  const time = Math.floor(Date.now() / 1000).toString(16);
  const random = crypto.getRandomValues(new Uint8Array(8));
  return (
    time + [...random].map((n) => n.toString(16).padStart(2, "0")).join("")
  );
}

const clean = (v) => String(v ?? "").trim();

/** The crew's names tidied like the captain's; empty and repeated ones out. */
export function normalizeCrew(crew) {
  const names = (crew ?? [])
    .map((name) => capitalize_words(clean(name).slice(0, TEAM_MAX_LENGTH)))
    .filter((name) => name && name !== "-");
  return [...new Set(names)];
}

/** Everyone but the captain, to search and sort by. */
export const matesText = (boat) =>
  [boat.temp_captain_name, ...(boat.crew ?? [])].join(" ");

/**
 * The details that differ between two copies of a boat, as texts.
 * @returns {[string, string, string][]} [field, in a, in b], "-" for none
 */
export function changedDetails(a, b) {
  const text = (v) => (Array.isArray(v) ? v.join(", ") : clean(v)) || "-";
  return Object.keys(emptySigneeForm())
    .map((key) => [key, text(a?.[key]), text(b?.[key])])
    .filter(([, mine, theirs]) => mine !== theirs);
}

/** The team names in use in a competition, in alphabetical order. */
export function teamNames(competition) {
  const names = [
    ...(competition?.teams ?? []), // older competitions have a list
    ...(competition?.signees ?? []).map((boat) => boat.team),
  ].filter((name) => name && name !== "-");
  return [...new Set(names)].sort((a, b) => a.localeCompare(b, "fi"));
}

/** The crew on one line, for lists. */
export const crewText = (boat) => (boat?.crew ?? []).join(", ");

/**
 * Validate and normalise a signee form.
 * @returns {{ errors: string[], signee: object }} errors are i18n keys
 */
export function normalizeSignee(form) {
  const errors = [];
  const boatNumber = parseInt(form.boat_number);
  if (!(boatNumber > 0)) errors.push("errors.missing-number");

  const captain = clean(form.captain_name);
  if (!captain) errors.push("errors.missing-captain");

  const locality = clean(form.locality);
  if (!locality) errors.push("errors.missing-locality");

  let team = clean(form.team);
  if (team.length > TEAM_MAX_LENGTH) {
    team = team.slice(0, TEAM_MAX_LENGTH);
    errors.push("errors.team-too-long");
  }

  return {
    errors,
    signee: {
      boat_number: boatNumber,
      captain_name: capitalize_words(captain),
      temp_captain_name: capitalize_words(clean(form.temp_captain_name)) || "-",
      crew: normalizeCrew(form.crew),
      locality: capitalize_words(locality),
      starting_place: clean(form.starting_place) || "-",
      team: team || "-",
    },
  };
}

/** Copy the editable fields of a signee into a form object. */
export function signeeToForm(signee) {
  const form = emptySigneeForm();
  for (const key of Object.keys(form)) form[key] = signee?.[key] ?? form[key];
  form.crew = [...form.crew];
  return form;
}

/**
 * Does the form have something typed that isn't saved? A new boat's number
 * is filled in by the page, so on its own it doesn't count.
 * @param {object} saved the form as saved, or empty for a new boat
 */
export function signeeFormChanged(form, saved, editing) {
  // "-" is saved for an empty field
  const text = (v) => (clean(v) === "-" ? "" : clean(v));
  return Object.keys(emptySigneeForm()).some(
    (key) =>
      (editing || key !== "boat_number") &&
      text(form[key]) !== text(saved[key]),
  );
}

/**
 * What saving `boatNumber` means when `editingId` is the signee being edited
 * (null when adding a new boat):
 * - "free": no other boat has the number
 * - "blocked": editing a boat onto another boat's number (never allowed)
 * - "confirm-replace": adding a boat whose number is taken; ask whether to
 *   overwrite the existing boat's details
 * @returns {{ status: "free" | "blocked" | "confirm-replace", clash: object | null }}
 */
export function boatNumberClash(signees, boatNumber, editingId = null) {
  const clash =
    (signees || []).find(
      (s) =>
        Number(s.boat_number) === Number(boatNumber) && s._id !== editingId,
    ) ?? null;
  if (!clash) return { status: "free", clash: null };
  return { status: editingId ? "blocked" : "confirm-replace", clash };
}

/** First free boat number after the highest one in use. */
export function nextBoatNumber(signees) {
  const numbers = (signees || []).map((s) => Number(s.boat_number) || 0);
  return numbers.length ? Math.max(...numbers) + 1 : 1;
}

/** Translation key for a failed signee save (a 409 means the number is taken). */
export function signeeSaveError(err) {
  if (err?.response?.data?.code === "boat-number-taken") {
    return "errors.number-used";
  }
  if (isLockedError(err)) return "lock.refused";
  if (err && !err.response) return "errors.network";
  return "errors.in-saving";
}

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

const columnKey = (title) =>
  String(title)
    .toLowerCase()
    .replace(/[^\p{L}]/gu, "");

function headerColumns(cells) {
  const keys = cells.map((cell) => {
    const name = columnKey(cell);
    return (
      Object.entries(CSV_COLUMNS).find(([, names]) =>
        names.includes(name),
      )?.[0] ?? null
    );
  });
  return keys.includes("boat_number") && keys.includes("captain_name")
    ? keys
    : null;
}

/**
 * Boats from an imported CSV file, checked like the signing form and
 * against the boats already signed in.
 * @param {string} text the file's content
 * @param {object[]} existing signees already in the competition
 * @returns {{ line: number, signee: object, errors: string[], clash: object|null, duplicate: boolean, ok: boolean }[]}
 *   line is the row number in the file (1 = first line)
 */
export function signeesFromCsv(text, existing = []) {
  const rows = parseCsv(text);
  if (!rows.length) return [];
  const header = headerColumns(rows[0]);
  const columns = header ?? DEFAULT_ORDER;
  const body = header ? rows.slice(1) : rows;
  const firstLine = header ? 2 : 1;

  const seen = new Set();
  return body.map((cells, index) => {
    const form = emptySigneeForm();
    columns.forEach((key, i) => {
      if (key && cells[i] !== undefined) form[key] = cells[i].trim();
    });
    const { errors, signee } = normalizeSignee(form);
    const number = signee.boat_number;
    const clash =
      existing.find((s) => Number(s.boat_number) === number) ?? null;
    const duplicate = number > 0 && seen.has(number);
    if (number > 0) seen.add(number);
    return {
      line: firstLine + index,
      signee,
      errors,
      clash,
      duplicate,
      ok: !errors.length && !clash && !duplicate,
    };
  });
}
