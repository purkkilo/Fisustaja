// A whole race day by clicking through the app: a new cup and competition,
// signing and weighing (also without a connection), results and publishing.
const { test, expect } = require("@playwright/test");
const { fillFirst } = require("./cursor");
const { users, login } = require("./users");

const COMPETITION = "Testikilpailu";
const CUP = "Testicup";
const boats = [
  { number: 1, captain: "Matti Virtanen" },
  { number: 2, captain: "Päivi Korhonen" },
  { number: 3, captain: "Jukka Nieminen" },
  { number: 4, captain: "Tuula Savolainen" },
];
// Hauki × 1, Kuha × 2
const standings = [
  { captain: "Päivi Korhonen", points: "6 000" },
  { captain: "Jukka Nieminen", points: "5 500" },
  { captain: "Matti Virtanen", points: "5 000" },
  { captain: "Tuula Savolainen", points: "0" },
];

/** Table rows in the order of the results; spaces may be non-breaking. */
async function expectStandings(page) {
  const rows = page.locator(".v-data-table").first().locator("tbody tr");
  for (const [i, { captain, points }] of standings.entries()) {
    await expect(rows.nth(i)).toContainText(captain);
    await expect(rows.nth(i)).toContainText(
      new RegExp(points.replace(" ", "\\s")),
    );
  }
}

