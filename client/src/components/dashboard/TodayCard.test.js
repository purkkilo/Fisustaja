import { describe, expect, it } from "vitest";
import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";
import { createI18n } from "vue-i18n";
import { createMemoryHistory, createRouter } from "vue-router";
import { createVuetify } from "vuetify";
import { COMPETITION_PAGES } from "@/utils/routes";
import TodayCard from "./TodayCard.vue";

async function render(status, props = {}) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: { render: () => null } },
      {
        path: `/c/:id/:page(${COMPETITION_PAGES.join("|")})`,
        name: "competition",
        component: { render: () => null },
      },
      { path: "/:rest(.*)*", name: "404", component: { render: () => null } },
    ],
  });
  const app = createSSRApp(TodayCard, {
    competition: {
      _id: "abc",
      name: "Kisa",
      status,
      start_date: new Date(Date.now() - 3600000),
      end_date: new Date(Date.now() + 3600000),
    },
    signees: [{ returned: true }, { returned: false }],
    ...props,
  });
  app.use(router);
  app.use(createI18n({ legacy: false, locale: "fi", messages: { fi: {} } }));
  app.use(createVuetify({ ssr: true }));
  return { html: await renderToString(app), router };
}

async function links(status) {
  const { html, router } = await render(status);
  return [...html.matchAll(/href="([^"]+)"/g)].map(([, href]) => ({
    href,
    route: router.resolve(href).name,
  }));
}

describe("TodayCard", () => {
  it("links to pages that exist", async () => {
    const found = await links("weighing");
    expect(found.map((l) => l.href)).toEqual([
      "/c/abc/weighing",
      "/c/abc/results",
      "/c/abc/signing",
    ]);
    expect(found.every((l) => l.route === "competition")).toBe(true);
  });

  it("goes on to the results once every boat is weighed", async () => {
    const found = await links("all-in");
    expect(found.map((l) => l.href)).toEqual([
      "/c/abc/results",
      "/c/abc/signing",
    ]);
  });

  it("never says all boats are back before it knows the boats", async () => {
    const loading = await render("weighing", { signees: null, loading: true });
    expect(loading.html).toContain("fs-skel");
    expect(loading.html).not.toContain("dashboard.none-on-water");
    // the boats could not be loaded: no placeholder that never ends
    const failed = await render("weighing", { signees: null });
    expect(failed.html).not.toContain("fs-skel");
    expect(failed.html).not.toContain("dashboard.none-on-water");
    // everyone is back
    const done = await render("weighing", { signees: [{ returned: true }] });
    expect(done.html).toContain("dashboard.none-on-water");
  });
});
