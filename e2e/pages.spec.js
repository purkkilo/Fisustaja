// Every page in both themes: nothing is blocked by the security headers
// (server/utils/securityHeaders.js) and axe finds no accessibility faults.
// Also the parts that have to work with the keyboard alone.
const { test, expect } = require("@playwright/test");
const { fillFirst } = require("./cursor");
const { addCompetition, expectAccessible } = require("./helpers");
const { users, login } = require("./users");

test.describe.configure({ mode: "parallel" });

/** Collects what the browser blocks and the errors of the pages. */
function watchErrors(context) {
  const errors = [];
  context.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text())) {
      errors.push(message.text());
    }
  });
  context.on("weberror", (error) => errors.push(String(error.error())));
  return errors;
}

for (const isDark of [false, true]) {
  test(`the pages are accessible, ${isDark ? "dark" : "light"}`, async ({
    browser,
    baseURL,
  }) => {
    test.slow();
    const preferences = JSON.stringify({ lang: "fi", isDark });
    const context = await browser.newContext({
      reducedMotion: "reduce",
      storageState: {
        cookies: [],
        origins: [
          {
            origin: baseURL,
            localStorage: [{ name: "preferences", value: preferences }],
          },
        ],
      },
    });
    const errors = watchErrors(context);
    const page = await context.newPage();

    const check = async (page, url) => {
      await page.goto(url);
      await expect(page.locator("h1").first()).toBeVisible();
      // the live pages keep a connection open: never quite idle
      await page
        .waitForLoadState("networkidle", { timeout: 1500 })
        .catch(() => {});
      await expect(page.locator(".fs-skel:visible")).toHaveCount(0);
      await expectAccessible(page, url);
    };

    await check(page, "/");
    await check(page, "/login");
    await check(page, "/privacy");
    await login(page, users.admin);
    const { id, cup_id } = await addCompetition(
      context.request,
      isDark ? "Tumma kisa" : "Vaalea kisa",
    );
    const urls = [
      "/dashboard",
      "/profile",
      "/admin",
      "/register",
      "/register-comp",
      `/cups/${cup_id}`,
      `/cups/${cup_id}?tab=points`,
      `/cups/${cup_id}?tab=stats`,
      ...["overview", "signing", "weighing", "results", "settings"].map(
        (step) => `/c/${id}/${step}`,
      ),
      "/public-results",
      `/public-results/${id}`,
      `/public-cups/${cup_id}`,
      `/public-cups/${cup_id}?tab=competitions`,
      "/public-names?name=Kippari",
      "/public-records",
      "/public-records?tab=fishes",
      "/public-records?tab=catches",
      "/public-records?tab=people",
      "/public-records?tab=competitions",
      `/screen/${id}`,
    ];
    // three tabs at a time
    await Promise.all(
      [1, 2, 3].map(async () => {
        const tab = await context.newPage();
        while (urls.length) await check(tab, urls.shift());
      }),
    );
    expect(errors).toEqual([]);
    await context.close();
  });
}

