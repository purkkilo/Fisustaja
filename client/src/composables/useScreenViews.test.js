import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref } from "vue";
import { fakeStorage } from "@/utils/fakeStorage";
import { useScreenViews } from "./useScreenViews";

vi.mock("vue", async (actual) => ({
  ...(await actual()),
  onMounted: (run) => run(),
  onBeforeUnmount: () => {},
}));

const TURN = 12000;
const competition = ref(null);
let pages, paused, press, scope, screen;

const open = () => {
  scope = effectScope();
  return scope.run(() =>
    useScreenViews(competition, { pages: () => pages, paused: () => paused }),
  );
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("localStorage", fakeStorage());
  vi.stubGlobal("document", {
    addEventListener: (name, listener) => {
      press = (key) => listener({ key });
    },
  });
  competition.value = { isCupCompetition: false };
  [pages, paused] = [1, false];
  screen = open();
  screen.update({
    views: ["overview", "standings"],
    seconds: 15,
    cycle: true,
  });
});
afterEach(() => {
  scope.stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the big screen's views", () => {
  it("change when their time is up", () => {
    vi.advanceTimersByTime(TURN);
    expect(screen.view.value).toBe("overview");
    vi.advanceTimersByTime(TURN);
    expect(screen.view.value).toBe("standings");
  });

  it("show each page before the next view", () => {
    pages = 3;
    vi.advanceTimersByTime(2 * TURN);
    expect([screen.view.value, screen.page.value]).toEqual(["overview", 2]);
    vi.advanceTimersByTime(TURN);
    expect([screen.view.value, screen.page.value]).toEqual(["standings", 0]);
  });

  it("stay when they aren't cycled, and only the pages turn", () => {
    screen.update({ cycle: false });
    pages = 2;
    vi.advanceTimersByTime(4 * TURN);
    expect([screen.view.value, screen.page.value]).toEqual(["overview", 0]);
  });

  it("change with the arrow keys, but not in the settings", () => {
    press("ArrowRight");
    expect(screen.view.value).toBe("standings");
    paused = true;
    press("ArrowLeft");
    expect(screen.view.value).toBe("standings");
    paused = false;
    press("ArrowLeft");
    expect(screen.view.value).toBe("overview");
  });

  it("leave the screen when taken out of the settings", async () => {
    screen.update({ views: ["standings"] });
    await nextTick();
    expect(screen.view.value).toBe("standings");
  });

  it("are remembered in this browser", () => {
    scope.stop();
    screen = open();
    expect(screen.settings.value).toMatchObject({
      views: ["overview", "standings"],
      seconds: 15,
    });
  });
});
