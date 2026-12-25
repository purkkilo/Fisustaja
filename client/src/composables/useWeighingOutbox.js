import { computed, ref } from "vue";
import FishService from "@/services/FishService";
import ResultService from "@/services/ResultService";
import { isLockedError, toast } from "@/composables/useToast";

// Weighings on their way to the server. One that gets no answer waits here
// and is sent again until it gets through, also after the page is reloaded
// or left: the waiting ones are kept in localStorage, each boat under its own
// key so that two tabs don't overwrite each other's.
//
// An item: { id, user_id, competition_id, boat_id, boat_number, at,
//   weighing: { fishes } | { returned: false },
//   biggest: [{ fish_id, weight, name }],
//   expected: weighings of the boat this laptop knows about,
//   state: "waiting" | "conflict" (weighed elsewhere) | "failed" |
//     "locked" (the competition was finished: sent when it is opened),
//   theirs: the other laptop's result, on a conflict }

const PREFIX = "weighing:";
const RETRY_MS = 5000;

const items = ref([]);
const sending = ref(false);
// bumped when a waiting one was sent or changed state: loaded data is old
const changes = ref(0);
let userId = null;
let timer = null;

// ---- storage ----
const keyOf = (item) => PREFIX + item.boat_id;

function stored() {
  const found = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key.startsWith(PREFIX)) continue;
      try {
        found.push(JSON.parse(localStorage.getItem(key)));
      } catch {
        // not ours to read
      }
    }
  } catch {
    // no storage: the items live as long as the page
  }
  return found.filter((item) => item?.user_id === userId);
}

/** Replaces the boat's earlier item. */
function put(item) {
  const others = items.value.filter((i) => i.boat_id !== item.boat_id);
  items.value = [...others, item];
  try {
    localStorage.setItem(keyOf(item), JSON.stringify(item));
  } catch (err) {
    console.error(err);
  }
}

/** Removes the item, but not a newer one of the same boat. */
function remove(item) {
  items.value = items.value.filter((i) => i.id !== item.id);
  try {
    const saved = JSON.parse(localStorage.getItem(keyOf(item)) || "null");
    if (saved?.id === item.id) localStorage.removeItem(keyOf(item));
  } catch (err) {
    console.error(err);
  }
}

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const isCurrent = (item) => items.value.some((i) => i.id === item.id);
const waitingItems = () => items.value.filter((i) => i.state === "waiting");

// ---- sending ----
/**
 * Can the same request go through later? No answer, a server without its
 * database, or a session that ended (after logging in again).
 */
export function isTemporary(err) {
  const status = err?.response?.status;
  return !status || status >= 500 || [401, 408, 429].includes(status);
}
const isConflict = (err) => err?.response?.data?.code === "weighed-elsewhere";

/** Sends one item: the biggest fishes first, then the weighing. */
async function send(item) {
  const fishes = [];
  while (item.biggest.length) {
    const { fish_id, weight } = item.biggest[0];
    fishes.push(
      await FishService.saveBiggest({
        competition_id: item.competition_id,
        boat_number: item.boat_number,
        fish_id,
        weight,
      }),
    );
    item.biggest = item.biggest.slice(1);
  }
  const saved = await ResultService.weigh(item.boat_id, {
    ...item.weighing,
    expected: item.expected,
    waited: Date.now() - item.at,
  });
  return { ...saved, fishes };
}

const conflictOf = (item, err) => ({
  ...item,
  state: "conflict",
  theirs: err.response.data.result,
});

