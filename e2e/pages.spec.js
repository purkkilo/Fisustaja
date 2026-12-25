// Every page in both themes: nothing is blocked by the security headers
// (server/utils/securityHeaders.js) and axe finds no accessibility faults.
// Also the parts that have to work with the keyboard alone.
const { test, expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");
const { fillFirst } = require("./cursor");
const { users, login } = require("./users");

test.describe.configure({ mode: "parallel" });

const RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** A cup, a competition in it and weighed boats, straight through the API. */
async function addCompetition(request, name) {
  const post = async (url, item) => {
    const res = await request.post(url, { data: [item] });
    expect(res.status(), await res.text()).toBe(201);
    return (await res.json()).data._id;
  };
  const cup_id = await post("/api/cups", {
    name,
    year: "2026",
    isPublic: true,
    meaningful_competitions: -1,
  });
  const fish = (id, name, color) => ({
    id,
    name,
    color,
    multiplier: id + 1,
    minsize: "40",
    weights: 0,
  });
  const id = await post("/api/competitions", {
    name,
    locality: "Kuopio",
    start_date: new Date(Date.now() - 36e5).toISOString(),
    end_date: new Date(Date.now() + 36e5).toISOString(),
    start_time: "08:00",
    end_time: "16:00",
    isPublic: true,
    isTeamCompetition: false,
    isCupCompetition: true,
    cup_id,
    cup_points_multiplier: 1,
    cup_participation_points: 5,
    cup_placement_points: [{ placement: 1, points: 50 }],
    fishes: [
      fish(0, "Hauki", "#EF5350"),
      fish(1, "Kuha", "#66BB6A"),
      fish(2, "Ahven", "#42A5F5"),
    ],
  });
  for (const n of [1, 2, 3, 4]) {
    await post("/api/results", {
      competition_id: id,
      boat_number: n,
      captain_name: `Kippari ${n}`,
      temp_captain_name: n === 2 ? "Varakippari" : "-",
      locality: "Kuopio",
      starting_place: "-",
      team: "-",
      returned: n < 4,
      fishes: n < 4 ? [{ id: 0, weights: 1000 * n }] : [],
    });
  }
  return { id, cup_id };
}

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

async function expectAccessible(page, name) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(RULES)
    .analyze();
  const found = violations.flatMap(({ id, nodes }) =>
    nodes.map((node) => `${name}: ${id} ${node.target} ${node.html}`),
  );
  expect.soft(found).toEqual([]);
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
    await login(page, users.admin);
    const { id, cup_id } = await addCompetition(
      context.request,
      isDark ? "Tumma kisa" : "Vaalea kisa",
    );
    const urls = [
      "/dashboard",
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
  await expect(page.getByRole("link", { name })).toBeVisible();
  await expect(page.getByText("0 / 0", { exact: true })).toBeVisible();
  await expectAccessible(page, "a cup with a test");

  await page.goto("/dashboard");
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
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(
      page.getByRole("dialog", { name: "Change password" }),
    ).toBeVisible();
    await fillFirst(page.getByLabel("Current password"), "x");
    await expectAccessible(page, "password form");
  });
  expect(errors).toEqual([]);
});
