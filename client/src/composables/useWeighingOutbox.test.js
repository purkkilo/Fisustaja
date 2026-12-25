import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import FishService from "@/services/FishService";
import ResultService from "@/services/ResultService";
import { fakeStorage } from "@/utils/fakeStorage";
import { useToast } from "./useToast";
import { useWeighingOutbox } from "./useWeighingOutbox";

vi.mock("@/services/FishService", () => ({
  default: { saveBiggest: vi.fn() },
}));
vi.mock("@/services/ResultService", () => ({ default: { weigh: vi.fn() } }));

const outbox = useWeighingOutbox();
const grams = (weights) => ({ fishes: [{ id: 0, weights }] });
const onWater = { returned: false };
const entry = (n, weighing, extra = {}) => ({
  user_id: "u1",
  competition_id: "c1",
  boat_id: `b${n}`,
  boat_number: n,
  weighing,
  known: onWater,
  ...extra,
});
const failure = (status, data = {}) =>
  Object.assign(new Error("failed"), { response: { status, data } });
const offline = new Error("timeout of 8000ms exceeded");
const sent = () =>
  ResultService.weigh.mock.calls.map(([id, w]) => [id, w.fishes?.[0].weights]);
const boats = () => outbox.items.value.map((i) => [i.boat_number, i.state]);
const later = () => vi.advanceTimersByTimeAsync(5000);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("localStorage", fakeStorage());
  vi.spyOn(console, "error").mockImplementation(() => {});
  FishService.saveBiggest.mockReset().mockResolvedValue({ _id: "f" });
  ResultService.weigh.mockReset().mockResolvedValue({ result: {}, status: "" });
  outbox.setUser("u1");
});
afterEach(() => {
  outbox.setUser(null);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("useWeighingOutbox", () => {
  it("only passes the save on when there is a connection", async () => {
    const { saved } = await outbox.submit(entry(1, grams(500)));
    expect(saved).toMatchObject({ result: {}, fishes: [] });
    expect(boats()).toEqual([]);
  });

  it.each([
    ["no answer", offline],
    ["a server error", failure(500)],
  ])("sends again after %s until it gets through", async (_, err) => {
    ResultService.weigh.mockRejectedValue(err);
    const biggest = [{ fish_id: 0, weight: 300, name: "Hauki" }];
    expect(await outbox.submit(entry(1, grams(500), { biggest }))).toEqual({
      queued: true,
    });
    // the next boat doesn't wait for the time limit
    expect(await outbox.submit(entry(2, grams(700)))).toEqual({
      queued: true,
    });
    await later();
    expect(boats()).toEqual([
      [1, "waiting"],
      [2, "waiting"],
    ]);

    ResultService.weigh.mockReset().mockResolvedValue({ result: {} });
    await later();
    expect(sent().sort()).toEqual([
      ["b1", 500],
      ["b2", 700],
    ]);
    expect(ResultService.weigh.mock.calls[0][1].waited).toBeGreaterThan(4999);
    expect(FishService.saveBiggest).toHaveBeenCalledTimes(1);
    expect(boats()).toEqual([]);
    expect(localStorage.length).toBe(0);
    expect(useToast().state.text).toBe("weighing-page.all-sent");
    await later();
    expect(sent()).toHaveLength(2);
  });

  it("keeps the ones a finished competition refused until it is opened", async () => {
    ResultService.weigh.mockRejectedValue(offline);
    await outbox.submit(entry(1, grams(500)));
    ResultService.weigh.mockRejectedValue(
      failure(409, { code: "competition-locked" }),
    );
    await later();
    expect(boats()).toEqual([[1, "locked"]]);
    const calls = sent().length;
    await later();
    expect(sent()).toHaveLength(calls); // not again before it is opened

    outbox.setUser(null);
    outbox.setUser("u1"); // a reload
    ResultService.weigh.mockReset().mockResolvedValue({ result: {} });
    await outbox.sendLocked("another");
    expect(boats()).toEqual([[1, "locked"]]);
    await outbox.sendLocked("c1");
    expect(sent()).toEqual([["b1", 500]]);
    expect(boats()).toEqual([]);
  });

  it("sends them after a reload, only for the same user", async () => {
    ResultService.weigh.mockRejectedValue(offline);
    await outbox.submit(entry(1, grams(500)));
    outbox.setUser(null);
    ResultService.weigh.mockReset().mockResolvedValue({ result: {} });
    outbox.setUser("u2");
    await later();
    expect(sent()).toEqual([]);
    outbox.setUser("u1");
    await later();
    expect(sent()).toEqual([["b1", 500]]);
  });

  it("sends a corrected boat once, also when the first is on its way", async () => {
    ResultService.weigh.mockRejectedValue(offline);
    await outbox.submit(entry(1, grams(500)));
    let answer;
    ResultService.weigh
      .mockReset()
      .mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
      .mockResolvedValue({ result: {} });
    await later(); // the first one is being sent
    await outbox.submit(entry(1, grams(600), { known: grams(500) }));
    answer({ result: {} });
    await vi.advanceTimersByTimeAsync(0);
    expect(boats()).toEqual([[1, "waiting"]]);
    await later();
    expect(sent()).toEqual([
      ["b1", 500],
      ["b1", 600],
    ]);
    expect(ResultService.weigh.mock.calls[1][1].expected).toEqual([
      onWater,
      grams(500),
      grams(500),
    ]);
    expect(boats()).toEqual([]);
  });

  it("asks which one stays when the boat was weighed elsewhere", async () => {
    const theirs = { returned: true, ...grams(900) };
    ResultService.weigh.mockRejectedValue(
      failure(409, { code: "weighed-elsewhere", result: theirs }),
    );
    const { conflict } = await outbox.submit(entry(1, grams(500)));
    expect(conflict.theirs).toEqual(theirs);
    await later();
    expect(sent()).toHaveLength(1); // doesn't try again by itself

    ResultService.weigh.mockReset().mockResolvedValue({ result: {} });
    await outbox.useMine(outbox.items.value[0]);
    expect(ResultService.weigh.mock.calls[0][1]).toMatchObject({
      ...grams(500),
      expected: [grams(900)],
    });
    expect(boats()).toEqual([]);
  });

  it("tells about one the server refuses, without holding up the rest", async () => {
    expect((await submitRefused(3)).error).toBeTruthy();
    expect(boats()).toEqual([]); // the weights are still in the form

    ResultService.weigh.mockReset().mockRejectedValue(offline);
    await outbox.submit(entry(1, grams(500)));
    await outbox.submit(entry(2, grams(700)));
    await vi.advanceTimersByTimeAsync(0);
    ResultService.weigh
      .mockReset()
      .mockImplementation(async (id) =>
        id === "b1" ? Promise.reject(failure(404)) : { result: {} },
      );
    await later();
    expect(boats()).toEqual([[1, "failed"]]);
    outbox.discard(outbox.items.value[0]);
    expect(localStorage.length).toBe(0);
  });

  function submitRefused(n) {
    ResultService.weigh.mockRejectedValue(failure(400));
    return outbox.submit(entry(n, grams(1)));
  }
});
