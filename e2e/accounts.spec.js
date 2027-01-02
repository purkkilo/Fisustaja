// Accounts: an admin adds a user, the user changes the password, the admin
// gives a new one and removes the user.
const { test, expect } = require("@playwright/test");
const { fillFirst } = require("./cursor");
const { expectAccessible } = require("./helpers");
const { users, login } = require("./users");

test("an account from adding it to removing it", async ({ page, browser }) => {
  const user = { name: "kalle", password: "first-password" };
  await login(page, users.admin);

  await test.step("the admin adds a user", async () => {
    await page.goto("/register");
    await fillFirst(page.getByLabel("Käyttäjänimi"), user.name);
    await page.getByLabel("Sähköposti").fill("kalle@example.com");
    await page.getByLabel("Salasana", { exact: true }).fill("short");
    await page.getByLabel("Salasana Varmistus").fill("short");
    const add = page.getByRole("button", { name: "Rekisteröidy" });
    await add.click();
    await expect(page.getByText("vähintään 8 merkkiä")).toBeVisible();
    await page.getByLabel("Salasana", { exact: true }).fill(user.password);
    await page.getByLabel("Salasana Varmistus").fill(user.password);
    await page.getByLabel("Käyttäjänimi").fill(users.organizer.name);
    await add.click();
    await expect(page.getByText("Käyttäjänimi on jo varattu!")).toBeVisible();
    await page.getByLabel("Käyttäjänimi").fill(user.name);
    await add.click();
    await page.waitForURL("**/admin");
  });

  const theirs = await browser.newContext();
  const userPage = await theirs.newPage();
  await login(userPage, user);

  await test.step("the user changes the password", async () => {
    await userPage.getByRole("link", { name: "kalle Käyttäjä" }).click();
    await expect(
      userPage.getByRole("heading", { name: "kalle", level: 1 }),
    ).toBeVisible();
    await expect(
      userPage.getByText("Käyttäjä · kalle@example.com"),
    ).toBeVisible();
    await userPage.getByRole("button", { name: "Vaihda salasana" }).click();
    const dialog = userPage.getByRole("dialog");
    const change = dialog.getByRole("button", { name: "Vaihda salasana" });
    await fillFirst(dialog.getByLabel("Nykyinen salasana"), "wrong-password");
    await dialog
      .getByLabel("Uusi salasana", { exact: true })
      .fill("second-password");
    await dialog.getByLabel("Uusi salasana uudelleen").fill("second-password");
    await change.click();
    await expect(
      dialog.getByText("Nykyinen salasana on väärin!"),
    ).toBeVisible();
    await dialog.getByLabel("Nykyinen salasana").fill(user.password);
    await change.click();
    await expect(userPage.getByText("Salasana vaihdettu")).toBeVisible();
    // still logged in here
    await userPage.reload();
    await expect(userPage).toHaveURL(/profile/);
  });

  await test.step("the user changes the email and back", async () => {
    const open = userPage.getByRole("button", { name: "Vaihda sähköposti" });
    const dialog = userPage.getByRole("dialog");
    const change = dialog.getByRole("button", { name: "Vaihda sähköposti" });
    await open.click();
    await fillFirst(
      dialog.getByLabel("Uusi sähköposti"),
      `${users.admin.name}@example.com`,
    );
    await dialog.getByLabel("Salasana").fill("second-password");
    await change.click();
    await expect(dialog.getByText("Sähköposti on jo käytössä!")).toBeVisible();
    await expectAccessible(userPage, "email form");
    await dialog.getByLabel("Uusi sähköposti").fill("uusi@example.com");
    await change.click();
    await expect(userPage.getByText("Sähköposti vaihdettu")).toBeVisible();
    await userPage.reload();
    await expect(userPage.getByText("uusi@example.com")).toHaveCount(2);
    await open.click();
    await fillFirst(dialog.getByLabel("Uusi sähköposti"), "kalle@example.com");
    await dialog.getByLabel("Salasana").fill("second-password");
    await change.click();
    await expect(userPage.getByText("kalle@example.com")).toHaveCount(2);
  });

  const openMenu = async () => {
    await page.reload();
    await page.getByRole("button", { name: "kalle@example.com" }).click();
  };

  await test.step("the admin gives a new password", async () => {
    await openMenu();
    await page
      .getByRole("button", { name: "Uusi salasana", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await fillFirst(
      dialog.getByLabel("Uusi salasana", { exact: true }),
      "third-password",
    );
    await dialog.getByRole("button", { name: "Vaihda salasana" }).click();
    await expect(
      page.getByText("Käyttäjän kalle salasana vaihdettu"),
    ).toBeVisible();

    await userPage.reload();
    await userPage.waitForURL("**/login?**");
    await login(userPage, { ...user, password: "third-password" });
  });

  await test.step("the user logs out on the profile page", async () => {
    await userPage.goto("/profile");
    await userPage
      .getByRole("main")
      .getByRole("button", { name: "Kirjaudu ulos" })
      .click();
    await expect(
      userPage.getByRole("banner").getByRole("link", { name: "Kirjaudu" }),
    ).toBeVisible();
    await userPage.goto("/profile");
    await userPage.waitForURL("**/login?**");
    await login(userPage, { ...user, password: "third-password" });
  });

  await test.step("the admin removes the user", async () => {
    await openMenu();
    await page.getByRole("button", { name: "Poista", exact: true }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Poista" })
      .click();
    await expect(page.getByText("kalle poistettu.")).toBeVisible();
    await expect(page.getByText("kalle@example.com")).toBeHidden();

    await userPage.reload();
    await userPage.waitForURL("**/login?**");
  });
  await theirs.close();
});
