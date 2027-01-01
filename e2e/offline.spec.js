// Two laptops signing boats in while one of them has no connection.
const { test, expect } = require("@playwright/test");
const { users, login } = require("./users");
const { addCompetition, expectAccessible } = require("./helpers");

test("boats signed in without a connection", async ({ page, browser }) => {
  await login(page, users.admin);
  const { id } = await addCompetition(page.request, "Katkokisa");
  const other = await (await browser.newContext()).newPage();
  await login(other, users.admin);
  const captain = (laptop) => laptop.getByLabel("Kapteeni", { exact: true });
  const list = page.locator(".signed");
  const banner = page.locator(".unsent");

  async function sign(laptop, number, name) {
    await laptop.locator("#boat-number").fill(String(number));
    await captain(laptop).fill(name);
    await laptop.getByLabel("Seura/Paikkakunta").fill("Kuopio");
    await laptop.getByRole("button", { name: "Tallenna vene" }).click();
    await expect(laptop.locator(".signed")).toContainText(name);
  }
  async function rename(laptop, number, name) {
    await laptop
      .getByRole("button", { name: new RegExp(`^Avaa vene ${number}:`) })
      .click();
    await captain(laptop).fill(name);
    await laptop.getByRole("button", { name: "Tallenna muutokset" }).click();
    await expect(laptop.locator(".signed")).toContainText(name);
  }

  await page.goto(`/c/${id}/signing`);
  await other.goto(`/c/${id}/signing`);
  await expect(list).toContainText("Kippari 4");

  await test.step("they wait, and can be changed and weighed", async () => {
    await page.context().setOffline(true);
    await sign(page, 5, "Viides Vene");
    await sign(page, 6, "Kuudes Vene");
    await sign(page, 7, "Turha Vene");
    await rename(page, 1, "Oma Muutos");
    await page.getByRole("button", { name: /^Avaa vene 7:/ }).click();
    await page.getByRole("button", { name: "Poista vene" }).click();
    await page.locator(".fs-swal .swal2-confirm").click();
    await expect(list).not.toContainText("Turha Vene");

    await page.getByRole("link", { name: "Punnitus" }).first().click();
    await page.getByLabel("Hae vene").fill("5");
    await page.getByLabel("Hae vene").press("Enter");
    await page.getByLabel("Hauki: paino grammoina").fill("7000");
    await page.getByRole("button", { name: "Tallenna ja seuraava" }).click();
    await expect(banner).toContainText("ja 1 punnitus odottaa tallennusta");
  });

  await test.step("the other laptop uses the same numbers", async () => {
    await sign(other, 5, "Toinen Viides");
    await rename(other, 1, "Toisen Muutos");
  });

  await test.step("the page asks about them", async () => {
    await page.context().setOffline(false);
    await expect(banner).toContainText(
      "Veneen 5 (Viides Vene) numero on jo käytössä",
    );
    const cards = banner
      .locator(".unsent__row", { hasText: "Veneen 1 tietoja on muutettu" })
      .locator(".sides__card");
    await expect(cards.nth(0)).toContainText("Oma Muutos");
    await expect(cards.nth(1)).toContainText("Toisen Muutos");
    await expectAccessible(page, "boats that need a decision");
    await banner.getByRole("button", { name: "Käytä numeroa 7" }).click();
    await banner.getByRole("button", { name: "Käytä toisen koneen" }).click();
    await expect(banner).toBeHidden();
  });

  await test.step("both laptops have the same boats", async () => {
    const boats = other.locator(".signed tbody tr");
    await expect(boats).toHaveCount(7);
    await expect(boats.nth(0)).toContainText("Toisen Muutos");
    await expect(boats.nth(4)).toContainText("Toinen Viides");
    await expect(boats.nth(5)).toContainText("Kuudes Vene");
    await expect(boats.nth(6)).toContainText("Viides Vene");
    // the weighing went to the right boat
    await page.goto(`/c/${id}/results`);
    const first = page.locator(".v-data-table tbody tr").first();
    await expect(first).toContainText("Viides Vene");
    await expect(first).toContainText(/7\s000/);
  });
  await other.context().close();
});

