import { describe, expect, it } from "vitest";
import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";
import { createI18n } from "vue-i18n";
import fi from "@/locales/fi.json";
import PhoneLeaderboard from "./PhoneLeaderboard.vue";
import ResultsPodium from "./ResultsPodium.vue";

const row = (placement, total_points) => ({
  placement,
  total_points,
  boat_number: placement * 10 + total_points,
  captain_name: "Kippari",
  locality: "-",
});

async function render(component, rows) {
  const app = createSSRApp(component, { rows, view: "points" });
  app.use(createI18n({ legacy: false, locale: "fi", messages: { fi } }));
  const html = await renderToString(app);
  return {
    medals: [...html.matchAll(/place--(\w+)/g)].map(([, medal]) => medal),
    text: html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "),
  };
}

describe("leaderboards without a table header", () => {
  it("give gold, silver and bronze by placement, also when shared", async () => {
    const { medals } = await render(ResultsPodium, [
      row(1, 84),
      row(1, 83),
      row(3, 35),
    ]);
    expect(medals).toEqual(["gold", "gold", "bronze"]);
  });

  it("have no medal after the third or before weighing", async () => {
    const { medals } = await render(PhoneLeaderboard, [
      row(2, 42),
      row(4, 12),
      row(null, 0),
    ]);
    expect(medals).toEqual(["silver", "none"]);
  });

  it("show the unit after the points", async () => {
    expect((await render(ResultsPodium, [row(1, 84)])).text).toContain("84 p");
    expect((await render(PhoneLeaderboard, [row(1, 84)])).text).toContain(
      "84 p",
    );
  });
});
