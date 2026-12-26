import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import FishService from "@/services/FishService";
import ResultService from "@/services/ResultService";
import { fakeStorage } from "@/utils/fakeStorage";
import { useToast } from "./useToast";
import { useOutbox } from "./useOutbox";

vi.mock("@/services/FishService", () => ({
  default: { saveBiggest: vi.fn() },
}));
vi.mock("@/services/ResultService", () => ({
  default: { weigh: vi.fn(), sign: vi.fn(), deleteResult: vi.fn() },
}));

const outbox = useOutbox();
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
  ResultService.sign.mockReset().mockResolvedValue({ result: {} });
  ResultService.deleteResult.mockReset().mockResolvedValue();
  outbox.setUser("u1");
});
afterEach(() => {
  outbox.setUser(null);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("useOutbox: weighings", () => {
  it("only passes the save on when there is a connection", async () => {
    const { saved } = await outbox.submitWeighing(entry(1, grams(500)));
    expect(saved).toMatchObject({ result: {}, fishes: [] });
    expect(boats()).toEqual([]);
  });

  it.each([
    ["no answer", offline],
    ["a server error", failure(500)],
  ])("sends again after %s until it gets through", async (_, err) => {
    ResultService.weigh.mockRejectedValue(err);
    const biggest = [{ fish_id: 0, weight: 300, name: "Hauki" }];
    expect(
      await outbox.submitWeighing(entry(1, grams(500), { biggest })),
    ).toEqual({
      queued: true,
    });
    // the next boat doesn't wait for the time limit
    expect(await outbox.submitWeighing(entry(2, grams(700)))).toEqual({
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
    expect(useToast().state.text).toBe("unsent.all-sent");
    await later();
    expect(sent()).toHaveLength(2);
  });

  it("keeps the ones a finished competition refused until it is opened", async () => {
    ResultService.weigh.mockRejectedValue(offline);
    await outbox.submitWeighing(entry(1, grams(500)));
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
    await outbox.submitWeighing(entry(1, grams(500)));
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
    await outbox.submitWeighing(entry(1, grams(500)));
    let answer;
    ResultService.weigh
      .mockReset()
      .mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
      .mockResolvedValue({ result: {} });
    await later(); // the first one is being sent
    await outbox.submitWeighing(entry(1, grams(600), { known: grams(500) }));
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
    const { conflict } = await outbox.submitWeighing(entry(1, grams(500)));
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
    await outbox.submitWeighing(entry(1, grams(500)));
    await outbox.submitWeighing(entry(2, grams(700)));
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
    return outbox.submitWeighing(entry(n, grams(1)));
  }
});

describe("useOutbox: signed boats", () => {
  const details = (boat_number, changes) => ({
    boat_number,
    captain_name: `Kippari ${boat_number}`,
    ...changes,
  });
  const sign = (n, d = details(n), extra = {}) =>
    outbox.submitSigning({
      user_id: "u1",
      competition_id: "c1",
      boat_id: `b${n}`,
      details: d,
      ...extra,
    });
  const signed = () =>
    ResultService.sign.mock.calls.map(([id, s]) => [id, s.details.boat_number]);
  const taken = failure(409, {
    code: "boat-number-taken",
    result: { captain_name: "Toinen" },
  });
  const shown = (boats = []) => {
    outbox.showSignings(boats, "c1");
    return boats;
  };
  /** The server: the boats it has, each number once. */
  function server(numbers = {}) {
    ResultService.sign.mockReset().mockImplementation(async (id, s) => {
      const number = s.details.boat_number;
      if (Object.entries(numbers).some(([b, n]) => b !== id && n === number))
        throw taken;
      numbers[id] = number;
      return { result: {} };
    });
    return numbers;
  }

  it("shows a waiting boat, and sends it before its weighing", async () => {
    ResultService.sign.mockRejectedValue(offline);
    expect(await sign(1)).toEqual({ queued: true });
    await outbox.submitWeighing(entry(1, grams(500)));
    expect(shown()).toMatchObject([
      { _id: "b1", captain_name: "Kippari 1", returned: false },
    ]);
    await later();
    expect(ResultService.weigh).not.toHaveBeenCalled();

    server();
    await later();
    expect(signed()).toEqual([["b1", 1]]);
    expect(ResultService.sign.mock.calls[0][1]).toMatchObject({
      competition_id: "c1",
      create: true,
      expected: [],
    });
    expect(sent()).toEqual([["b1", 500]]);
    expect(boats()).toEqual([]);
    expect(localStorage.length).toBe(0);
    expect(useToast().state.text).toBe("unsent.all-sent");
  });

  it("keeps a corrected new boat as one new boat", async () => {
    ResultService.sign.mockRejectedValue(offline);
    await sign(1);
    const biggest = [{ fish_id: 0, weight: 300 }];
    await outbox.submitWeighing(entry(1, grams(500), { biggest }));
    await sign(1, details(4), { known: details(1) });
    expect(shown()).toMatchObject([{ _id: "b1", boat_number: 4 }]);

    server();
    await later();
    expect(ResultService.sign.mock.calls).toHaveLength(1);
    expect(ResultService.sign.mock.calls[0][1]).toMatchObject({
      create: true,
      details: details(4),
      expected: [details(1), details(1)],
    });
    // the fish goes to the boat's new number
    expect(FishService.saveBiggest.mock.calls[0][0].boat_number).toBe(4);
  });

  it("leaves a taken number in the form when there is a connection", async () => {
    ResultService.sign.mockRejectedValue(taken);
    expect((await sign(1)).error).toBe(taken);
    expect(boats()).toEqual([]);
  });

  it("asks for a new number when it was taken while waiting", async () => {
    ResultService.sign.mockRejectedValue(offline);
    await sign(1);
    await outbox.submitWeighing(entry(1, grams(500)));
    await sign(2);
    server({ other: 1 });
    await later();
    // the others get through, and the weighing waits for the number
    expect(boats()).toEqual([
      [1, "taken"],
      [1, "waiting"],
    ]);
    const [item] = outbox.items.value;
    expect(item.theirs.captain_name).toBe("Toinen");
    expect(shown()).toEqual([]);
    const calls = signed().length;
    await later();
    expect(signed()).toHaveLength(calls); // doesn't try again by itself

    // the connection works for the next boat meanwhile
    expect(await sign(3)).toHaveProperty("saved");

    await outbox.useNumber(item, 5);
    expect(signed().at(-1)).toEqual(["b1", 5]);
    expect(sent()).toEqual([["b1", 500]]);
    expect(boats()).toEqual([]);
  });

  it("gives a boat the number that another waiting boat frees", async () => {
    ResultService.sign.mockRejectedValue(offline);
    const from = (n) => ({ known: details(n) });
    await sign(1, details(2), from(1));
    await sign(2, details(3), from(2));
    const numbers = server({ b1: 1, b2: 2 });
    await later();
    expect(numbers).toEqual({ b1: 2, b2: 3 });
    expect(boats()).toEqual([]);
  });

  it("asks which details stay when they were changed elsewhere", async () => {
    const theirs = details(1, { locality: "Joensuu" });
    ResultService.sign.mockRejectedValue(
      failure(409, { code: "signed-elsewhere", result: theirs }),
    );
    const mine = details(1, { captain_name: "Oma" });
    const { conflict } = await sign(1, mine, { known: details(1) });
    expect(conflict.theirs).toEqual(theirs);

    server();
    await outbox.useMine(outbox.items.value[0]);
    expect(ResultService.sign.mock.calls[0][1]).toMatchObject({
      create: false,
      details: mine,
      expected: [theirs],
    });
    expect(boats()).toEqual([]);
  });

  it("deletes a new boat that is still waiting", async () => {
    ResultService.sign.mockRejectedValue(offline);
    await sign(1);
    await outbox.submitWeighing(entry(1, grams(500)));
    ResultService.deleteResult.mockRejectedValue(offline);
    expect(outbox.removeNewBoat("b1")).toBe(true);
    expect(outbox.removeNewBoat("b2")).toBe(false);
    // the server may have it without us knowing
    expect(shown([{ _id: "b1" }, { _id: "b2" }])).toEqual([{ _id: "b2" }]);

    ResultService.deleteResult.mockRejectedValue(failure(404));
    await later();
    expect(ResultService.deleteResult).toHaveBeenLastCalledWith("b1");
    expect(ResultService.weigh).not.toHaveBeenCalled();
    expect(boats()).toEqual([]);
  });

  it("still sends weighings saved by the version before", async () => {
    outbox.setUser(null);
    const { known, ...old } = entry(1, grams(500));
    localStorage.setItem(
      "weighing:b1",
      JSON.stringify({
        ...old,
        id: "1",
        at: Date.now(),
        state: "waiting",
        expected: [known],
        biggest: [],
      }),
    );
    outbox.setUser("u1");
    await vi.advanceTimersByTimeAsync(0);
    expect(sent()).toEqual([["b1", 500]]);
    expect(localStorage.length).toBe(0);
  });
});
