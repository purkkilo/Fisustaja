// The Express app: routes, login and the built client. index.js starts it.
const express = require("express");
const compression = require("compression");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const history = require("connect-history-api-fallback");
const path = require("path");
const passport = require("passport");
const { linkPreviews } = require("./utils/linkPreview");
const { fail } = require("./utils/responses");
const { securityHeaders } = require("./utils/securityHeaders");
const app = express();

// Middleware
app.use(securityHeaders({ production: process.env.NODE_ENV === "production" }));
// (the change messages in utils/liveUpdates.js ask not to be compressed)
app.use(compression());
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(cookieParser());

// Behind a reverse proxy (e.g. nginx) set TRUST_PROXY=1 so req.ip
// is the client's address; the login limiter counts attempts per IP.
if (process.env.TRUST_PROXY) {
  const hops = Number(process.env.TRUST_PROXY);
  app.set("trust proxy", Number.isNaN(hops) ? process.env.TRUST_PROXY : hops);
}

// The client is served from this same server (and the Vite dev server
// proxies /api), so cross-origin requests are only allowed for origins
// listed in CORS_ORIGINS (comma separated).
const corsOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
if (corsOrigins.length) {
  app.use(cors({ origin: corsOrigins, credentials: true }));
}

// Configure passport
app.use(passport.initialize());
require("./config/passport")(passport);

// Search engines are asked to leave out the name search and the plain data:
// searching for a name there shouldn't bring up all that person's results
app.use(["/api", "/public-names"], (req, res, next) => {
  res.set("X-Robots-Tag", "noindex");
  next();
});

const competitions = require("./routes/api/competitions");
const users = require("./routes/api/users");
const cups = require("./routes/api/cups");
const results = require("./routes/api/results");
const fishes = require("./routes/api/fishes");
const records = require("./routes/api/records");
const health = require("./routes/api/health");

app.use("/api/competitions", competitions);
app.use("/api/users", users);
app.use("/api/cups", cups);
app.use("/api/results", results);
app.use("/api/fishes", fishes);
app.use("/api/records", records);
app.use("/api/health", health);

const PUBLIC = process.env.PUBLIC_DIR || path.join(__dirname, "public");
app.use(linkPreviews(PUBLIC));
app.use(history());

// Static folder. The files in assets have a hash of their content in the
// name, so browsers can keep them; the rest is checked on every visit.
app.use(
  "/assets",
  express.static(path.join(PUBLIC, "assets"), {
    immutable: true,
    maxAge: "1y",
  }),
);
app.use(express.static(PUBLIC));

// Errors passed to next(err): log them, answer without internals
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return;
  fail(res, 500, "Server error");
});

module.exports = app;
