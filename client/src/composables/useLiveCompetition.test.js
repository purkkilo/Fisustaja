import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref } from "vue";
import { useLiveCompetition } from "./useLiveCompetition";

const { events } = vi.hoisted(() => ({ events: {} }));
vi.mock("@/services/CompetitionService", () => ({
  default: { eventsUrl: (id) => `/${id}/events` },
}));
vi.mock("./useLiveEvents", async () => {
  const { ref: r } = await import("vue");
  return {
    useLiveEvents: (url, onVersion) => {
      let n = 0;
      // without a version: the next one
      const onChange = (version = `v${++n}`) => onVersion(version);
      Object.assign(events, { url, onChange });
      return { connected: r(true) };
    },
  };
});
vi.mock("./useLivePolling", () => ({
  useLivePolling: (tick) => (events.poll = tick),
}));

const settle = () => vi.advanceTimersByTimeAsync(1000);

describe("useLiveCompetition", () => {
  let scope, busy, refresh, competition;
  beforeEach(() => {
    vi.useFakeTimers();
    busy = ref(false);
    refresh = vi.fn(async () => {});
    competition = ref({ _id: "c1", live_version: "v0" });
    scope = effectScope();
    scope.run(() => useLiveCompetition(competition, refresh, busy));
  });
  afterEach(() => {
    scope.stop();
    vi.useRealTimers();
  });

  it("refreshes once for changes that come together", async () => {
    expect(events.url()).toBe("/c1/events");
    events.onChange();
    events.onChange();
    await settle();
    expect(refresh).toHaveBeenCalledTimes(1);
    events.onChange();
    await settle();
    expect(refresh).toHaveBeenCalledTimes(2);

    events.onChange();
    scope.stop(); // the page was left
    await settle();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("doesn't load what the page already has", async () => {
    events.onChange("v0"); // connected, and nothing has happened
    await settle();
    expect(refresh).not.toHaveBeenCalled();

    // the page's own load brought the change before it was asked for
    events.onChange("v7");
    competition.value = { _id: "c1", live_version: "v7" };
    await settle();
    expect(refresh).not.toHaveBeenCalled();

    events.onChange("v8");
    await settle();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("always loads when the version isn't known, or the copy is a kept one", async () => {
    events.poll();
    await settle();
    expect(refresh).toHaveBeenCalledTimes(1);
    events.onChange(null);
    await settle();
    expect(refresh).toHaveBeenCalledTimes(2);
    competition.value = { ...competition.value, kept_at: new Date() };
    events.onChange("v0");
    await settle();
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it("waits for a save, and misses no change made during it", async () => {
    busy.value = true;
    events.onChange();
    events.onChange();
    await settle();
    expect(refresh).not.toHaveBeenCalled();
    busy.value = false;
    await nextTick();
    await settle();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("loads again when a save made the loaded copy old", async () => {
    refresh.mockResolvedValueOnce(false);
    events.onChange();
    await settle();
    expect(refresh).toHaveBeenCalledTimes(2);

    // the save is still going on: only after it
    refresh.mockImplementationOnce(async () => {
      busy.value = true;
      return false;
    });
    events.onChange();
    await settle();
    expect(refresh).toHaveBeenCalledTimes(3);
    busy.value = false;
    await nextTick();
    await settle();
    expect(refresh).toHaveBeenCalledTimes(4);
  });
});
