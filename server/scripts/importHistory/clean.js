// Turns the results collected from the old PDFs (the git-ignored import/
// folder) into documents the app understands. Nothing here reads or writes
// the database. What had to be guessed is collected into `open`, for the
// organizer to check.
const crypto = require("crypto");
const { scoreCompetition } = require("../../utils/scoring");

const CUP_NAME = "Savo-Karjala CUP";
// the best results that count in full, worked out from the printed tables
const bestOf = (year) => (year <= 2017 || [2020, 2021].includes(year) ? 4 : 5);
const PARTICIPATION = 5;
const ONLY_BIGGEST = 100; // a species that has no weights of its own

/** The same id every time, so links stay when the import is run again. */
const idFor = (...parts) =>
  crypto
    .createHash("sha1")
    .update(["fisustaja-history", ...parts].join("/"))
    .digest("hex")
    .slice(0, 24);

// ---- names ----------------------------------------------------------------

/** Words for comparing: no case, accents or hyphens. */
const words = (text) =>
  String(text ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
const sameName = (a, b) =>
  words(a).sort().join(" ") === words(b).sort().join(" ");
/** Is every word of the name in the text (a row of a printed cup table)? */
const inText = (name, text) => {
  const all = words(text);
  const own = words(name);
  return own.length > 1 && own.every((w) => all.includes(w));
};

/** "HAUKI" and "hauki" -> "Hauki"; "TJ" and "McDonald" stay. */
const properCase = (text) =>
  text.replace(/[\p{L}]+/gu, (word) =>
    word === word.toLowerCase() ||
    (word === word.toUpperCase() && word.length > 3)
      ? word[0].toUpperCase() + word.slice(1).toLowerCase()
      : word,
  );

const tidy = (text) =>
  String(text ?? "")
    .normalize("NFC")
    .replace(/\([^)]*\)?/g, " ") // "(vara)", "(alle 18v.)"
    .replace(/[‐‑–]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Corrects a name by the list of { wrong: right }, in either word order.
 * @returns {(name: string) => string}
 */
function nameCorrector(names) {
  const exact = new Map(Object.entries(names));
  const pairs = Object.entries(names).filter(
    ([wrong]) => wrong.split(" ").length === 2,
  );
  return (name) => {
    const clean = tidy(name);
    if (exact.has(clean)) return exact.get(clean);
    if (clean.split(" ").length !== 2) return name;
    return pairs.find(([wrong]) => sameName(wrong, clean))?.[1] ?? name;
  };
}

/** Knows which words are first names, learned from names in the right order. */
function nameBook(known) {
  const first = new Map();
  const last = new Map();
  const add = (map, word) => map.set(word, (map.get(word) ?? 0) + 1);
  const learn = (name) => {
    const w = tidy(name).toLowerCase().split(" ");
    if (w.length !== 2) return;
    add(first, w[0]);
    add(last, w[1]);
  };
  known.forEach(learn);
  const lean = (word) => {
    const w = word.toLowerCase();
    return Math.sign((first.get(w) ?? 0) - (last.get(w) ?? 0));
  };
  return {
    learn,
    isFirst: (word) => lean(word) > 0,
    /** > 0: "First Last", < 0: "Last First", 0: can't tell */
    order(name) {
      const w = tidy(name).split(" ");
      return w.length < 2 ? 0 : lean(w[0]) - lean(w[1]);
    },
  };
}

/** The name as "First Last". */
function turned(name, order) {
  const w = tidy(name).split(" ");
  if (order < 0 && w.length === 2) w.reverse();
  // "Virtanen Olli Pekka"
  if (order < 0 && w.length === 3) return properCase(`${w[1]}-${w[2]} ${w[0]}`);
  return properCase(w.join(" "));
}

const tableKey = (year) => `table-${year}`;
const tableName = (row) => tidy(row.text).split(" ").slice(0, 2).join(" ");

/**
 * Every name of the files as "First Last". A name the book can't tell goes
 * the way the rest of its list (a competition or a cup table) does.
 * @returns {{ fix: (name: string, list: string) => string, book: object }}
 */
function nameFixer({ results, cupTables }, known, corrections) {
  const book = nameBook(known);
  const lists = new Map();
  const add = (list, name) =>
    lists.set(list, [...(lists.get(list) ?? []), name]);
  for (const r of results) add(r.competition_id, r.captain_name);
  for (const row of cupTables) add(tableKey(row.year), tableName(row));

  const usual = new Map(); // which way most of the list is
  const sure = new Map(); // ... and all of it
  for (const [list, names] of lists) {
    const orders = names.map((n) => Math.sign(book.order(n))).filter(Boolean);
    const sum = orders.reduce((a, b) => a + b, 0);
    usual.set(list, Math.sign(sum));
    sure.set(list, Math.abs(sum) === orders.length ? Math.sign(sum) : 0);
  }
  // what the clear ones teach helps with the rest
  for (const [list, names] of lists) {
    for (const n of names) {
      const order = book.order(n) || sure.get(list);
      if (order) book.learn(turned(n, order));
    }
  }
  const fix = (name, list) => {
    const clean = turned(name, book.order(name) || usual.get(list) || 1);
    return corrections[String(name).trim()] ?? corrections[clean] ?? clean;
  };
  return { fix, book };
}

/**
 * The people of one text: "Matti & Olli Niemi", "niemi matti ja
 * olli", "Anna Laine, Olli Niemi" and "Anna Laine Olli Niemi".
 */
function people(text, book) {
  const parts = tidy(text)
    .split(/\s*[,&]\s*|\s+ja\s+/i)
    .filter(Boolean);
  const pairs = parts.flatMap((part) => {
    const w = part.split(" ");
    if (w.length !== 4) return [part];
    return [`${w[0]} ${w[1]}`, `${w[2]} ${w[3]}`];
  });
  return pairs.map((part, i) => {
    if (part.includes(" ")) return part;
    // a first name alone: the last name is the next or the previous one's
    const other = pairs.slice(i + 1).find((p) => p.includes(" ")) ?? pairs[0];
    if (!other.includes(" ") || !book.isFirst(part)) return part;
    const [a, b] = other.split(" ");
    return `${part} ${book.order(other) < 0 ? a : b}`;
  });
}

// ---- species --------------------------------------------------------------

const POINTS = "p";
const SPECIES = [
  [/^kokonaispisteet$/i, "Kokonaispisteet", "#5C6BC0"],
  [/^hauki ?\/ ?muut$/i, "Hauki/muut", "#42A5F5"],
  [/^hauki( g)?$/i, "Hauki", "#42A5F5"],
  [/^hauki suurin$/i, "Hauki suurin", "#7986CB"],
  [/^hauki.*5 ?kg$/i, "Hauki +5kg", "#7986CB"],
  [/^kuha( g)?$/i, "Kuha", "#66BB6A"],
  [/^kuha suurin$/i, "Kuha suurin", "#81C784"],
  [/^kuha.*3 ?kg$/i, "Kuha +3kg", "#81C784"],
  [/^kuha.*5 ?kg$/i, "Kuha +5kg", "#4DB6AC"],
  [/^ahven( g)?$/i, "Ahven", "#EF5350"],
  [/^ahven.*1 ?kg$/i, "Ahven +1kg", "#BA68C8"],
  [/^(ahven ?\/ ?kuha|kuha ?\/ ?ahven)$/i, "Ahven/Kuha", "#EF5350"],
  [/^(ahven ?\/ ?siika|siika ?\/ ?ahven)$/i, "Ahven/Siika", "#EF5350"],
  [/^lohi$/i, "Lohi", "#FFB74D"],
  [/^järvilohi$/i, "Järvilohi", "#FFB74D"],
  [/^taimen$/i, "Taimen", "#AB47BC"],
  [/^lohi ?\/ ?taimen$/i, "Lohi/Taimen", "#FFB74D"],
  [/^taimen ?\/ ?järvilohi$/i, "Taimen/järvilohi", "#FFB74D"],
  [/^lohikala/i, "Lohikalat", "#FFB74D"],
  [/^muu/i, "Muut kalat", "#4DD0E1"],
];

function speciesOf({ id, name, multiplier, unit }) {
  const [, clean, color] = SPECIES.find(([pattern]) => pattern.test(name)) ?? [
    null,
    properCase(name),
    "#5C6BC0",
  ];
  return {
    id,
    name: clean,
    multiplier,
    minsize: "0",
    weights: 0,
    color,
    ...(unit ? { unit } : {}),
  };
}

// ---- competitions ---------------------------------------------------------

const KINDS = [
  [/kerim/i, "Kerimäki-uistelu"],
  [/pajari/i, "Pajari-uistelu"],
  [/akankivi/i, "Akankivi-uistelu"],
  [/linnanveto/i, "Linnanveto"],
  [/imatra/i, "Imatra"],
  [/uistelu *(#?2|ii)$/i, "Puruveden syysuistelu II"],
  [/syysuistelu/i, "Puruveden syysuistelu I"],
  [/paasi?vesi|saimaan/i, "Suur-Saimaan lohimestaruus"],
];
/** Which of the cup's competitions the name means, or undefined. */
const kindOf = (name) => KINDS.find(([p]) => p.test(name.trim()))?.[1];
const yearOf = (id) => Number(id.slice(5, 9)); // "comp-2013-01"

// every competition is in the summer
const helsinki = (day, time) => new Date(`${day}T${time}:00+03:00`);

/**
 * "2018-06-09?" is likely but not certain: used, and listed for checking.
 * @returns {{ day: string, sure: boolean, missing?: boolean }}
 */
function dayOf(source, corrections) {
  const given = corrections.dates?.[source._id];
  if (given) return { day: given.replace("?", ""), sure: !given.includes("?") };
  if (source.start_date)
    return { day: source.start_date.$date.slice(0, 10), sure: true };
  return { day: `${yearOf(source._id)}-07-01`, sure: false, missing: true };
}

/**
 * Mistakes of the printed cup tables. A correction finds its row by { year,
 * number, total }, as two rows can have the same number, and has `right` (the
 * boat's number), `points` (of a competition) or `twice` (not a row at all).
 */
function correctRows(rows, corrections = []) {
  return rows.flatMap((row) => {
    const found = corrections.find(
      (c) =>
        c.year === row.year &&
        c.number === row.boat_number &&
        c.total === row.total,
    );
    if (found?.twice) return [];
    if (!found) return [row];
    const points = { ...row.points, ...found.points };
    const sum = (all) => Object.values(all).reduce((a, b) => a + b, 0);
    return [
      {
        ...row,
        boat_number: found.right ?? row.boat_number,
        points,
        total: row.total + sum(points) - sum(row.points),
      },
    ];
  });
}

/**
 * @param {object} printed the import folder: { competitions, results, fishes,
 *   cupTables, corrections }
 * @param {object} app what the app already has: { competitions, cups,
 *   names: string[] } (names written "First Last")
 * @param {string} userId whose the competitions will be
 */
function buildImport(printed, app, userId) {
  const { corrections } = printed;
  const correct = nameCorrector(corrections.names ?? {});
  // one boat of one competition: elsewhere the same name can be right
  const captains = corrections.captains ?? [];
  // who a boat of the cup table alone is, when it was taken for someone else
  const addedAs = (source, row) => {
    const { competition, number, ...who } =
      (corrections.addedBoats ?? []).find(
        (b) => b.competition === source._id && b.number === row.boat_number,
      ) ?? {};
    return who;
  };
  const captainOf = (r) =>
    captains.find(
      (c) => c.competition === r.competition_id && c.number === r.boat_number,
    )?.name ?? correct(r.captain_name);
  // corrected first, so that a boat is found by its captain everywhere
  const files = {
    ...printed,
    results: printed.results.map((r) => ({
      ...r,
      captain_name: captainOf(r),
    })),
    cupTables: correctRows(printed.cupTables, corrections.cupRows).map(
      (row) => {
        const name = tableName(row);
        const right = correct(name);
        if (right === name) return row;
        return { ...row, text: right + tidy(row.text).slice(name.length) };
      },
    ),
  };
  const { cupTables } = files;
  const open = {
    dates: [],
    numbers: [],
    added: [],
    points: [],
    fishes: [],
  };
  const { fix, book } = nameFixer(
    files,
    [
      ...app.names,
      ...Object.values(corrections.names ?? {}),
      ...captains.map((c) => c.name),
    ],
    corrections.names ?? {},
  );
  const places = new Map(
    Object.entries(corrections.places ?? {}).map(([wrong, right]) => [
      wrong.toLowerCase(),
      right,
    ]),
  );
  const place = (text) => {
    const clean = tidy(text);
    return places.get(clean.toLowerCase()) ?? (properCase(clean) || "-");
  };

  const appHas = new Set(
    app.competitions.map(
      (c) => `${new Date(c.start_date).getFullYear()} ${kindOf(c.name)}`,
    ),
  );
  const sources = files.competitions.filter(
    (c) => !appHas.has(`${yearOf(c._id)} ${kindOf(c.name)}`),
  );

  // two rows of a printed table with one number are two boats
  const tables = new Map();
  for (const row of cupTables) {
    const rows = tables.get(row.year) ?? [];
    let text = row.text;
    for (const [wrong, right] of Object.entries(corrections.names ?? {}))
      if (wrong.includes(" ") && `${text} `.startsWith(`${wrong} `))
        text = right + text.slice(wrong.length);
    rows.push({ ...row, text });
    tables.set(row.year, rows);
  }
  for (const [year, rows] of tables) {
    const taken = new Set([
      ...rows.map((r) => r.boat_number),
      ...files.results
        .filter((r) => yearOf(r.competition_id) === year)
        .map((r) => r.boat_number),
    ]);
    const seen = new Set();
    for (const row of rows.toSorted((a, b) => b.total - a.total)) {
      if (!seen.has(row.boat_number)) {
        seen.add(row.boat_number);
        continue;
      }
      let free = row.boat_number + 100;
      while (taken.has(free)) free += 100;
      taken.add(free);
      row.printed_number = row.boat_number;
      row.boat_number = free;
    }
  }

  // ---- competitions with their boats
  const competitions = [];
  const results = [];
  for (const source of sources) {
    const year = yearOf(source._id);
    const table = tables.get(year) ?? [];
    const { day, sure, missing } = dayOf(source, corrections);
    const lastDay = source.end_date?.$date.slice(0, 10) ?? day;
    const kind = kindOf(source.name);
    const pair = files.competitions.some(
      (c) =>
        yearOf(c._id) === year && kindOf(c.name) === "Puruveden syysuistelu II",
    );
    const name =
      kind === "Puruveden syysuistelu I" && !pair
        ? "Puruveden syysuistelu"
        : (kind ?? source.name);
    const own = files.results.filter((r) => r.competition_id === source._id);

    // only total points were printed, or a column has points in it
    const onlyTotals = !source.fishes.length;
    const inPoints = files.corrections.inPoints?.[source._id] ?? [];
    const fishes = onlyTotals
      ? [{ id: 1, name: "Kokonaispisteet", multiplier: 1, unit: POINTS }]
      : source.fishes.map((f) =>
          inPoints.includes(f.name) ? { ...f, unit: POINTS } : f,
        );
    const competition = {
      _id: idFor(source._id),
      source: source._id,
      user_id: userId,
      name: missing ? `${name} (päivä puuttuu)` : name,
      locality: source.locality,
      cup_placement_points: source.cup_placement_points,
      cup_participation_points: source.cup_participation_points,
      cup_points_multiplier: source.cup_points_multiplier,
      start_date: helsinki(day, source.start_time || "12:00"),
      end_date: helsinki(lastDay, source.end_time || "12:00"),
      start_time: source.start_time || "-",
      end_time: source.end_time || "-",
      fishes: fishes.map(speciesOf),
      teams: [],
      status: "final",
      isTeamCompetition: false,
      isCupCompetition: true,
      isPublic: true,
      year,
    };
    const label = `${year} ${name}`;
    if (!sure)
      open.dates.push({
        id: source._id,
        label,
        guess: corrections.dates?.[source._id] ?? "",
      });
    if (fishes.some((f) => f.unit))
      open.points.push({
        label,
        species: competition.fishes.filter((f) => f.unit).map((f) => f.name),
      });

    const boats = own.map((r) => {
      const others = [r.temp_captain_name, ...(r.crew ?? [])]
        .flatMap((text) => people(text, book))
        .map((n) => fix(n, source._id))
        .filter((n) => n !== "-");
      return {
        boat_number: r.boat_number,
        captain_name: fix(r.captain_name, source._id),
        temp_captain_name: others[0] ?? "-",
        crew: others.slice(1),
        locality: place(r.locality),
        starting_place: "-",
        fishes: competition.fishes.map((f) => ({
          id: f.id,
          name: f.name,
          weights: onlyTotals
            ? r.total_points
            : (r.fishes.find((x) => x.id === f.id)?.weights ?? 0),
        })),
        competition_id: competition._id,
        returned: true,
        placement: r.placement,
      };
    });
    numberBoats(boats, {
      source,
      table,
      files,
      year,
      open,
      label,
      corrections,
    });

    // printed only in the cup table: came back without a catch
    if (source.cup_participation_points === PARTICIPATION) {
      for (const row of table) {
        if (row.points[source._id] !== PARTICIPATION) continue;
        // the captain is there with a number that isn't another row of theirs
        const listed = (b) =>
          inText(b.captain_name, row.text) &&
          !table.some(
            (t) =>
              t.boat_number === b.boat_number && inText(b.captain_name, t.text),
          );
        if (boats.some((b) => b.boat_number === row.boat_number || listed(b)))
          continue;
        const who = { ...boatOfRow(row, year), ...addedAs(source, row) };
        boats.push({
          boat_number: row.boat_number,
          ...who,
          crew: [],
          starting_place: "-",
          fishes: competition.fishes.map((f) => ({
            id: f.id,
            name: f.name,
            weights: 0,
          })),
          competition_id: competition._id,
          returned: true,
        });
        open.added.push({ label, ...who, boat_number: row.boat_number });
      }
    }
    competitions.push(competition);
    results.push(
      ...boats.map(({ placement: _, ...b }) => ({
        _id: idFor(source._id, "boat", b.boat_number),
        ...b,
      })),
    );
  }

  /** The people of a cup table's row, from the year's results if possible. */
  function boatOfRow(row, year) {
    const same = files.results.find(
      (r) =>
        yearOf(r.competition_id) === year && inText(r.captain_name, row.text),
    );
    if (same) {
      const temp = files.results
        .filter(
          (r) =>
            yearOf(r.competition_id) === year &&
            sameName(r.captain_name, same.captain_name) &&
            r.locality,
        )
        .at(0);
      return {
        captain_name: fix(same.captain_name, same.competition_id),
        temp_captain_name: "-",
        locality: place(temp?.locality),
      };
    }
    const list = tableKey(year);
    const w = tidy(row.text).split(" ");
    const more = w.length >= 4 && book.isFirst(w[2]);
    // the older tables have only captains: "Virtanen Olli Pekka Kitee"
    const names = more && year < 2024 ? 3 : 2;
    // "Anna Laine Olli Niemi Kitee"
    const second = more && names === 2;
    return {
      captain_name: fix(w.slice(0, names).join(" "), list),
      temp_captain_name: second ? fix(w.slice(2, 4).join(" "), list) : "-",
      locality:
        w.length > 5 ? "-" : place(w.slice(second ? 4 : names).join(" ")),
    };
  }

  // some lists have no places: the captain's own from the year's others, with
  // the same boat if possible (two captains can have the same name)
  const yearById = new Map(competitions.map((c) => [c._id, c.year]));
  const homes = new Map();
  const homeKeys = (r) => {
    const captain = `${yearById.get(r.competition_id)} ${words(r.captain_name).join(" ")}`;
    return [`${captain} ${r.boat_number}`, captain];
  };
  for (const r of results) {
    if (r.locality === "-") continue;
    for (const key of homeKeys(r))
      homes.set(key, (homes.get(key) ?? new Set()).add(r.locality));
  }
  for (const r of results) {
    if (r.locality !== "-") continue;
    const known = homeKeys(r)
      .map((key) => homes.get(key))
      .find((places) => places?.size === 1);
    if (known) [r.locality] = known;
  }

  // ---- cups
  const years = [...new Set(competitions.map((c) => c.year))].sort();
  const cups = [];
  const cupIds = new Map();
  const signees = new Map(); // year -> the boats of its new competitions
  for (const year of years) {
    const existing = app.cups.find((c) => c.imported_year === year);
    const cupId = existing ? String(existing._id) : idFor("cup", year);
    cupIds.set(year, cupId);
    const boats = new Map();
    const listed = competitions
      .filter((c) => c.year === year)
      .toSorted((a, b) => a.start_date - b.start_date);
    const table = tables.get(year) ?? [];
    for (const c of listed) {
      for (const r of results.filter((x) => x.competition_id === c._id)) {
        const row = table.find((t) => t.boat_number === r.boat_number);
        const old = boats.get(r.boat_number);
        // a substitute may have led the boat: the table has the cup's captain
        const right = !row || inText(r.captain_name, row.text);
        if (old && (old.right || !right)) continue;
        boats.set(r.boat_number, {
          right,
          boat: {
            boat_number: r.boat_number,
            captain_name: r.captain_name,
            temp_captain_name: r.temp_captain_name,
            crew: r.crew,
            locality: r.locality,
            starting_place: "-",
            competition_id: c._id,
          },
        });
      }
    }
    const list = [...boats.values()]
      .map(({ boat }) => boat)
      .sort((a, b) => a.boat_number - b.boat_number);
    signees.set(cupId, list);
    if (!existing)
      cups.push({
        _id: cupId,
        user_id: userId,
        name: CUP_NAME,
        year: String(year),
        meaningful_competitions: bestOf(year),
        signees: list,
        isPublic: true,
      });
  }
  for (const c of competitions) {
    c.cup_id = cupIds.get(c.year);
    c.cup_name =
      app.cups.find((cup) => String(cup._id) === c.cup_id)?.name ?? CUP_NAME;
  }
  const competitionById = new Map(competitions.map((c) => [c._id, c]));
  for (const r of results)
    r.cup_id = competitionById.get(r.competition_id).cup_id;

  // ---- scores by the app's own rules
  for (const c of competitions) {
    const own = results.filter((r) => r.competition_id === c._id);
    const scores = scoreCompetition(c, own);
    for (const r of own) Object.assign(r, scores.get(r._id));
  }

  // ---- biggest fishes
  const fishes = [];
  for (const f of files.fishes) {
    const c = competitions.find((x) => x.source === f.competition_id);
    if (!c) continue;
    const captain = fix(f.captain_name, f.competition_id);
    const boat = results.find(
      (r) =>
        r.competition_id === c._id &&
        (sameName(r.captain_name, captain) || r.boat_number === f.boat_number),
    );
    // only total points were printed, and the biggest fish
    const species =
      f.fish_id == null
        ? speciesOf({ id: ONLY_BIGGEST, name: f.name })
        : c.fishes.find((s) => s.id === f.fish_id);
    if (!boat || !species) {
      open.fishes.push({
        label: `${c.year} ${c.name}`,
        captain,
        name: f.name,
        weight: f.weight,
      });
      continue;
    }
    fishes.push({
      _id: idFor(f.competition_id, "fish", boat.boat_number, species.id),
      fish_id: species.id,
      boat_number: boat.boat_number,
      captain_name: boat.captain_name,
      name: species.name,
      weight: f.weight,
      competition_id: c._id,
      cup_id: c.cup_id,
    });
  }

  return { cups, competitions, results, fishes, signees, tables, open };
}

/** Gives every boat a number of its own; `boats` are changed in place. */
function numberBoats(boats, context) {
  const { source, table, files, year, open, label, corrections } = context;
  const printed = (row) => row.points[source._id];
  const note = (boat, old, why, sure = true) => {
    open.numbers.push({
      label,
      captain: boat.captain_name,
      old,
      boat_number: boat.boat_number,
      why,
      sure,
    });
  };
  const taken = (number, except) =>
    boats.some((b) => b !== except && b.boat_number === number);

  for (const boat of boats) {
    const given = (corrections.numbers ?? []).find(
      (n) =>
        n.competition === source._id &&
        n.placement === boat.placement &&
        (!n.captain || sameName(n.captain, boat.captain_name)),
    );
    const old = boat.boat_number;
    if (given) {
      boat.boat_number = given.number;
      note(boat, old, "corrections", given.sure !== false);
      continue;
    }
    const rows = table.filter((t) => inText(boat.captain_name, t.text));

    if (old == null) {
      // the same captain's number in the year's other competitions
      const numbers = new Set([
        ...rows.map((t) => t.boat_number),
        ...files.results
          .filter(
            (r) =>
              yearOf(r.competition_id) === year &&
              r.boat_number != null &&
              sameName(r.captain_name, boat.captain_name),
          )
          .map((r) => r.boat_number),
      ]);
      const [number] = numbers;
      if (numbers.size === 1 && !taken(number, boat)) {
        boat.boat_number = number;
        note(boat, old, "year");
      }
      continue;
    }

    // the cup table's number when that one is the captain's and this isn't
    const isOwn = rows.some((t) => t.boat_number === old);
    if (isOwn) continue;
    const row =
      rows.find((t) => t.printed_number === old) ??
      rows.find((t) => printed(t) > PARTICIPATION);
    if (row && !taken(row.boat_number, boat)) {
      boat.boat_number = row.boat_number;
      note(boat, old, row.printed_number === old ? "shared" : "table");
    }
  }

  // still missing, or on two boats: a free number that stands out
  let free = 901;
  const used = new Set();
  for (const boat of boats) {
    if (boat.boat_number != null && !used.has(boat.boat_number)) {
      used.add(boat.boat_number);
      continue;
    }
    const old = boat.boat_number;
    while (taken(free)) free++;
    boat.boat_number = free;
    used.add(free);
    note(boat, old, "free", false);
  }
}

/**
 * Names one or two letters apart, or the same letters in another place:
 * likely the same person. With the same boat number in the same year it is
 * almost certain.
 */
function similarNames(results, yearOfResult) {
  const seen = new Map(); // name -> { count, boats }
  for (const r of results) {
    const entry = seen.get(r.captain_name) ?? { count: 0, boats: new Set() };
    entry.count++;
    entry.boats.add(`${yearOfResult(r)}/${r.boat_number}`);
    seen.set(r.captain_name, entry);
  }
  const names = [...seen.keys()];
  const plain = new Map(names.map((n) => [n, words(n).join(" ")]));
  const pairs = [];
  names.forEach((a, i) => {
    for (const b of names.slice(i + 1)) {
      const x = plain.get(a);
      const y = plain.get(b);
      if (Math.abs(x.length - y.length) > 1) continue;
      if (x !== y && distance(x, y) > 1) continue;
      const [rare, common] =
        seen.get(a).count <= seen.get(b).count ? [a, b] : [b, a];
      pairs.push({
        rare,
        common,
        counts: [seen.get(rare).count, seen.get(common).count],
        sameBoat: [...seen.get(a).boats].some((k) => seen.get(b).boats.has(k)),
      });
    }
  });
  return pairs;
}

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    row = next;
  }
  return row[b.length];
}

module.exports = {
  buildImport,
  similarNames,
  kindOf,
  bestOf,
  idFor,
  inText,
  nameBook,
  nameCorrector,
  people,
  turned,
};
