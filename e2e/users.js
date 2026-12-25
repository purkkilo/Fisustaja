const { fillFirst } = require("./cursor");

// Made-up accounts of the browser tests, created by server.js.
const users = {
  admin: { name: "admin", password: "admin-password", is_admin: true },
  organizer: { name: "liisa", password: "liisa-password", is_admin: false },
  // sharing: Leena's cup and competition
  owner: { name: "leena", password: "leena-password", is_admin: false },
  helper: { name: "olli", password: "olli-password", is_admin: false },
  weigher: { name: "veera", password: "veera-password", is_admin: false },
};

/** Log in on the login page and wait for the dashboard. */
async function login(page, { name, password }) {
  await page.goto("/login");
  await fillFirst(page.getByLabel("Käyttäjänimi"), name);
  await page.getByLabel("Salasana", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Kirjaudu" }).click();
  await page.waitForURL("**/dashboard");
}

module.exports = { users, login };
