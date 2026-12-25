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
    useLiveEvents: (url, onChange) => {
      Object.assign(events, { url, onChange });
      return { connected: r(true) };
    },
  };
});
vi.mock("./useLivePolling", () => ({ useLivePolling: vi.fn() }));

const settle = () => vi.advanceTimersByTimeAsync(1000);

describe("useLiveCompetition", () => {
  let scope, busy, refresh;
  beforeEach(() => {
    vi.useFakeTimers();
    busy = ref(false);
    refresh = vi.fn(async () => {});
    scope = effectScope();
    scope.run(() => useLiveCompetition("c1", refresh, busy));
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
