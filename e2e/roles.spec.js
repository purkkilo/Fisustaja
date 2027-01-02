// Sharing a cup and a competition: what a weigher and an organizer get.
const { test, expect } = require("@playwright/test");
const { addCompetition, expectAccessible } = require("./helpers");
const { users, login } = require("./users");

test("a cup and a competition shared with others", async ({
  page,
  context,
  browser,
}) => {
  test.slow();
  await login(page, users.owner);
  const name = "Jaettu kisa";
  const { id, cup_id } = await addCompetition(context.request, name);
  const username = page.getByLabel("Käyttäjänimi");
  const add = page.getByRole("button", { name: "Lisää käyttäjä" });
  const person = (user) => page.getByLabel(`Käyttäjän ${user.name} rooli`);
  const enter = async (user) => {
    const theirs = await (await browser.newContext()).newPage();
    await login(theirs, user);
    return theirs;
  };

  await test.step("the owner adds a weigher to the cup", async () => {
    await page.goto(`/cups/${cup_id}`);
    await username.fill("kuka");
    await add.click();
    await expect(
      page.getByText("Tällä nimellä ei ole käyttäjää"),
    ).toBeVisible();
    await username.fill(users.weigher.name);
    await add.click();
    await expect(person(users.weigher)).toBeVisible();
    await expect(username).toHaveValue("");
    await expectAccessible(page, "a cup's people");
  });

  await test.step("and an organizer to the competition", async () => {
    await page.goto(`/c/${id}/settings`);
    await expect(page.getByText(`Cupista ${name}`)).toBeVisible();
    await page
      .getByRole("combobox", { name: "Rooli", exact: true })
      .click({ force: true }); // Vuetify's field is on top of the input
    await page.getByRole("option", { name: "Järjestäjä" }).click();
    await username.fill(users.helper.name);
    await add.click();
    await expect(person(users.helper)).toBeVisible();
    await expectAccessible(page, "a competition's people");
  });

  const weigher = await enter(users.weigher);
  await test.step("the weigher weighs, and nothing else", async () => {
    const row = weigher.getByRole("row", { name });
    await expect(row.getByText("Jaettu", { exact: true })).toBeVisible();
    await expectAccessible(weigher, "a shared competition on the dashboard");
    // (the second one is its cup)
    await row.getByRole("link", { name }).first().click();
    await weigher.waitForURL("**/overview");
    const header = weigher.locator(".fs-comp-header");
    await expect(header.getByRole("link", { name: "Tulokset" })).toBeVisible();
    await expect(header.getByRole("link", { name: "Asetukset" })).toBeHidden();
    await expect(weigher.locator(".publish-menu__btn")).toBeHidden();
    await expect(weigher.getByText("Muokkaa asetuksia")).toHaveCount(0);
    await expectAccessible(weigher, "a weigher's overview");

    await weigher.goto(`/c/${id}/weighing`);
    await weigher.getByLabel("Hae vene").fill("4");
    await weigher.getByLabel("Hae vene").press("Enter");
    await weigher.getByLabel("Hauki: paino grammoina").fill("4000");
    await weigher.getByRole("button", { name: "Tallenna ja seuraava" }).click();
    await expect(weigher.getByText("Punnitut (4)")).toBeVisible();

    await weigher.goto(`/cups/${cup_id}`);
    await expect(weigher.getByText("Kippari 1").first()).toBeVisible();
    for (const button of ["Lisää", "Muokkaa Kippari 1", "Uusi kilpailu"]) {
      await expect(
        weigher
          .getByRole("main")
          .getByRole("button", { name: button, exact: true }),
      ).toHaveCount(0);
    }
    await expectAccessible(weigher, "a weigher's cup");
  });

  await test.step("the organizer changes the settings", async () => {
    const helper = await enter(users.helper);
    await helper.goto(`/c/${id}/settings`);
    await helper.getByRole("button", { name: "Muokkaa tietoja" }).click();
    await expect(
      helper.getByLabel("Onko kilpailu osa jotain cuppia?"),
    ).toBeDisabled();
    await helper.getByLabel("Paikkakunta").fill("Joensuu");
    await expectAccessible(helper, "an organizer's settings form");
    await helper.getByRole("button", { name: "Tallenna" }).click();
    await expect(helper.getByText("Joensuu").first()).toBeVisible();
    await expect(
      helper.getByRole("button", { name: "Poista kilpailu" }),
    ).toHaveCount(0);
    await expect(helper.getByText("veera")).toBeVisible();
    await expect(
      helper.getByRole("button", { name: "Lisää käyttäjä" }),
    ).toHaveCount(0);

    await helper.locator(".publish-menu__btn").click();
    await helper.getByLabel("Kilpailu on päättynyt", { exact: true }).click();
    await expect(
      helper.getByRole("button", { name: "Avaa kilpailu" }),
    ).toBeVisible();
    // only the competition was shared, not its cup
    await helper.goto(`/cups/${cup_id}`);
    await expect(helper.getByText("Tätä cuppia ei ole jaettu")).toBeVisible();
    await helper.context().close();
  });

  await test.step("the weigher can't open it", async () => {
    await weigher.goto(`/c/${id}/weighing`);
    await expect(
      weigher.getByText("Vain järjestäjä voi avata kilpailun."),
    ).toBeVisible();
    await expect(
      weigher.getByRole("button", { name: "Avaa kilpailu" }),
    ).toHaveCount(0);
  });

  await test.step("the owner removes the weigher", async () => {
    await page.goto(`/cups/${cup_id}`);
    await page
      .getByRole("button", { name: `Poista käyttäjä ${users.weigher.name}` })
      .click();
    await page.locator(".fs-swal").getByRole("button").last().click();
    await expect(person(users.weigher)).toHaveCount(0);
    await weigher.reload();
    await expect(weigher.locator(".v-alert")).toBeVisible();
    await expect(weigher.getByLabel("Hae vene")).toHaveCount(0);
    await weigher.context().close();
  });
});
