// What a phone's small screen and keyboard have broken before.
const { test, expect, devices } = require("@playwright/test");
const { addCompetition, expectAccessible } = require("./helpers");
const { users, login } = require("./users");

test.describe.configure({ mode: "parallel" });
const { userAgent, isMobile, hasTouch } = devices["Pixel 7"];
test.use({
  userAgent,
  isMobile,
  hasTouch,
  viewport: { width: 360, height: 740 },
});

/** Is the whole of it on the screen, with nothing on top of it? */
const inReach = (locator) =>
  locator.evaluate((element) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    const hit = document.elementFromPoint(
      (left + right) / 2,
      (top + bottom) / 2,
    );
    return left >= 0 && right <= innerWidth && element.contains(hit);
  });

test.describe("a visitor", () => {
  // an English browser that has never been here
  test.use({ locale: "en-US", storageState: { cookies: [], origins: [] } });

  test("gets Finnish, and every public page from the menu", async ({
    page,
  }) => {
    const html = page.locator("html");
    const menu = page.getByRole("button", { name: "Päävalikko" });
    await page.goto("/public-cups");
    await expect(html).toHaveAttribute("lang", "fi");

    await menu.click();
    for (const name of [
      "Julkiset kilpailut",
      "Julkiset cupit",
      "Hae nimellä",
      "Ennätykset",
    ]) {
      await expect(page.getByRole("link", { name })).toBeVisible();
    }
    await expectAccessible(page, "public menu");
    await page.getByRole("link", { name: "Ennätykset" }).click();
    await page.waitForURL("**/public-records");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Ennätykset",
    );

    // English stays when it is picked
    await menu.click();
    await page.getByRole("button", { name: "FI: Vaihda kieli" }).click();
    await expect(html).toHaveAttribute("lang", "en");
    await page.reload();
    await expect(html).toHaveAttribute("lang", "en");
  });

  test("the English that was saved without asking is forgotten", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem(
        "preferences",
        JSON.stringify({ isDark: true, lang: "en" }),
      ),
    );
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "fi");
    await expect(page.locator(".v-application")).toHaveClass(/v-theme--dark/);
  });

  test("is told about an unknown cup once", async ({ page }) => {
    await page.goto(`/public-cups/${"0".repeat(24)}`);
    await expect(page.getByText("Cuppia ei löytynyt")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(page.locator(".fs-toast")).toHaveCount(0);
  });
});

test("public results on a phone", async ({ page, context }) => {
  await login(page, users.organizer);
  const { id } = await addCompetition(context.request, "Kännykkäkisa");

  const source = { source_url: "https://www.example.com/tulokset.pdf" };
  const saved = await context.request.put(`/api/competitions/${id}/source`, {
    data: source,
  });
  expect(saved.ok(), await saved.text()).toBe(true);

  await test.step("the winner is on the first screen", async () => {
    await page.goto(`/public-results/${id}`);
    await expect(page.getByText("Päivittyy itsestään")).toBeVisible();
    const first = page.getByRole("link", { name: "Kippari 3" }).first();
    await expect(first).toBeVisible();
    expect(await inReach(first)).toBe(true);
    // the PDF of everything and the source are under the results
    const pdf = page.getByRole("button", { name: "Lataa kaikki tulokset" });
    const top = async (e) => (await e.boundingBox()).y;
    const from = page.getByRole("link", { name: "example.com (PDF)" });
    expect(await top(pdf)).toBeGreaterThan(await top(first));
    expect(await top(from)).toBeGreaterThan(await top(pdf));
  });

  await test.step("a race that hasn't started promises no results", async () => {
    const next = await addCompetition(context.request, "Tuleva kisa", {
      startsIn: 24,
      boats: 0,
    });
    await page.clock.install();
    await page.goto("/public-results");
    const card = page.getByRole("link", { name: /Tuleva kisa.*Avaa kilpailu/ });
    await card.click();
    await page.waitForURL(`**/public-results/${next.id}`);
    await expect(page.getByText(/Kilpailu alkaa .* klo /)).toBeVisible();
    await expect(page.getByText("Päivittyy itsestään")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /PDF|Lataa/ })).toHaveCount(
      0,
    );
    await expectAccessible(page, "a race that hasn't started");

    // the page is left open until the race has started
    await page.clock.fastForward("24:01:00");
    await expect(page.getByText("Päivittyy itsestään")).toBeVisible();
    await expect(page.getByText(/Kilpailu alkaa /)).toHaveCount(0);
  });

  await test.step("the footer leads to the privacy page", async () => {
    await page.getByRole("link", { name: "Tietosuoja" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Tietosuoja",
    );
    const robots = await context.request.get("/robots.txt");
    expect(robots.headers()["content-type"]).toContain("text/plain");
    expect(await robots.text()).toContain("Disallow: /c/");
  });
});

