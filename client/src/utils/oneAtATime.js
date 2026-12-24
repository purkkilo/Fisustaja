/**
 * Runs `task` one at a time. Calls made during a run lead to one more run
 * after it, so the last change is never missed however many come at once.
 * @param {() => Promise<unknown>} task
 * @returns {() => Promise<void>} resolves when nothing is left to run
 */
export function oneAtATime(task) {
  let running = null;
  let again = false;

  async function run() {
    do {
      again = false;
      await task();
    } while (again);
  }

  return () => {
    if (running) again = true;
    else running = run().finally(() => (running = null));
    return running;
  };
}