test("the app opens without a connection", async ({ page, context }) => {
  await login(page, users.admin);
  const { id } = await addCompetition(page.request, "Pilvikisa");
  const { id: unopened } = await addCompetition(page.request, "Outokisa");
  const kept = page.getByText("Ei yhteyttä palvelimeen.");
  const list = page.locator(".signed");

  await page.goto(`/c/${id}/weighing`);
  await expect(page.getByLabel("Hae vene")).toBeVisible();
  await page.goto("/dashboard");
  await page.getByRole("textbox", { name: "Hae kilpailuja" }).fill("Pilvikisa");
  await expect(page.getByRole("row", { name: "Pilvikisa" })).toBeVisible();
  // the app itself is kept in the background
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForTimeout(500);

  await test.step("the pages open, and say how old they are", async () => {
    await context.setOffline(true);
    await page.goto("/dashboard");
    await expect(kept).toBeVisible();
    await expectAccessible(page, "the dashboard without a connection");
    await page.goto(`/c/${unopened}/overview`);
    await expect(
      page.getByText("Kilpailua ei ole avattu tällä laitteella"),
    ).toBeVisible();
    await page.goto(`/c/${id}/settings`);
    await expect(page.getByText("Asetuksia voi muuttaa vasta")).toBeVisible();
    await page.goto(`/c/${id}/results`);
    await expect(kept).toBeVisible();
    await expect(page.locator(".v-data-table tbody tr").first()).toContainText(
      "Kippari 3",
    );
  });

  await test.step("a boat signed in and weighed outlives a reload", async () => {
    await page.goto(`/c/${id}/signing`);
    await expect(list).toContainText("Kippari 4");
    await page.locator("#boat-number").fill("5");
    await page.getByLabel("Kapteeni", { exact: true }).fill("Pilvi Vene");
    await page.getByLabel("Seura/Paikkakunta").fill("Kuopio");
    await page.getByRole("button", { name: "Tallenna vene" }).click();
    await expect(list).toContainText("Pilvi Vene");

    await page.goto(`/c/${id}/weighing`);
    await page.getByLabel("Hae vene").fill("5");
    await page.getByLabel("Hae vene").press("Enter");
    await page.getByLabel("Hauki: paino grammoina").fill("7000");
    await page.getByRole("button", { name: "Tallenna ja seuraava" }).click();
    await expect(page.locator(".unsent")).toContainText("1 punnitus");
    await page.reload();
    await expect(page.locator(".unsent")).toContainText("1 punnitus");
    await expect(kept).toBeVisible();
    await expectAccessible(page, "weighing without a connection");
  });

  await test.step("everything is saved when the connection is back", async () => {
    await context.setOffline(false);
    await expect(page.locator(".unsent")).toBeHidden({ timeout: 15_000 });
    await expect(kept).toBeHidden({ timeout: 20_000 });
    await page.goto(`/c/${id}/results`);
    const first = page.locator(".v-data-table tbody tr").first();
    await expect(first).toContainText("Pilvi Vene");
    await expect(first).toContainText(/7\s000/);
  });

  await test.step("logging out without one forgets the user", async () => {
    await page.goto("/profile");
    await context.setOffline(true);
    await page
      .getByRole("main")
      .getByRole("button", { name: "Kirjaudu ulos" })
      .click();
    await expect(
      page.getByRole("banner").getByRole("link", { name: "Kirjaudu" }),
    ).toBeVisible();
    await page.goto(`/c/${id}/weighing`);
    await page.waitForURL("**/login?**");
    expect(await page.evaluate(() => caches.has("fisustaja-copies"))).toBe(
      false,
    );
    // the login's cookies go as soon as the server can be reached
    await context.setOffline(false);
    await page.goto("/dashboard");
    await page.waitForURL("**/login?**");
    expect((await page.request.get("/api/users/me")).status()).toBe(401);
  });
});
