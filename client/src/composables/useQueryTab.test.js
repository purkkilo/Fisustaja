import { afterEach, describe, expect, it } from "vitest";
import { createSSRApp, effectScope, nextTick, ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { useQueryTab } from "./useQueryTab";

let scope;
afterEach(() => scope.stop());

async function open(address, allowed = ref(["list", "fish", "stats"])) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/", component: {} }],
  });
  await router.push(address);
  const tab = ref("list");
  scope = effectScope();
  createSSRApp({})
    .use(router)
    .runWithContext(() =>
      scope.run(() => useQueryTab(tab, { allowed, fallback: "list" })),
    );
  const settle = async () => {
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve));
  };
  const select = async (value) => {
    tab.value = value;
    await settle();
    return router.currentRoute.value.fullPath;
  };
  return { tab, router, select, settle };
}

describe("useQueryTab", () => {
  it("writes the first change after a ?tab= link to the address", async () => {
    const { tab, select } = await open("/?tab=stats&x=1");
    expect(tab.value).toBe("stats");
    expect(await select("fish")).toBe("/?tab=fish&x=1");
    expect(await select("list")).toBe("/?x=1");
  });

  it("follows the address", async () => {
    const { tab, router, settle } = await open("/");
    await router.push("/?tab=fish");
    await settle();
    expect(tab.value).toBe("fish");
    await router.push("/");
    await settle();
    expect(tab.value).toBe("list");
  });

  it("opens a tab once its data is there", async () => {
    const allowed = ref(["list"]);
    const { tab, router, settle } = await open("/?tab=stats", allowed);
    expect(tab.value).toBe("list");
    allowed.value = ["list", "stats"];
    await settle();
    expect(tab.value).toBe("stats");
    expect(router.currentRoute.value.fullPath).toBe("/?tab=stats");
  });
});
