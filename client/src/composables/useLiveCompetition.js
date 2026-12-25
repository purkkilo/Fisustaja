import { onScopeDispose, toValue, watch } from "vue";
import CompetitionService from "@/services/CompetitionService";
import { useLiveEvents } from "@/composables/useLiveEvents";
import { useLivePolling } from "@/composables/useLivePolling";

// without the change messages the page asks this often
const REFRESH_MS = 15000;
// with them it asks only in case one got lost
const BACKUP_REFRESH_MS = 60000;
// one save can be several changes: fetch them together
const SETTLE_MS = 250;

/**
 * Keeps an organizer's page up to date while other laptops change the same
 * competition: refreshes when the server tells about a change.
 *
 * @param {import("vue").MaybeRefOrGetter<string | null>} competitionId
 * @param {() => Promise<boolean | void>} refresh false: what it loaded was
 *   already old, so it has to run again
 * @param {import("vue").Ref<boolean>} busy the page is saving: the refresh
 *   waits until it is done
 */
export function useLiveCompetition(competitionId, refresh, busy) {
  let waiting = false; // a change hasn't been fetched yet
  let running = false;
  let stopped = false;

  async function request() {
    waiting = true;
    if (running) return;
    running = true;
    while (waiting && !busy.value) {
      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
      if (busy.value || stopped) break;
      waiting = false;
      if ((await refresh()) === false) waiting = true;
    }
    running = false;
  }
  onScopeDispose(() => (stopped = true));
  watch(busy, (isBusy) => {
    if (!isBusy && waiting) request();
  });

  const { connected } = useLiveEvents(() => {
    const id = toValue(competitionId);
    return id ? CompetitionService.eventsUrl(id) : null;
  }, request);
  useLivePolling(request, {
    active: () => !!toValue(competitionId),
    intervalMs: () => (connected.value ? BACKUP_REFRESH_MS : REFRESH_MS),
  });
}
