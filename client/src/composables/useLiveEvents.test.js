import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref } from "vue";
import { useLiveEvents } from "./useLiveEvents";

class FakeEventSource {
  static CLOSED = 2;
  static all = [];
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.listeners = {};
    FakeEventSource.all.push(this);
  }
  addEventListener(name, listener) {
    this.listeners[name] = listener;
  }
  close() {
    this.readyState = 2;
  }
  connect() {
    this.readyState = 1;
    this.onopen();
  }
  drop(readyState) {
    this.readyState = readyState;
    this.onerror();
  }
}

describe("useLiveEvents", () => {
  let scope, url, onChange, live, page;
  const sources = FakeEventSource.all;

  beforeEach(() => {
    vi.useFakeTimers();
    sources.length = 0;
    page = { hidden: false };
    vi.stubGlobal("EventSource", FakeEventSource);
    vi.stubGlobal("document", {
      get hidden() {
        return page.hidden;
      },
      addEventListener: (name, listener) => (page.show = listener),
      removeEventListener: () => (page.show = null),
    });
    url = ref("/a/events");
    onChange = vi.fn();
    scope = effectScope();
    live = scope.run(() => useLiveEvents(url, onChange));
  });
  afterEach(() => {
    scope.stop();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("refreshes on connecting, on every change and on reconnecting", () => {
    sources[0].connect();
    expect(live.connected.value).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
    sources[0].listeners.change();
    expect(onChange).toHaveBeenCalledTimes(2);

    sources[0].drop(0); // the browser is reconnecting
    expect(live.connected.value).toBe(false);
    vi.advanceTimersByTime(60000);
    expect(sources).toHaveLength(1);
    sources[0].connect();
    expect(live.connected.value).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it("tries again later when the server refused", () => {
    sources[0].drop(2);
    expect(sources).toHaveLength(1);
    vi.advanceTimersByTime(30000);
    expect(sources).toHaveLength(2);
    sources[1].connect();
    expect(live.connected.value).toBe(true);
  });

  it("doesn't listen while the page is hidden, and catches up after", async () => {
    sources[0].connect();
    onChange.mockClear();
    page.hidden = true;
    page.show();
    expect(sources[0].readyState).toBe(2);
    expect(live.connected.value).toBe(false);
    url.value = "/b/events";
    await nextTick();
    expect(sources).toHaveLength(1);

    page.hidden = false;
    page.show();
    expect(sources[1].url).toBe("/b/events");
    sources[1].connect();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("follows the address and stops with the page", async () => {
    url.value = "/b/events";
    await nextTick();
    expect(sources[0].readyState).toBe(2);
    expect(sources[1].url).toBe("/b/events");
    url.value = null;
    await nextTick();
    expect(sources[1].readyState).toBe(2);
    expect(sources).toHaveLength(2);
    scope.stop();
    expect(page.show).toBeNull();
  });
});
