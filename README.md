# Fisustaja

A web app for running fishing competitions, either standalone or linked together into a Cup. It covers the whole race day: signing boats in, weighing the catch, and publishing results and statistics.

I built it for myself, on and off since 2020, mainly to learn Node, MongoDB, JavaScript and Vue. It's definitely not the most efficient or the most clever design, because I wanted to explore different things along the way. In 2026 the frontend was migrated from Vue 2 to Vue 3.5, Vuetify 4 and Vite (see [MIGRATION.md](MIGRATION.md)), and the auth, API and UI were reworked.

The results used as example data come from [savo-karjalacup](https://www.savokarjalacup.com/tulokset/). The app runs at https://fisustaja.onrender.com (see [Hosting on Render](#hosting-on-render)).

## Features

- **Competitions and cups**: create competitions with their own fish species, multipliers and schedule, and link them into a cup with cumulative points
- **Signing**: register boats and teams into a competition, or import them from a CSV file, also with the weights of finished results (the file is shown for checking first, and there is a template to fill in); a boat number can only be used once per competition
- **Weighing**: weigh queue that narrows down as you type, per-species weight inputs, biggest fish entries, live standings and Undo after a save. Signing and weighing show the other laptops' changes right away, so several can work at once. Without a connection signed boats and weighings wait in the browser and are sent again by themselves, and what is typed is kept over a reload. If another laptop gave the same number or changed the same boat meanwhile, the page asks what to do. Importing boats and deleting saved ones need the connection
- **Opens without a connection**: a device where somebody is logged in keeps the app and the competitions opened on it, so a reload or a restarted browser doesn't stop signing and weighing. The page tells how old its data is, and catches up when the server answers again. Logging out removes the kept data. The app can also be added to a phone's home screen
- **Race-day status**: the server keeps one status per competition (draft, signing, weighing, all in, final) and calculates all points, placements and cup points
- **Results**: individual and team results, podium, biggest fishes, biggest catches and statistics charts
- **Cup overview**: standings and statistics across all competitions in a cup; a new competition can copy its settings from the cup's previous one
- **Sharing**: PDF and CSV export, plus phone-friendly public result pages for competitions and cups marked as public (shareable link or the phone's share sheet) and a public page listing what is live now and every competition by year with its winner. A link shared in WhatsApp or Facebook shows the competition's name, date and winner
- **Records**: a public page with the best three of every cup by year, the biggest fishes and catches of each species, who has won the most, and the closest and biggest competitions
- **Accounts**: login with httpOnly cookies and login rate limiting; everyone can change their own email and password; admins create users, give them a new password, remove them (their cups and competitions move to the admin) and see everyone's cups and competitions
- Finnish and English UI, light and dark theme

## Tech stack

|          |                                                                                  |
| -------- | -------------------------------------------------------------------------------- |
| Frontend | Vue 3.5, Vuetify 4, Pinia, Vue Router, vue-i18n, Chart.js, jsPDF, Vite           |
| Backend  | Node.js, Express 5, MongoDB with Mongoose 9, Passport (JWT)                      |
| Tests    | Node's built-in test runner (API), Vitest (client helpers), Playwright (browser) |

## Getting started

### Requirements

- Node.js 22.18+ or 24.11+ (needed by the client build tools)
- MongoDB 8 on your own computer for development: `winget install MongoDB.Server --version 8.0.23` on Windows, or see [the instructions](https://www.mongodb.com/docs/manual/installation/)
- For the real data, a MongoDB of your choice, such as [MongoDB Atlas](https://www.mongodb.com/docs/atlas/getting-started/)

### Setup

1. Copy [server/template.env](server/template.env) to `server/.env` and fill it in with the real database (see the table below). Development doesn't need it.
2. Install dependencies in both the root and the client:

   ```bash
   npm install
   cd client && npm install
   ```

### Development

```bash
npm run dev
```

This runs the API on port 5000 and the Vite dev server on http://localhost:8080, which proxies `/api` to the API. The API restarts by itself when its code or `server/dev.env` changes (Node's watch mode). You can also run them separately with `npm run dev:server` and `npm run dev:client`.

Development uses the database `fisustaja-dev` on your own computer ([server/dev.env](server/dev.env)) and refuses to start with any other computer's database. To fill it with a copy of the real data:

```bash
npm run copy-data
```

This only reads the real database (`server/.env`) and replaces everything in the development one. The same users and passwords work in the copy. If the development database has competitions that aren't in the real one, it lists them and asks first.

To send competitions the other way, for example after a race day run on your own computer without the internet:

```bash
npm run send-data
```

This lists the competitions that are only in the development database, asks which ones to send and shows what goes with them before writing anything: the boats, the biggest fishes and the cup, whose list of boats gets the new ones. A competition that is already in the real database is never changed, so later changes to it are made there.

Competitions made for trying things out are marked with _Testikilpailu_ in their settings, and a whole cup with _Testicup_ in its details. Tests are never public or counted in a real cup, and `send-data` leaves them out.

The results of the years before the app come from PDFs. `npm run import-history:dev` adds them to the development database from the git-ignored `import/` folder and writes what to check to `import/review.md`; `npm run undo-import:dev` takes them back. Without `:dev` both work on the real database (`server/.env`). Corrections go to `import/corrections.json`, after which the import can be run again.

`npm run add-sources:dev` links the Savo-Karjala Cup competitions and cups to the result files on savokarjalacup.com, and puts right the biggest fishes that are known to be wrong. It shows what would change and never replaces a link or a remark somebody has written. `npm run add-sources` does the same to the real database, after asking. The links can also be edited by hand in a competition's settings and on a cup's page.

### Sharing

Each competition and cup belongs to the user who made it. The owner shares it under _Käyttäjät_, in the competition's settings or on the cup's page, with other users by their username. Admins make the accounts and can do everything everywhere.

| Role         | Can                                                                                                             |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| _Punnitsija_ | sign boats in and weigh them                                                                                    |
| _Järjestäjä_ | also change the settings, publish, finish and open, edit the cup and its boats, and add competitions to the cup |
| _Omistaja_   | also delete, change a competition's cup, and add and remove people                                              |

A role in a cup is a role in each of its competitions. The rules are in `server/utils/ownership.js`; the app only hides what the server would refuse.

### Finished competitions

Finishing a competition (_Kilpailu on päättynyt_ in its publish menu) locks it: the server refuses changes to its boats, weighings, fishes and settings, and deleting it, until it is opened again. Publishing still works. A signed boat or a weighing that was made without a connection and arrives after the lock stays on its laptop and is sent when the competition is opened.

### Production

```bash
npm run build-app   # builds the client into server/public
npm start           # Express serves the API and the built client
```

On start the server builds the missing indexes and moves competitions saved by older versions from `state` / `isFinished` to `status`, storing their points and placements. Some indexes are unique: a boat number in a competition, a boat's biggest fish per species, and a user's name and email. MongoDB can't build one while the database has duplicates; the server logs it and keeps running.

### Hosting on Render

[render.yaml](render.yaml) has the settings for [Render](https://render.com): how to build and start the app, the region and the plan. The app needs a server that stays on, and only one of them, because the live updates, the save queue, the login limiter and the answers kept for visitors are in its memory.

1. In Render, choose _New > Blueprint_ and pick this repository. It asks for `MONGODB_URI` and `DB`; the same values as in `server/.env` use the real database. It makes a `SECRET` of its own.
2. In the service's _Connect > Outbound_ tab, copy the addresses to MongoDB Atlas under _Network Access_. Until then the server can't reach the database, and the deploy waits and fails: try it again after adding them.
3. Check that the login limiter sees each visitor's own address. `/api/health` shows the address it sees; it has to be your own public address, also when you try to make one up:

   ```bash
   curl -H "X-Forwarded-For: 1.2.3.4" https://<your app>.onrender.com/api/health
   ```

   If it shows `1.2.3.4`, make `TRUST_PROXY` in `render.yaml` smaller; if it shows some other address that isn't yours, make it larger.

A service that was made by hand doesn't read `render.yaml`: copy the same values to its _Settings_ and _Environment_ pages, and change them there.

After that a push to `master` goes live by itself once GitHub's checks have passed. The old server finishes the saves it is doing before it stops, but it's still best not to push during a race.

The `free` plan sleeps after 15 minutes without visitors, and the next one waits about a minute. For the race season change `plan` in `render.yaml` to `0.5c-512mb`.

### Checking the data

```bash
npm run check-data   # only reports
npm run fix-data     # repairs what it can
```

This finds the duplicates, and what older versions left wrong: boats that aren't in their competition's cup, old cup names, and biggest fishes with an old captain. `fix-data` repairs those and deletes all but the heaviest of repeated biggest fishes. Repeated boat numbers and users are only listed. These use the real database; `npm run check-data:dev` and `npm run fix-data:dev` do the same to the development one. Take a backup before `fix-data`, and start the server again after it to build the indexes.

### Tests and linting

```bash
npm test              # server and client suites
npm run test:server   # API routes only; they run against in-memory stand-ins, no MongoDB needed
npm run test:e2e      # clicks through a race day and the accounts in a browser, checks every page's accessibility
npm run lint          # the server and the browser tests; the client has its own rules:
cd client && npm run lint
```

The browser tests in `e2e` build the client into `e2e/dist` and start their own server with made-up users. They never read `server/.env`: the data is in memory, or in a local MongoDB named by `E2E_MONGODB_URI` (its `fisustaja-e2e` database is emptied first). On Windows they use Edge; elsewhere run `npx playwright install chromium` once.

GitHub runs all of these on every push, the browser tests against a real MongoDB ([.github/workflows/checks.yml](.github/workflows/checks.yml)).

### Without a connection

Two things are kept in the browser's Cache storage once somebody has logged in on the device:

- the built app, by the service worker [client/offline/sw.js](client/offline/sw.js). The page itself is always asked from the server first; the kept one is opened when there is no answer in four seconds. A new version replaces the old one by itself. The service worker is only in the built app, not in `npm run dev`
- the data of the pages used on a race day, by [client/src/utils/copies.js](client/src/utils/copies.js): the dashboard's lists and each competition that was opened

What waits to be saved is apart from these, in localStorage ([client/src/composables/useOutbox.js](client/src/composables/useOutbox.js)). Settings, cup pages and logging in need the connection.

### Security headers

[server/utils/securityHeaders.js](server/utils/securityHeaders.js) tells the browser to run and load only the app's own files (the fonts are in the build too), and in production to use only HTTPS. Anything new from another site has to be allowed there. The Vite dev server doesn't send these; the browser tests do, and they fail when something is blocked.

### Privacy page and search engines

`/privacy` (linked from the footer) tells what personal data the app keeps, shows and why. Its text is `privacy-page` in [client/src/locales](client/src/locales) and its date is in [Privacy.vue](client/src/views/Privacy.vue): change both when the app starts to keep or show something new. `VITE_CONTACT_EMAIL` in [client/.env](client/.env) is the address people can write to; everyone sees it. Without one the page tells them to ask the organizer.

[robots.txt](client/public/robots.txt) keeps search engines off the organizers' pages, and the server asks them to leave out the name search ([server/app.js](server/app.js)). Public competitions, cups and records can be in their results.

### Environment variables

| Variable       | Description                                                                                |
| -------------- | ------------------------------------------------------------------------------------------ |
| `MONGODB_URI`  | MongoDB connection string                                                                  |
| `DB`           | Database name                                                                              |
| `SECRET`       | Secret for signing auth tokens                                                             |
| `NODE_ENV`     | `development` or `production` (production needs HTTPS: auth cookies are sent only over it) |
| `PORT`         | Optional, defaults to 5000                                                                 |
| `TRUST_PROXY`  | Optional, the number of proxies in front, so the login limiter sees real client IPs        |
| `CORS_ORIGINS` | Optional, comma separated origins allowed to call the API from another site                |

## Project structure

```
client/          Vue app (Vite)
  src/views/       pages
  src/components/  UI split by feature (signing, weighting, results, cup...)
  src/utils/       scoring, standings and statistics helpers, with tests
  src/pdf/         PDF export
  src/locales/     fi / en translations
e2e/             browser tests of the whole app
server/          Express API
  app.js           the app itself; index.js connects the database and starts it
  routes/api/      competitions, cups, results, fishes, records, users
  utils/scoring.js points, placements, cup points and status (the only place they are calculated)
  utils/linkPreview.js  what WhatsApp and others show of a link to a public page
  utils/liveUpdates.js  tells the open pages about changes right away (Server-Sent Events)
  utils/publicCompetition.js  a public competition for visitors, kept in memory until it changes
  utils/inTurn.js  makes the changes to one competition one at a time
  scripts/         npm run check-data, fix-data, copy-data, send-data and import-history
  dev.env          settings of npm run dev; the real ones are in .env
  models/          Mongoose models
  test/            API tests
```

## Post-mortem?

If I would start this project from 0 right now, I would probably use Go for the backend and Svelte or Vue 3 without Vuetify for the frontend. Not because I know those technologies better, but I've heard Go is great for server stuff, and I'd like to learn Go and Svelte (or some other framework than Vue or React) more.

## Todo (if I want to dedicate more time on this)

- More time on API design
- Remove remaining duplicate code
- Faster first load
- Caching?
- Docker?
- QR code / RFID support for signing and weighing
- Reading weights straight from a USB scale

## License

[MIT](LICENSE)
