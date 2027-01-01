import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  forgetCopies,
  freshOrKept,
  keepCompetition,
  keepCopy,
  readCompetition,
  readCopy,
} from "./copies";

/** A stand-in for the browser's Cache storage. */
function fakeCaches() {
  const stores = new Map();
  return {
    open: async (name) => {
      if (!stores.has(name)) stores.set(name, new Map());
      return { put: async (key, res) => stores.get(name).set(key, res) };
    },
    match: async (key, { cacheName }) =>
      stores.get(cacheName)?.get(key)?.clone(),
    delete: async (name) => stores.delete(name),
  };
}

const noConnection = new Error("Network Error");
const refused = Object.assign(new Error(), { response: { status: 404 } });

beforeEach(() => vi.stubGlobal("caches", fakeCaches()));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("copies on this device", () => {
  it("tell when the data came from the server", async () => {
    await keepCompetition({ _id: "c1", signees: [{ boat_number: 1 }] });
    const first = await readCompetition("c1");
    expect(first.signees).toEqual([{ boat_number: 1 }]);
    expect(first.kept_at).toBeInstanceOf(Date);

    // changed without a connection: the rest is still as old
    const kept_at = new Date(2026, 5, 1);
    await keepCompetition({ ...first, kept_at, signees: [] });
    expect(await readCompetition("c1")).toEqual({
      _id: "c1",
      signees: [],
      kept_at,
    });
  });

  it("have createdAt as a date, like the services", async () => {
    const createdAt = new Date(2026, 5, 1);
    await keepCopy("x", [{ createdAt }, { createdAt: null }]);
    const { data } = await readCopy("x");
    expect(data).toEqual([{ createdAt }, { createdAt: null }]);
  });

  it("are gone after logging out", async () => {
    await keepCopy("x", 1);
    await forgetCopies();
    expect(await readCopy("x")).toBeNull();
  });

  it("aren't needed: old browsers have no place for them", async () => {
    vi.stubGlobal("caches", undefined);
    await keepCopy("x", 1);
    await forgetCopies();
    expect(await readCopy("x")).toBeNull();
  });
});

describe("freshOrKept", () => {
  const kept = vi.fn(async () => "kept");

  it("prefers the server's answer", async () => {
    expect(await freshOrKept(async () => "fresh", kept)).toBe("fresh");
  });

  it("settles for the copy without a connection", async () => {
    const request = () => Promise.reject(noConnection);
    expect(await freshOrKept(request, kept)).toBe("kept");
    await expect(freshOrKept(request, async () => null)).rejects.toBe(
      noConnection,
    );
  });

  it("doesn't hide a refusal", async () => {
    const request = () => Promise.reject(refused);
    await expect(freshOrKept(request, kept)).rejects.toBe(refused);
  });

  it("waits for a slow server only without a copy", async () => {
    vi.useFakeTimers();
    let answer;
    const request = () => new Promise((resolve) => (answer = resolve));
    const withCopy = freshOrKept(request, kept);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await withCopy).toBe("kept");

    // the next one knows already
    const second = freshOrKept(request, kept);
    await vi.advanceTimersByTimeAsync(600);
    expect(await second).toBe("kept");

    const without = freshOrKept(request, async () => null);
    await vi.advanceTimersByTimeAsync(5000);
    answer("fresh");
    expect(await without).toBe("fresh");
  });
});
