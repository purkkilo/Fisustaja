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
 * competition: refreshes when the server has a newer one than the page.
 *
 * @param {import("vue").MaybeRefOrGetter<object | null>} competition what the
 *   page has loaded
 * @param {() => Promise<boolean | void>} refresh false: what it loaded was
 *   already old, so it has to run again
 * @param {import("vue").Ref<boolean>} busy the page is saving or loading: the
 *   refresh waits until it is done
 */
export function useLiveCompetition(competition, refresh, busy) {
  let newest = null; // the version on the server, null: not known
  let waiting = false; // a change hasn't been fetched yet
  let running = false;
  let stopped = false;

  const upToDate = () => {
    const loaded = toValue(competition);
    // a copy kept on this device is always loaded again
    return !!newest && !loaded?.kept_at && loaded?.live_version === newest;
  };

  async function request() {
    if (running) return;
    running = true;
    while (waiting && !busy.value) {
      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
      if (busy.value || stopped) break;
      waiting = false;
      if (upToDate()) break; // the page loaded it meanwhile
      if ((await refresh()) === false) waiting = true;
    }
    running = false;
  }

  function onVersion(version) {
    newest = version;
    if (upToDate()) return undefined;
    waiting = true;
    return request();
  }
  onScopeDispose(() => (stopped = true));
  watch(busy, (isBusy) => {
    if (!isBusy && waiting) request();
  });

  const { connected } = useLiveEvents(() => {
    const id = toValue(competition)?._id;
    return id ? CompetitionService.eventsUrl(id) : null;
  }, onVersion);
  useLivePolling(() => onVersion(null), {
    active: () => !!toValue(competition),
    intervalMs: () => (connected.value ? BACKUP_REFRESH_MS : REFRESH_MS),
  });
}