/** Sends the waiting ones, and again later if some are left. */
async function flush() {
  clearTimeout(timer);
  if (sending.value || !userId) return;
  sending.value = true;
  let sent = 0;
  try {
    for (const waiting of waitingItems()) {
      const item = { ...waiting };
      try {
        await send(item);
        // changed meanwhile: the newer one is still waiting
        if (isCurrent(item)) {
          remove(item);
          changes.value++;
          sent++;
        }
      } catch (err) {
        console.error(err.response?.data?.error || err.message);
        if (isCurrent(item)) {
          if (!isTemporary(err)) changes.value++;
          if (isConflict(err)) put(conflictOf(item, err));
          else if (isLockedError(err)) put({ ...item, state: "locked" });
          else if (!isTemporary(err)) put({ ...item, state: "failed" });
          else put(item); // what was sent of it isn't sent again
        }
        // no connection: the others wouldn't get through either
        if (!err.response) break;
      }
    }
  } finally {
    sending.value = false;
  }
  if (waitingItems().length) timer = setTimeout(flush, RETRY_MS);
  else if (sent) toast.success("weighing-page.all-sent");
}

/**
 * Save a weighing. When others are already waiting for the connection it
 * joins them, so nobody waits for the time limit at every boat.
 * @param {{ user_id, competition_id, boat_id, boat_number, weighing, biggest?: object[], known: object }} entry
 *   known: the boat's weighing before this one, as this laptop sees it
 * @returns {Promise<{ saved?: object, queued?: boolean, conflict?: object, error?: Error }>}
 */
async function submit({ known, biggest = [], ...entry }) {
  const earlier = items.value.find((i) => i.boat_id === entry.boat_id);
  const item = {
    ...entry,
    id: newId(),
    at: Date.now(),
    state: "waiting",
    // the earlier one may have reached the server without us knowing
    expected: earlier
      ? [...earlier.expected, earlier.weighing, known]
      : [known],
    biggest: [
      ...(earlier?.biggest ?? []).filter(
        (old) => !biggest.some((b) => b.fish_id === old.fish_id),
      ),
      ...biggest,
    ],
  };
  if (waitingItems().length) {
    put(item);
    flush();
    return { queued: true };
  }
  try {
    const saved = await send(item);
    if (earlier) remove(earlier);
    return { saved };
  } catch (err) {
    console.error(err.response?.data?.error || err.message);
    if (isConflict(err)) {
      const conflict = conflictOf(item, err);
      put(conflict);
      return { conflict };
    }
    if (!isTemporary(err)) return { error: err };
    put(item);
    clearTimeout(timer);
    timer = setTimeout(flush, RETRY_MS);
    return { queued: true };
  }
}

/** On a conflict: replace the other laptop's weighing after all. */
function useMine(item) {
  const { theirs, ...mine } = item;
  put({
    ...mine,
    id: newId(),
    state: "waiting",
    expected: [
      theirs.returned ? { fishes: theirs.fishes } : { returned: false },
    ],
  });
  changes.value++;
  return flush();
}

/** The competition was opened again: send the weighings that it refused. */
function sendLocked(competitionId) {
  const locked = items.value.filter(
    (i) => i.state === "locked" && i.competition_id === competitionId,
  );
  if (!locked.length) return Promise.resolve();
  for (const item of locked) put({ ...item, state: "waiting" });
  changes.value++;
  return flush();
}

/** Forget an item that can't be saved, or that the other laptop's replaces. */
function discard(item) {
  remove(item);
  changes.value++;
}

/** Whose weighings to send; null when nobody is logged in. */
function setUser(id) {
  if (id === userId) return;
  userId = id;
  clearTimeout(timer);
  items.value = id ? stored() : [];
  changes.value++;
  if (waitingItems().length) flush();
}

if (typeof window !== "undefined") {
  window.addEventListener("online", flush);
  // sent or added in another tab
  window.addEventListener("storage", (event) => {
    if (!event.key?.startsWith(PREFIX)) return;
    items.value = stored();
    changes.value++;
  });
}

export function useWeighingOutbox() {
  return {
    items: computed(() => items.value),
    sending: computed(() => sending.value),
    changes,
    submit,
    flush,
    useMine,
    sendLocked,
    discard,
    setUser,
  };
}