test("a cup leads to its competitions and back", async ({ page, context }) => {
  await login(page, users.admin);
  const name = "Cupin kisa";
  const { id, cup_id } = await addCompetition(context.request, name);
  await page.goto(`/public-cups/${cup_id}`);
  await page.getByRole("button", { name: "Kilpailut" }).click();
  await page
    .getByRole("table")
    .getByRole("link", { name, exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(`/public-results/${id}`));
  await page.getByRole("main").getByRole("link", { name, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/public-cups/${cup_id}`));
  await expect(
    page.getByRole("table").getByRole("link", { name, exact: true }),
  ).toBeVisible();
});

test("the public list has every competition by year", async ({
  page,
  context,
}) => {
  await login(page, users.admin);
  const name = "Listakisa";
  const { id } = await addCompetition(context.request, name);
  const finish = (final) =>
    context.request.put(`/api/competitions/${id}/finish`, { data: { final } });
  await finish(true);
  // the same competition two years earlier
  const old = await addCompetition(context.request, "Vanha kisa");
  const start = new Date();
  start.setFullYear(start.getFullYear() - 2);
  const res = await context.request.put(`/api/competitions/${old.id}/update`, {
    data: { $set: { start_date: start, end_date: start } },
  });
  expect(res.ok(), await res.text()).toBe(true);

  await page.goto("/public-results");
  const row = page.getByRole("row", { name });
  await expect(row.getByRole("link", { name: "Kippari 3" })).toBeVisible();
  // the second link with the name is the cup's
  await expect(
    row.getByRole("link", { name, exact: true }).nth(1),
  ).toHaveAttribute("href", /^\/public-cups\//);
  await expect(page.getByRole("row", { name: "Vanha kisa" })).toHaveCount(0);

  await page.getByRole("combobox", { name: "Vuosi" }).press("Enter");
  const year = String(start.getFullYear());
  await page.getByRole("option", { name: year }).click();
  await expect(page).toHaveURL(new RegExp(`year=${year}`));
  await expect(row).toHaveCount(0);

  // a competition leads back to its own year
  // (the second one is its cup)
  await page
    .getByRole("link", { name: "Vanha kisa", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(new RegExp(`/public-results/${old.id}`));
  await page.getByRole("link", { name: "Kaikki julkiset kilpailut" }).click();
  await expect(page).toHaveURL(new RegExp(`year=${year}`));
  await expect(page.getByRole("row", { name: "Vanha kisa" })).toBeVisible();
});

test("the public search finds a competition by its locality", async ({
  page,
  context,
}) => {
  await login(page, users.owner);
  const { id } = await addCompetition(context.request, "Hakukisa");
  await page.goto("/public-results");
  const search = page.getByRole("combobox", {
    name: "Hae nimellä, paikkakunnalla tai päivällä",
  });
  await search.fill("kuopio hakukisa");
  const found = page.getByRole("option");
  await expect(found).toHaveCount(1);
  await expect(found).toContainText("Kuopio");
  await expectAccessible(page, "the open search");
  await search.fill("kuopio 1999");
  await expect(page.getByText("Haulla ei löytynyt kilpailuja.")).toBeVisible();
  await search.fill("hakukisa");
  await expect(found).toHaveCount(1);
  await found.click();
  await expect(page).toHaveURL(new RegExp(`/public-results/${id}`));
});

test("a test competition stays out of the public pages and the cup", async ({
  page,
  context,
}) => {
  await login(page, users.admin);
  const name = "Kokeilukisa";
  const { id, cup_id } = await addCompetition(context.request, name);
  await page.goto(`/c/${id}/settings`);
  await page.getByRole("button", { name: "Muokkaa" }).click();
  await page.getByLabel("Testikilpailu").click();
  await page.getByRole("button", { name: "Tallenna" }).click();
  await expect(page.locator(".fs-comp-header__status--test")).toBeVisible();
  await expectAccessible(page, "a test's settings");

  // it can't be published
  await page.locator(".publish-menu__btn").click();
  const isPublic = page.getByLabel("Tulokset ovat julkisia");
  await expect(isPublic).toBeDisabled();
  await expect(isPublic).not.toBeChecked();
  const visible = async (path) =>
    (await context.request.get(`${path}isPublic=true`)).ok();
  expect(await visible(`/api/competitions?_id=${id}&`)).toBe(false);

  await page.goto(`/cups/${cup_id}`);
  await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
  await expect(page.getByText("0 / 0", { exact: true })).toBeVisible();
  await expectAccessible(page, "a cup with a test");

  await page.goto("/dashboard");
  // the other tests' competitions may fill the first page
  await page.getByRole("textbox", { name: "Hae kilpailuja" }).fill(name);
  await expect(
    page.getByRole("row", { name }).getByText("Testi", { exact: true }),
  ).toBeVisible();
  await expectAccessible(page, "a dashboard with a test");
});

test("a finished competition is locked until it is opened", async ({
  page,
  context,
}) => {
  await login(page, users.admin);
  const { id } = await addCompetition(context.request, "Lukittu kisa");
  const bar = page.getByText("Kilpailu on päättynyt ja lukittu");
  const answer = (name) =>
    page.locator(".fs-swal").getByRole("button", { name }).click();
  const weights = page.getByLabel("Hauki: paino grammoina");
  const openBoat = async (n) => {
    await page.getByLabel("Hae vene").fill(String(n));
    await page.getByLabel("Hae vene").press("Enter");
  };

  await test.step("finishing asks about a boat that isn't weighed", async () => {
    await page.goto(`/c/${id}/weighing`);
    const menu = page.locator(".publish-menu__btn");
    const finished = page.getByLabel("Kilpailu on päättynyt", { exact: true });
    await menu.click();
    await finished.click();
    await expect(page.getByText("1 vene on vielä punnitsematta")).toBeVisible();
    await answer("Peruuta");
    // answering closes the menu
    await expect(finished).toBeHidden();
    await expect(bar).toBeHidden();
    await menu.click();
    await expect(finished).not.toBeChecked();
    await finished.click();
    await answer("Päätä kilpailu");
    await expect(bar).toBeVisible();
  });

  await test.step("the pages can only be looked at", async () => {
    await page.reload();
    await openBoat(1);
    await expect(weights).toHaveValue("1000");
    await expect(weights).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Tallenna ja seuraava" }),
    ).toBeHidden();
    await expectAccessible(page, "locked weighing");
    await page.goto(`/c/${id}/signing`);
    await expect(bar).toBeVisible();
    await expect(page.getByText("Kippari 1")).toBeVisible();
    await expect(page.locator("#signee-form")).toBeHidden();
    await expectAccessible(page, "locked signing");
    await page.goto(`/c/${id}/settings`);
    for (const name of ["Muokkaa tietoja", "Poista kilpailu"]) {
      await expect(page.getByRole("button", { name })).toBeDisabled();
    }
    await expectAccessible(page, "locked settings");
  });

  await test.step("a weighing that was late waits for the opening", async () => {
    await page.getByRole("button", { name: "Avaa kilpailu" }).click();
    await answer("Avaa kilpailu");
    await expect(bar).toBeHidden();
    await page.goto(`/c/${id}/weighing`);
    await openBoat(4);
    await context.setOffline(true);
    await weights.fill("4000");
    await page.getByRole("button", { name: "Tallenna ja seuraava" }).click();
    await expect(page.getByText("1 punnitus odottaa")).toBeVisible();
    // finished on another laptop meanwhile (these requests aren't offline)
    const finish = (final) =>
      context.request.put(`/api/competitions/${id}/finish`, {
        data: { final },
      });
    expect((await finish(true)).ok()).toBe(true);
    await context.setOffline(false);
    const late = page.getByText("1 punnitus ehti perille vasta");
    await expect(late).toBeVisible();
    await expect(bar).toBeVisible();
    await expectAccessible(page, "a late weighing");
    // opened on the other laptop
    expect((await finish(false)).ok()).toBe(true);
    await expect(late).toBeHidden();
    await expect(bar).toBeHidden();
    await expect(page.getByText("Punnitut (4)")).toBeVisible();
  });
});

test("a page asks the server for each thing once", async ({
  page,
  context,
  browser,
}) => {
  await login(page, users.admin);
  const { id } = await addCompetition(context.request, "Kerralla");
  /** What the page asks for when it opens, by the part of the API. */
  const callsOf = async (tab, path, ready) => {
    // what the page before it was still loading doesn't count
    await tab.goto("about:blank");
    const calls = [];
    const note = (request) => {
      const { pathname } = new URL(request.url());
      if (!pathname.startsWith("/api/")) return;
      calls.push(pathname.split("/").filter(Boolean).at(-1));
    };
    tab.on("request", note);
    await tab.goto(path);
    await expect(tab.getByText(ready).first()).toBeVisible();
    // the live connection is up, and nothing more comes
    await tab.waitForTimeout(1500);
    tab.off("request", note);
    return calls.sort().join(" ");
  };
  const base = "competitions events fishes me results";
  expect(await callsOf(page, `/c/${id}/weighing`, "Kippari 4")).toBe(base);
  expect(await callsOf(page, `/screen/${id}`, "Kippari 3")).toBe(base);
  expect(await callsOf(page, `/c/${id}/signing`, "Kippari 4")).toBe(
    "competitions cups events me results",
  );
  expect(await callsOf(page, `/c/${id}/results`, "Kippari 3")).toBe(
    "competitions fishes me results",
  );

  // a visitor: no login check, and a link opens without the list
  const visitor = await (await browser.newContext()).newPage();
  const shared = `/public-results/${id}`;
  expect(await callsOf(visitor, shared, "Kippari 3")).toBe(
    "competitions fishes results",
  );
  expect(await callsOf(visitor, "/public-results", "Kerralla")).toBe(
    "competitions",
  );
  const missing = `/public-results/${"0".repeat(24)}`;
  expect(await callsOf(visitor, missing, "Kilpailua ei löytynyt")).toBe(
    "competitions",
  );
  await visitor.context().close();
});

test("the app works with the keyboard", async ({ page, context }) => {
  const errors = watchErrors(context);
  await login(page, users.admin);
  const { id } = await addCompetition(context.request, "Näppäinkisa");
  const main = page.getByRole("main");

  await test.step("skip to the content, open a page", async () => {
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Siirry sisältöön" });
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(main).toBeFocused();
    await page.getByRole("link", { name: "Julkiset cupit" }).press("Enter");
    await page.waitForURL("**/public-cups");
    await expect(main).toBeFocused();
  });

  await test.step("change the order of the species", async () => {
    await page.goto(`/c/${id}/settings`);
    await page.getByRole("button", { name: "Muokkaa tietoja" }).press("Enter");
    const names = page.locator(".specs__list").getByLabel("Nimi");
    const order = () => names.evaluateAll((all) => all.map((el) => el.value));
    const down = page.getByRole("button", { name: "Siirrä alemmas: Hauki" });
    await down.press("Enter");
    expect(await order()).toEqual(["Kuha", "Hauki", "Ahven"]);
    await expect(down).toBeFocused();
    await page.keyboard.press("Enter");
    expect(await order()).toEqual(["Kuha", "Ahven", "Hauki"]);
    // no further down: the cursor goes to the other arrow
    await expect(
      page.getByRole("button", { name: "Siirrä ylemmäs: Hauki" }),
    ).toBeFocused();
    await expectAccessible(page, "settings form");
    await page.getByRole("button", { name: "Tallenna" }).press("Enter");
    await expect(names).toHaveCount(0); // saved
    await page.reload();
    await page.getByRole("button", { name: "Muokkaa tietoja" }).press("Enter");
    await expect(names.first()).toHaveValue("Kuha");
    expect(await order()).toEqual(["Kuha", "Ahven", "Hauki"]);
  });

  await test.step("the language is told to the browser", async () => {
    await expect(page.locator("html")).toHaveAttribute("lang", "fi");
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Vaihda kieli" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  await test.step("the profile has the language, theme and password", async () => {
    await page.getByRole("link", { name: /Profile$/ }).press("Enter");
    const choice = (name) => page.getByRole("button", { name, exact: true });
    await expect(choice("English")).toHaveAttribute("aria-pressed", "true");
    await choice("Dark").press("Enter");
    await choice("Suomi").press("Enter");
    await expect(page.locator("html")).toHaveAttribute("lang", "fi");
    // remembered
    await page.reload();
    await expect(choice("Tumma")).toHaveAttribute("aria-pressed", "true");
    await choice("Vaalea").press("Enter");
    await choice("English").press("Enter");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(
      page.getByRole("dialog", { name: "Change password" }),
    ).toBeVisible();
    await fillFirst(page.getByLabel("Current password"), "x");
    await expectAccessible(page, "password form");
  });
  expect(errors).toEqual([]);
});

test("finished results come from a file to the results and records", async ({
  page,
  context,
}) => {
  await login(page, users.admin);
  const { id } = await addCompetition(context.request, "Tuontikisa");
  await page.goto(`/c/${id}/signing`);
  await page.getByRole("button", { name: "Tuo CSV" }).click();
  const dialog = page.getByRole("dialog");
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Lataa täytettävä pohja" }).click();
  expect((await download).suggestedFilename()).toBe("Tuontikisa-Tulokset.csv");

  const file = [
    "Sija;Nro;Kapteeni;Seura;Hauki;Kuha (kg);Suurin kuha",
    "1;11;Tuotu Voittaja;Lahti;9 000;99,5;98700",
    "2;4;;;2500;;", // has signed in, not weighed
    "3;12;Tuotu Tyhjä;Lahti;;;",
    "4;1;Kippari 1;Kuopio;900;;", // weighed
    "5;13;Tuotu Virhe;Lahti;1.2;;",
  ].join("\r\n");
  await dialog.locator("input[type=file]").setInputFiles({
    name: "tulokset.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(file),
  });
  const row = (name) => dialog.getByRole("row", { name });
  await expect(row("Tuotu Voittaja")).toContainText("Kuha 99");
  await expect(row("Kippari 4")).toContainText("Painot lisätään");
  await expect(row("Tuotu Tyhjä")).toContainText("Ei saalista");
  await expect(row("Kippari 1")).toContainText("Numero varattu");
  await expect(row("Tuotu Virhe")).toContainText("”1.2” ei ole paino");
  await expect(dialog).toContainText("eikä niitä tuoda: Sija.");
  await expectAccessible(page, "the import");
  await dialog.getByRole("button", { name: "Tuo 3 venettä" }).click();
  await expect(page.getByText("3 venettä tuotu, 3 punnittu.")).toBeVisible();

  await page.goto(`/c/${id}/results`);
  // 9000 x 1 + 99500 x 2
  await expect(page.getByRole("row", { name: "Tuotu Voittaja" })).toContainText(
    /208\s000/,
  );
  await context.request.put(`/api/competitions/${id}/finish`, {
    data: { final: true },
  });
  await page.goto("/public-records");
  await page.getByRole("button", { name: "Suurimmat kalat" }).click();
  await expect(page).toHaveURL(/tab=fishes/);
  await expect(page.getByText(/98\s700 g/)).toBeVisible();
  await expectAccessible(page, "the biggest fishes");
  await page.getByRole("button", { name: "Suurimmat saaliit" }).click();
  // all its fishes together
  await expect(page.getByText(/^108\s500 g$/)).toBeVisible();
  await expectAccessible(page, "the biggest catches");
  await page.getByRole("button", { name: "Eniten voittoja" }).click();
  await expectAccessible(page, "the most wins");
  await page.getByRole("button", { name: "Kilpailut", exact: true }).click();
  await expect(
    page
      .getByRole("region", { name: "Tasaisimmat voitot" })
      .getByRole("listitem")
      .filter({ hasText: "Tuontikisa" }),
  ).toContainText("Tuotu Voittaja");
  await expectAccessible(page, "the closest and biggest competitions");

  // the charts need a second year: three boats with 1, 2 and 3 kg
  const daysAgo = 400;
  const older = await addCompetition(context.request, "Vanhempi kisa", {
    startsIn: -24 * daysAgo,
    boats: 3,
  });
  await context.request.put(`/api/competitions/${older.id}/finish`, {
    data: { final: true },
  });
  await page.reload();
  const year = new Date(Date.now() - daysAgo * 864e5).getFullYear();
  await expect(
    page.getByRole("img", { name: /Veneitä kilpailua kohti/ }),
  ).toHaveAccessibleName(new RegExp(`${year}: 3 venettä`));
  await expect(
    page.getByRole("img", { name: /Saalis venettä kohti/ }),
  ).toHaveAccessibleName(new RegExp(`${year}: 2 kg`));
  await expectAccessible(page, "the charts of the years");
  await page.getByRole("button", { name: "Eniten voittoja" }).click();
  // the name leads to its results
  await page.getByRole("link", { name: "Tuotu Voittaja" }).click();
  await expect(page).toHaveURL(/public-names\?name=Tuotu/);
});

test("a shared link tells about the competition", async ({ page, context }) => {
  await login(page, users.admin);
  const { id, cup_id } = await addCompetition(context.request, "Jakokisa");
  await context.request.put(`/api/competitions/${id}/finish`, {
    data: { final: true },
  });
  const described = async (path) =>
    (await (await context.request.get(path)).text()).match(
      /property="og:description" content="([^"]*)"/,
    )?.[1];
  expect(await described(`/public-results/${id}`)).toMatch(
    /^Voittaja: Kippari 3 · .* · Kuopio · 4 venettä$/,
  );
  expect(await described(`/public-cups/${cup_id}`)).toContain("Kippari 3");
});

test("the source of the results is on the public pages", async ({
  page,
  context,
}) => {
  await login(page, users.admin);
  const { id, cup_id } = await addCompetition(context.request, "Lähdekisa");
  const panel = page.locator("section", {
    has: page.getByRole("heading", { name: "Lähde" }),
  });
  const save = panel.getByRole("button", { name: "Tallenna lähde" });
  const link = panel.getByLabel("Linkki lähteeseen");

  // also when the competition is locked
  await context.request.put(`/api/competitions/${id}/finish`, {
    data: { final: true },
  });
  await page.goto(`/c/${id}/settings`);
  await expect(save).toBeDisabled();
  await link.fill("tulokset.pdf");
  await save.click();
  await expect(panel.getByText("Anna koko osoite")).toBeVisible();
  await expectAccessible(page, "a bad link");
  await link.fill("https://www.example.com/tulokset.pdf");
  await panel.getByLabel("Huomautus").fill("Vain saalista saaneet veneet.");
  await save.click();
  await expect(page.getByText("Tiedot päivitetty")).toBeVisible();
  await expect(save).toBeDisabled();

  await page.goto(`/cups/${cup_id}`);
  await link.fill("https://www.example.com/cup.png");
  await save.click();
  await expect(save).toBeDisabled();

  await page.goto(`/public-results/${id}`);
  const source = page.getByRole("link", { name: "example.com (PDF)" });
  await expect(source).toHaveAttribute(
    "href",
    "https://www.example.com/tulokset.pdf",
  );
  await expect(page.getByText("Vain saalista saaneet veneet.")).toBeVisible();
  await expectAccessible(page, "results with a source");
  await page.goto(`/public-cups/${cup_id}`);
  await expect(
    page.getByRole("link", { name: "example.com (kuva)" }),
  ).toBeVisible();
  await expectAccessible(page, "a cup with a source");
});