async function createCompetition(page) {
  await page.goto("/register-comp");
  await fillFirst(page.getByLabel("Kilpailun Nimi"), COMPETITION);
  await page.getByLabel("Paikkakunta").fill("Kuopio");
  await page.getByLabel("Aloitusaika").fill("08:00");
  await page.getByLabel("Loppumisaika").fill("16:00");
  await page.getByLabel("Onko kilpailu osa jotain cuppia?").check();
  await page.getByRole("button", { name: "Uusi cup" }).click();
  const dialog = page.getByRole("dialog");
  await fillFirst(dialog.getByLabel("Cup Nimi"), CUP);
  await dialog.getByRole("button", { name: "Luo cup" }).click();
  await expect(dialog).toBeHidden();
  await page.getByLabel("Osallistumispisteet", { exact: true }).fill("5");
  await page.getByRole("button", { name: "Jatka" }).click();

  const species = page.getByRole("combobox", { name: /^Valitse kalalaji/ });
  for (const fish of ["Hauki", "Kuha", "Särki"]) {
    await species.fill(fish);
    await species.press("Enter");
  }
  // a wrong one goes away with the keyboard too
  const remove = page.getByRole("button", { name: "Poista: Särki" });
  await species.press("Escape");
  await species.press("Shift+Tab");
  await expect(remove).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(remove).toHaveCount(0);
  await expect(species).toBeFocused();
  await page.getByRole("button", { name: "Jatka" }).click();

  await page.getByLabel("Kuha: Pistekerroin", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Jatka" }).click();
  await page.getByRole("button", { name: "Luo kilpailu" }).click();
  await page.waitForURL(/\/c\/\w{24}\//);
  return page.url().match(/\/c\/(\w{24})/)[1];
}

async function signBoats(page, id) {
  const captainField = page.getByLabel("Kapteeni", { exact: true });
  const waiting = page.getByText("Ei yhteyttä: 2 ilmoittautumista odottaa");
  await page.goto(`/c/${id}/signing`);
  for (const { number, captain } of boats) {
    // the last two without a connection
    if (number === 3) await page.context().setOffline(true);
    await expect(page.locator("#boat-number")).toHaveValue(String(number));
    await captainField.fill(captain);
    await page.getByLabel("Seura/Paikkakunta").fill("Kuopio");
    await page.getByRole("button", { name: "Tallenna vene" }).click();
    await expect(page.locator(".boat-form__recent")).toContainText(captain);
  }
  await expect(waiting).toBeVisible();
  await page.context().setOffline(false);
  await expect(waiting).toBeHidden();

  // what is typed is there after a reload, and so are the boats
  await captainField.fill("Kesken Jäänyt");
  page.once("dialog", (dialog) => dialog.accept());
  await page.reload();
  await expect(captainField).toHaveValue("Kesken Jäänyt");
  await expect(page.locator(".signed__count")).toHaveText("4");

  // a number is used only once
  await page.locator("#boat-number").fill("1");
  await expect(
    page.getByText("Numero 1 on jo käytössä: Matti Virtanen"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Pyyhi kentät" }).click();
}

async function weigh(page, number, weights) {
  await page.getByLabel("Hae vene").fill(String(number));
  await page.getByLabel("Hae vene").press("Enter");
  await expect(page.locator(".boat__tile")).toHaveText(String(number));
  for (const [fish, grams] of Object.entries(weights)) {
    await page.getByLabel(`${fish}: paino grammoina`).fill(String(grams));
  }
}

test("a race day from a new competition to public results", async ({
  page,
  context,
  browser,
}) => {
  await login(page, users.organizer);
  const id = await test.step("create a cup and a competition", () =>
    createCompetition(page));
  await test.step("sign the boats", () => signBoats(page, id));

  const save = page.getByRole("button", { name: "Tallenna ja seuraava" });
  await test.step("weigh the boats", async () => {
    await page.goto(`/c/${id}/weighing`);
    await weigh(page, 1, { Hauki: 5000 });
    await save.click();
    await expect(page.getByText("Vene 1 punnittu.")).toBeVisible();

    await weigh(page, 2, { Kuha: 3000 });
    await save.click();
    await expect(page.getByText("Vene 2 punnittu.")).toBeVisible();
  });

  await test.step("weigh one without a connection", async () => {
    const waiting = page.getByText("Ei yhteyttä: 1 punnitus odottaa");
    await context.setOffline(true);
    await weigh(page, 3, { Hauki: 5500 });
    await save.click();
    await expect(waiting).toBeVisible();
    await context.setOffline(false);
    await expect(waiting).toBeHidden();
  });

  await test.step("the last boat has no catch", async () => {
    await weigh(page, 4, {});
    await page.getByRole("button", { name: "Palasi ilman saalista" }).click();
    await expect(page.getByText("Punnitut (4)")).toBeVisible();
  });

  await test.step("check the results and publish them", async () => {
    await page.goto(`/c/${id}/results`);
    await expectStandings(page);
    await page.getByRole("button", { name: "Ei julkinen" }).click();
    // the switches turn when the server has answered, not at once
    for (const name of ["Tulokset ovat julkisia", "Kilpailu on päättynyt"]) {
      await page.getByLabel(name).click();
      await expect(page.getByLabel(name)).toBeChecked();
    }
    await expect(page.locator(".publish-menu__btn")).toContainText("Julkinen");
    await expect(page.getByText("Päättynyt", { exact: true })).toBeVisible();
  });

  await test.step("the competition counts in the cup", async () => {
    await page.goto("/dashboard");
    await page.getByRole("link", { name: CUP }).first().click();
    await page.waitForURL(/\/cups\//);
    await page.goto(`${page.url()}?tab=points`);
    const rows = page.locator(".v-data-table tbody tr");
    await expect(rows).toHaveCount(boats.length);
    for (const [i, { captain }] of standings.entries()) {
      await expect(rows.nth(i)).toContainText(captain);
    }
  });

  await test.step("anyone sees the public results", async () => {
    const visitor = await browser.newContext();
    const phone = await visitor.newPage();
    await phone.goto(`/public-results/${id}`);
    await expect(
      phone.getByRole("heading", { name: COMPETITION }),
    ).toBeVisible();
    await expectStandings(phone);

    await phone.goto("/public-names?name=Korhonen");
    await expect(phone.getByText(COMPETITION).first()).toBeVisible();

    // the organizer's pages stay closed
    await phone.goto(`/c/${id}/weighing`);
    await phone.waitForURL("**/login?**");
    await visitor.close();
  });
});
