import { describe, expect, it } from "vitest";
import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";
import { createI18n } from "vue-i18n";
import { createMemoryHistory, createRouter } from "vue-router";
import { createVuetify } from "vuetify";
import { COMPETITION_PAGES } from "@/utils/routes";
import TodayCard from "./TodayCard.vue";

async function links(status) {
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
  });
  app.use(router);
  app.use(createI18n({ legacy: false, locale: "fi", messages: { fi: {} } }));
  app.use(createVuetify({ ssr: true }));
  const html = await renderToString(app);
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
});
