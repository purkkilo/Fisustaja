// Browser tests of the whole app (npm run test:e2e), see e2e/server.js.
const { defineConfig } = require("@playwright/test");

const PORT = 5988;
const ORIGIN = `http://localhost:${PORT}`;
const ci = !!process.env.CI;

module.exports = defineConfig({
  testDir: "e2e",
  outputDir: "e2e/results",
  timeout: 60_000,
  // more at once only slows them past their time limits
  workers: ci ? undefined : 3,
  forbidOnly: ci,
  reporter: ci ? [["github"], ["list"]] : "list",
  use: {
    actionTimeout: 8_000,
    navigationTimeout: 10_000,
    baseURL: ORIGIN,
    locale: "fi-FI",
    // the app in Finnish
    storageState: {
      cookies: [],
      origins: [
        {
          origin: ORIGIN,
          localStorage: [
            { name: "preferences", value: JSON.stringify({ lang: "fi" }) },
          ],
        },
      ],
    },
    timezoneId: "Europe/Helsinki",
    viewport: { width: 1400, height: 900 },
    trace: "retain-on-failure",
    // Windows has Edge, so there is no browser to download
    channel: !ci && process.platform === "win32" ? "msedge" : undefined,
  },
  webServer: {
    command: "node e2e/server.js",
    url: ORIGIN,
    env: { PORT: String(PORT) },
    stdout: "pipe",
  },
});
