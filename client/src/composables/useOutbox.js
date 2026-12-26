import { computed, ref } from "vue";
import FishService from "@/services/FishService";
import ResultService from "@/services/ResultService";
import { isLockedError, toast } from "@/composables/useToast";

// Signed boats and weighings on their way to the server. One that gets no
// answer waits here and is sent again until it gets through, also after the
// page is reloaded or left: the waiting ones are kept in localStorage, each
// boat's under its own key so that two tabs don't overwrite each other's.
//
// An item: { kind, id, user_id, competition_id, boat_id, boat_number, at,
//   expected: what this laptop knows the server may have,
//   state: "waiting" | "conflict" (saved elsewhere) | "failed" |
//     "taken" (another boat has the number) |
//     "locked" (the competition was finished: sent when it is opened),
//   theirs: the other laptop's result, on a conflict or a taken number }
// kind "signing": details, create: not on the server yet as far as we know,
//   remove: a new boat that was deleted before it got an answer
// kind "weighing": weighing: { fishes } | { returned: false },
//   biggest: [{ fish_id, weight, name }]

// in the order they are sent: a boat has to be signed in to be weighed
const KINDS = ["signing", "weighing"];
const RETRY_MS = 5000;

const items = ref([]);
const sending = ref(false);
// bumped when a waiting one was sent or changed state: loaded data is old
const changes = ref(0);
let userId = null;
let timer = null;

// ---- storage ----
const keyOf = (item) => `${item.kind}:${item.boat_id}`;
const kindOf = (key) => KINDS.find((kind) => key?.startsWith(`${kind}:`));

function stored() {
  const found = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      const kind = kindOf(key);
      if (!kind) continue;
      try {
        found.push({ ...JSON.parse(localStorage.getItem(key)), kind });
      } catch {
        // not ours to read
      }
    }
  } catch {
    // no storage: the items live as long as the page
  }
  return found.filter((item) => item.user_id === userId);
}

