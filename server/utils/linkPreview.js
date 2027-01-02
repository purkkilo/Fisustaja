// What WhatsApp, Facebook and others show of a link to a public page: the
// competition's or the cup's name, the date and the winner. They don't run
// the app, so the server writes these in the page's <head>.
const fs = require("node:fs/promises");
const path = require("node:path");
const express = require("express");
const Competition = require("../models/Competition");
const { parseObjectId } = require("./query");
const { publicCupSummary } = require("./records");
const { withWinners } = require("./winners");

// the page opens without the details if the database is slower than this
const PATIENCE_MS = 1500;
const IMAGE = "/icon-512.png";

const APP = {
  title: "Fisustaja",
  description: "Uistelukilpailujen ja cuppien tulokset",
};
const PAGES = {
  "/": APP,
  "/public-results": {
    title: "Julkiset kilpailut",
    description: "Uistelukilpailujen tulokset vuosittain",
  },
  "/public-cups": {
    title: "Julkiset cupit",
    description: "Cuppien pistetilanteet ja tilastot",
  },
  "/public-names": {
    title: "Hae nimellä",
    description: "Kilpailutulokset kapteenin nimellä",
  },
  "/public-records": {
    title: "Ennätykset",
    description:
      "Cuppien voittajat, suurimmat kalat, saaliit ja eniten voittoja",
  },
  "/privacy": {
    title: "Tietosuoja",
    description: "Mitä henkilötietoja Fisustaja käsittelee ja miksi",
  },
};

const escapeHtml = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const dateOf = (date) =>
  new Date(date).toLocaleDateString("fi-FI", { timeZone: "Europe/Helsinki" });
const listed = (...parts) => parts.filter(Boolean).join(" · ");
const counted = (n, one, many) => n > 0 && `${n} ${n === 1 ? one : many}`;
const named = (people, one, many) =>
  people.length > 0 &&
  `${people.length > 1 ? many : one}: ${people
    .map((p) => p.captain_name)
    .join(", ")}`;

async function aboutCompetition(id) {
  const found = await Competition.findOne({ _id: id, isPublic: true }).lean();
  if (!found) return null;
  const [{ name, locality, start_date, boats, winners }] = await withWinners([
    found,
  ]);
  return {
    title: name,
    description: listed(
      named(winners, "Voittaja", "Voittajat"),
      dateOf(start_date),
      locality,
      counted(boats, "vene", "venettä"),
    ),
  };
}

async function aboutCup(id) {
  const cup = await publicCupSummary(id);
  if (!cup) return null;
  const first = cup.best.filter((boat) => boat.placement === 1);
  return {
    title: `${cup.name} ${cup.year}`,
    description:
      listed(
        cup.provisional
          ? named(first, "Kärjessä", "Kärjessä")
          : named(first, "Voittaja", "Voittajat"),
        counted(cup.competitions, "kilpailu", "kilpailua"),
        counted(cup.boats, "vene", "venettä"),
      ) || PAGES["/public-cups"].description,
  };
}

/** The details, or null if there are none or they take too long. */
async function inTime(details) {
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(resolve, PATIENCE_MS, null);
  });
  try {
    return await Promise.race([details, late]);
  } catch (err) {
    console.error("Link preview:", err.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function tags({ title, description }, origin, address) {
  const properties = {
    "og:site_name": APP.title,
    "og:type": "website",
    "og:locale": "fi_FI",
    "og:title": title,
    "og:description": description,
    "og:url": origin + address,
    "og:image": origin + IMAGE,
  };
  return [
    `<meta name="description" content="${escapeHtml(description)}" />`,
    ...Object.entries(properties).map(
      ([property, content]) =>
        `<meta property="${property}" content="${escapeHtml(content)}" />`,
    ),
  ].join("\n    ");
}

/**
 * Serves the app's page with a preview on the public addresses.
 * @param {string} folder where the built app is
 */
function linkPreviews(folder) {
  const router = express.Router();

  const send = async (req, res, next, details) => {
    let page;
    try {
      page = await fs.readFile(path.join(folder, "index.html"), "utf8");
    } catch {
      return next(); // not built
    }
    const origin = `${req.protocol}://${req.get("host")}`;
    const head = tags(details, origin, req.path);
    return res
      .set("Cache-Control", "public, max-age=0")
      .type("html")
      .send(page.replace("</head>", () => `  ${head}\n  </head>`));
  };

  for (const [address, details] of Object.entries(PAGES)) {
    router.get(address, (req, res, next) => send(req, res, next, details));
  }
  const ofOne = (address, about) =>
    router.get(`${address}/:id`, async (req, res, next) => {
      const id = parseObjectId(req.params.id);
      // a private one looks the same as a missing one
      const details = id && (await inTime(about(id)));
      return send(req, res, next, details || PAGES[address]);
    });
  ofOne("/public-results", aboutCompetition);
  ofOne("/public-cups", aboutCup);
  return router;
}

module.exports = { linkPreviews };
