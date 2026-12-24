import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { scrollBehavior } from "./scroll";

const page = (path) => ({ path });

describe("scrollBehavior", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("window", { innerHeight: 800 });
    vi.stubGlobal("document", { documentElement: { scrollHeight: 900 } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("opens a new page at the top", async () => {
    expect(await scrollBehavior(page("/b"), page("/a"), null)).toEqual({
      top: 0,
    });
  });

  it("stays put when only the tab changes", async () => {
    expect(await scrollBehavior(page("/a"), page("/a"), null)).toBe(false);
  });

  it("goes back to where the user was, once the list has loaded", async () => {
    let done = false;
    const result = scrollBehavior(page("/a"), page("/b"), { top: 1500 });
    result.then(() => (done = true));
    await vi.advanceTimersByTimeAsync(200);
    expect(done).toBe(false);
    document.documentElement.scrollHeight = 2300;
    await vi.advanceTimersByTimeAsync(50);
    expect(await result).toEqual({ top: 1500 });
  });

  it("doesn't wait for ever", async () => {
    const result = scrollBehavior(page("/a"), page("/b"), { top: 9000 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(await result).toEqual({ top: 9000 });
  });
});