/** Replaces the boat's earlier item of the same kind, in its place. */
function put(item) {
  const key = keyOf(item);
  items.value = items.value.some((i) => keyOf(i) === key)
    ? items.value.map((i) => (keyOf(i) === key ? item : i))
    : [...items.value, item];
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
const itemOf = (kind, boatId) =>
  items.value.find((i) => i.kind === kind && i.boat_id === boatId);

/** The boat isn't on the server yet, or has another number there. */
const waitsForSigning = (item) =>
  item.kind === "weighing" && !!itemOf("signing", item.boat_id);

/** The waiting ones as they are sent: by kind, the oldest first. */
const waitingItems = () =>
  items.value
    .filter((i) => i.state === "waiting")
    .sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
const canSend = () => waitingItems().some((i) => !waitsForSigning(i));

// ---- sending ----
/**
 * Can the same request go through later? No answer, a server without its
 * database, or a session that ended (after logging in again).
 */
export function isTemporary(err) {
  const status = err?.response?.status;
  return !status || status >= 500 || [401, 408, 429].includes(status);
}
const codeOf = (err) => err?.response?.data?.code;
const isConflict = (err) =>
  ["weighed-elsewhere", "signed-elsewhere"].includes(codeOf(err));
const isTaken = (err) => codeOf(err) === "boat-number-taken";

/** What becomes of an item that the server refused. */
function refused(item, err) {
  const theirs = err.response.data?.result;
  if (isConflict(err)) return { ...item, state: "conflict", theirs };
  if (isTaken(err)) return { ...item, state: "taken", theirs };
  return { ...item, state: isLockedError(err) ? "locked" : "failed" };
}

async function sendSigning(item) {
  if (!item.remove) {
    const { competition_id, create, details, expected } = item;
    return ResultService.sign(item.boat_id, {
      competition_id,
      create,
      details,
      expected,
    });
  }
  try {
    await ResultService.deleteResult(item.boat_id);
  } catch (err) {
    if (err.response?.status !== 404) throw err; // it never got there
  }
  return {};
}

/** The biggest fishes first, then the weighing. */
async function sendWeighing(item) {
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

const send = (item) =>
  item.kind === "signing" ? sendSigning(item) : sendWeighing(item);

/** @returns {Promise<number>} how many got through */
async function sendWaiting() {
  let sent = 0;
  let round = waitingItems();
  while (round.length) {
    const taken = [];
    const before = sent;
    for (const waiting of round) {
      // changed or refused after the round began
      if (!isCurrent(waiting) || waitsForSigning(waiting)) continue;
      const item = { ...waiting };
      try {
        await send(item);
        // changed meanwhile: the newer one is still waiting
        if (!isCurrent(item)) continue;
        remove(item);
        changes.value++;
        sent++;
      } catch (err) {
        console.error(err.response?.data?.error || err.message);
        if (isCurrent(item)) {
          if (isTaken(err)) taken.push({ item, err });
          // what was sent of it isn't sent again
          else if (isTemporary(err)) put(item);
          else {
            put(refused(item, err));
            changes.value++;
          }
        }
        // no connection: the others wouldn't get through either
        if (!err.response) return sent;
      }
    }
    // a number may have been freed by one sent after it: try those again
    round = sent > before ? taken.map(({ item }) => item) : [];
    if (round.length) continue;
    for (const { item, err } of taken) {
      if (!isCurrent(item)) continue;
      put(refused(item, err));
      changes.value++;
    }
  }
  return sent;
}

/** Sends the waiting ones, and again later if some are left. */
async function flush() {
  clearTimeout(timer);
  if (sending.value || !userId) return;
  sending.value = true;
  let sent;
  try {
    sent = await sendWaiting();
  } finally {
    sending.value = false;
  }
  if (canSend()) timer = setTimeout(flush, RETRY_MS);
  else if (sent && !items.value.length) toast.success("unsent.all-sent");
}

/**
 * Send an item now. When others are already waiting for the connection it
 * joins them, so nobody waits for the time limit at every boat.
 * @returns {Promise<{ saved?: object, queued?: boolean, conflict?: object, error?: Error }>}
 */
async function submit(item) {
  const earlier = itemOf(item.kind, item.boat_id);
  if (canSend() || waitsForSigning(item)) {
    put(item);
    flush();
    return { queued: true };
  }
  try {
    const saved = await send(item);
    if (earlier) remove(earlier);
    if (canSend()) flush(); // a weighing that waited for this
    return { saved };
  } catch (err) {
    console.error(err.response?.data?.error || err.message);
    if (isConflict(err)) {
      const conflict = refused(item, err);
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

/**
 * Save a weighing.
 * @param {{ user_id, competition_id, boat_id, boat_number, weighing, biggest?: object[], known: object }} entry
 *   known: the boat's weighing before this one, as this laptop sees it
 */
function submitWeighing({ known, biggest = [], ...entry }) {
  const earlier = itemOf("weighing", entry.boat_id);
  return submit({
    ...entry,
    kind: "weighing",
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
  });
}

/**
 * Save a boat's signing details.
 * @param {{ user_id, competition_id, boat_id, details, known?: object }} entry
 *   known: the details before this, as this laptop sees them; none: a new boat
 */
async function submitSigning({ known, ...entry }) {
  const earlier = itemOf("signing", entry.boat_id);
  const { boat_number } = entry.details;
  const answer = await submit({
    ...entry,
    boat_number,
    kind: "signing",
    id: newId(),
    at: Date.now(),
    state: "waiting",
    create: !known || !!earlier?.create,
    expected: [
      ...(earlier ? [...earlier.expected, earlier.details] : []),
      ...(known ? [known] : []),
    ],
  });
  if (!answer.error) renumberWeighing(entry.boat_id, boat_number);
  return answer;
}

/** The boat's waiting biggest fishes are sent with its new number. */
function renumberWeighing(boatId, boat_number) {
  const item = itemOf("weighing", boatId);
  if (item && item.boat_number !== boat_number) {
    put({ ...item, id: newId(), boat_number });
  }
}

/**
 * Delete a new boat that is still waiting. It may have reached the server
 * without us knowing, so that is asked to delete it too.
 * @returns {boolean} false: the boat isn't one of those
 */
function removeNewBoat(boatId) {
  const item = itemOf("signing", boatId);
  if (!item?.create) return false;
  const weighing = itemOf("weighing", boatId);
  if (weighing) remove(weighing);
  put({ ...item, id: newId(), state: "waiting", remove: true });
  flush();
  return true;
}

/** The boat was deleted: nothing of it has to be sent. */
function forgetBoat(boatId) {
  items.value.filter((i) => i.boat_id === boatId).forEach(remove);
}

/** Shows the signings still waiting for the connection as if saved. */
function showSignings(boats, competitionId) {
  for (const item of items.value) {
    if (item.kind !== "signing" || item.state !== "waiting") continue;
    if (item.competition_id !== competitionId) continue;
    const index = boats.findIndex((b) => b._id === item.boat_id);
    if (item.remove) {
      if (index > -1) boats.splice(index, 1);
    } else if (index > -1) Object.assign(boats[index], item.details);
    else if (item.create) {
      boats.push({
        _id: item.boat_id,
        competition_id: competitionId,
        returned: false,
        fishes: [],
        total_points: 0,
        ...item.details,
      });
    }
  }
}

// ---- decisions ----
function sendAgain(item, changed) {
  const { theirs, ...mine } = item;
  put({ ...mine, ...changed, id: newId(), state: "waiting" });
  changes.value++;
  return flush();
}

/** On a conflict: replace what the other laptop saved after all. */
function useMine(item) {
  const { theirs } = item;
  if (item.kind === "signing") return sendAgain(item, { expected: [theirs] });
  return sendAgain(item, {
    expected: [
      theirs.returned ? { fishes: theirs.fishes } : { returned: false },
    ],
  });
}

/** Another boat has the number: sign the boat in with this one. */
function useNumber(item, boat_number) {
  renumberWeighing(item.boat_id, boat_number);
  return sendAgain(item, {
    boat_number,
    details: { ...item.details, boat_number },
  });
}

/** The competition was opened again: send the ones that it refused. */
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
  return canSend() ? flush() : Promise.resolve();
}

/** Whose items to send; null when nobody is logged in. */
function setUser(id) {
  if (id === userId) return;
  userId = id;
  clearTimeout(timer);
  items.value = id ? stored() : [];
  changes.value++;
  if (canSend()) flush();
}

if (typeof window !== "undefined") {
  window.addEventListener("online", flush);
  // sent or added in another tab
  window.addEventListener("storage", (event) => {
    if (!kindOf(event.key)) return;
    items.value = stored();
    changes.value++;
  });
}

export function useOutbox() {
  return {
    items: computed(() => items.value),
    sending: computed(() => sending.value),
    changes,
    submitSigning,
    submitWeighing,
    removeNewBoat,
    forgetBoat,
    showSignings,
    flush,
    useMine,
    useNumber,
    sendLocked,
    discard,
    setUser,
  };
}