test("the login page reads a phone's keyboard, and its error fits", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Käyttäjänimi").fill("Liisa");
  await page.getByLabel("Salasana", { exact: true }).fill("wrong");
  await page.keyboard.press("Enter");
  const alert = page.locator(".v-alert");
  await expect(alert).toContainText("ei täsmää");
  expect(
    await alert.evaluate((e) => e.scrollHeight - e.clientHeight),
  ).toBeLessThanOrEqual(0);

  await page.getByLabel("Salasana", { exact: true }).fill("liisa-password");
  await page.keyboard.press("Enter");
  await page.waitForURL("**/dashboard");
});

test("a race day on a phone", async ({ page, context }) => {
  await login(page, users.organizer);
  const { id } = await addCompetition(context.request, "Puhelinkisa");
  const toast = page.locator(".fs-toast .v-snackbar__content");

  await test.step("the catch of each species is on the screen", async () => {
    await page.goto(`/c/${id}/overview`);
    const weights = page.locator(".catch-list__kg");
    await expect(weights).toHaveCount(3);
    for (const weight of await weights.all()) {
      await weight.scrollIntoViewIfNeeded();
      expect(await inReach(weight)).toBe(true);
    }
  });

  await test.step("the message leaves the save button in reach", async () => {
    await page.goto(`/c/${id}/signing`);
    const save = page.getByRole("button", { name: "Tallenna vene" });
    const captain = page.getByLabel("Kapteeni", { exact: true });
    await captain.fill("kippari 4");
    await expect(page.getByText("Kippari 4 on jo veneessä 4.")).toBeVisible();
    await expectAccessible(page, "a captain in two boats");
    await captain.fill("Kippari 5");
    await expect(page.getByText("on jo veneessä")).toHaveCount(0);
    await page.getByLabel("Seura/Paikkakunta").fill("Kuopio");
    await save.click();
    await expect(toast).toContainText("lisätty");
    // the next boat is typed while the message is still there
    await captain.fill("Kippari 6");
    await page.getByLabel("Seura/Paikkakunta").fill("Kuopio");
    await save.evaluate((e) => e.scrollIntoView({ block: "end" }));
    await expect(toast).toBeVisible();
    expect(await inReach(save)).toBe(true);
    page.once("dialog", (dialog) => dialog.accept()); // it is left unsaved
  });

  await test.step("kilos and a digit too many", async () => {
    await page.goto(`/c/${id}/weighing`);
    await page.getByText("Kippari 4").first().click();
    const pike = page.getByLabel("Hauki: paino grammoina");
    const save = page.getByRole("button", { name: "Tallenna ja seuraava" });
    await pike.pressSequentially("1,5");
    await expect(page.getByText("kokonaisina grammoina")).toBeVisible();
    await expectAccessible(page, "kilos in a weight field");
    await save.click();
    await expect(toast).toContainText("kokonaisina grammoina");
    await expect(pike).toBeFocused();
    await page.getByRole("button", { name: /Käytä 1\s500 g/ }).click();
    await expect(pike).toHaveValue("1500");

    await pike.fill("150000");
    await save.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(/Hauki: 150\s000 g eli 150 kg/);
    await dialog.getByRole("button", { name: "Peruuta" }).click();
    await expect(pike).toHaveValue("150000");
    await save.click();
    await dialog.getByRole("button", { name: "Tallenna silti" }).click();
    await expect(toast).toContainText("Vene 4 punnittu.");
  });
});
