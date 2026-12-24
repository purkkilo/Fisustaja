import { describe, expect, it, vi } from "vitest";
import { oneAtATime } from "./oneAtATime";

function manualTask() {
  const finish = [];
  const task = vi.fn(
    () => new Promise((resolve, reject) => finish.push({ resolve, reject })),
  );
  return { task, finish };
}
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe("oneAtATime", () => {
  it("runs once more for all the calls made during a run", async () => {
    const { task, finish } = manualTask();
    const run = oneAtATime(task);
    run();
    run();
    run();
    expect(task).toHaveBeenCalledTimes(1);
    finish[0].resolve();
    await settle();
    expect(task).toHaveBeenCalledTimes(2);
    finish[1].resolve();
    await settle();
    expect(task).toHaveBeenCalledTimes(2);
  });

  it("works again after a failed run", async () => {
    const { task, finish } = manualTask();
    const run = oneAtATime(task);
    const failed = run();
    finish[0].reject(new Error("offline"));
    await expect(failed).rejects.toThrow("offline");
    run();
    expect(task).toHaveBeenCalledTimes(2);
  });
});
