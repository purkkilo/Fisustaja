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
