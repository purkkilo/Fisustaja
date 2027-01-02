import { computed, onScopeDispose, ref, watch } from "vue";
import CompetitionService from "@/services/CompetitionService";
import ResultService from "@/services/ResultService";
import FishService from "@/services/FishService";
import { fishesKey, keepCopy, readCopy } from "@/utils/copies";
import { takeLoaded } from "@/utils/loadedCompetition";
import { useOutbox } from "@/composables/useOutbox";
import { useMainStore } from "@/store";
import { rankByPoints } from "@/utils/results";
import { isLockedError, toast } from "@/composables/useToast";
import {
  catchPoints,
  checkWeights,
  gramsOf,
  typedCatch,
  undoWeighing,
} from "@/utils/weighing";
import { readDraft, removeDraft, saveDraft } from "@/utils/draft";

/**
 * State and actions of the weighing page: the competition's boats, the boat
 * being weighed, its catch per fish species and the biggest single fish.
 */
export function useWeighting() {
  const store = useMainStore();
  const outbox = useOutbox();

  const competition = ref(null);
  const signees = ref([]);
  const loadingSite = ref(true); // first load
  const refreshing = ref(false);
  const saving = ref(false);
  const loads = ref(0); // going on now, also the quiet ones
  const busy = computed(() => saving.value || loads.value > 0);
  const notification = ref(null); // translation key of the last success message
  // bumped by every save, so a refresh that started before it is dropped
  let writes = 0;

  // the boat being weighed and the weights typed in for it
  const selectedBoat = ref(null);
  const searched = ref(false);
  const weights = ref([]); // [{ id, name, multiplier, value, parts }]

  // biggest single fish of the boat
  const biggestFishName = ref(null);
  const biggestFishWeight = ref(null);
  // biggest single fishes saved so far in this competition
  const biggestFishes = ref([]);

  // ---- unsaved changes: the catch compared to when the boat was opened ----
  const openedWith = ref("");
  const catchState = () => JSON.stringify(typedCatch(weights.value));
  const weightCheck = computed(() =>
    checkWeights(
      weights.value,
      { name: biggestFishName.value, value: biggestFishWeight.value },
      selectedBoat.value?.fishes,
    ),
  );
  const hasUnsaved = computed(
    () =>
      !!selectedBoat.value &&
      (catchState() !== openedWith.value ||
        !!weightCheck.value.problem ||
        !!biggestFishWeight.value),
  );

  // Kept in the browser as they are typed, so a reload or a crash doesn't
  // lose them. Leaving the page after the "unsaved" question forgets them.
  watch(
    () =>
      hasUnsaved.value && {
        user_id: store.user?._id,
        boat_id: selectedBoat.value._id,
        weights: weights.value.map(({ id, value, parts }) => ({
          id,
          value,
          parts,
        })),
        biggestFishName: biggestFishName.value,
        biggestFishWeight: biggestFishWeight.value,
      },
    (draft) => {
      const id = competition.value?._id;
      if (draft) saveDraft("weighing", id, draft);
      else removeDraft("weighing", id);
    },
  );
  onScopeDispose(() => {
    // when the session ended they are still there after logging in again
    if (store.logged_in) removeDraft("weighing", competition.value?._id);
  });

  /** Puts the weights typed before a reload back in the form. */
  function restoreDraft() {
    const draft = readDraft(
      "weighing",
      competition.value?._id,
      store.user?._id,
    );
    const boat = signees.value.find((s) => s._id === draft?.boat_id);
    if (!boat || selectedBoat.value) return;
    selectBoat(boat);
    for (const w of weights.value) {
      const typed = draft.weights.find((d) => d.id === w.id);
      if (typed) Object.assign(w, { value: typed.value, parts: typed.parts });
    }
    biggestFishName.value = draft.biggestFishName;
    biggestFishWeight.value = draft.biggestFishWeight;
    toast.success("weighing-page.draft-restored", {
      params: { n: boat.boat_number },
      timeout: 6000,
    });
  }

  // ---- derived ----
  const boatsByNumber = computed(() =>
    [...signees.value].sort((a, b) => a.boat_number - b.boat_number),
  );
  const leaderboard = computed(() => rankByPoints(signees.value));
  const placements = computed(
    () => new Map(leaderboard.value.map((s) => [s.boat_number, s.placement])),
  );
  const stillOnWater = computed(() => signees.value.filter((s) => !s.returned));
  const returned = computed(() => signees.value.filter((s) => s.returned));
  const allReturned = computed(() => stillOnWater.value.length === 0);

  /** Heaviest saved single fish per species name. */
  const biggestByName = computed(() => {
    const best = {};
    for (const f of biggestFishes.value) {
      const w = Number(f.weight) || 0;
      if (!best[f.name] || w > best[f.name].weight) {
        best[f.name] = { weight: w, boat_number: f.boat_number };
      }
    }
    return best;
  });
  // the typed biggest fish beats the current leader of its species
  const isNewBiggest = computed(() => {
    const w = gramsOf(biggestFishWeight.value);
    if (!biggestFishName.value || !w) return false;
    return w > (biggestByName.value[biggestFishName.value]?.weight ?? 0);
  });

  /**
   * Standings of the boats that have come back, with the boat being weighed
   * placed where its typed weights would put it (marked preview: true).
   */
  const liveStandings = computed(() => {
    const current = selectedBoat.value;
    const rows = signees.value
      .filter((s) => s.returned && s._id !== current?._id)
      .map((s) => ({ ...s, preview: false }));
    if (current && totalPoints.value > 0) {
      rows.push({ ...current, total_points: totalPoints.value, preview: true });
    }
    return rankByPoints(rows);
  });

  const totalWeight = computed(() =>
    weights.value.reduce((sum, w) => sum + gramsOf(w.value), 0),
  );
  const totalPoints = computed(() =>
    weights.value.reduce((sum, w) => sum + gramsOf(w.value) * w.multiplier, 0),
  );
  // Where the boat would place with the weights typed in so far
  const previewPlacement = computed(() => {
    const others = leaderboard.value.filter(
      (s) => s._id !== selectedBoat.value?._id,
    );
    const tie = others.find((s) => s.total_points === totalPoints.value);
    if (tie) return tie.placement;
    const index = others.findIndex((s) => totalPoints.value > s.total_points);
    return (index === -1 ? others.length : index) + 1;
  });

  // ---- loading ----
  function emptyWeights(fishes) {
    return fishes.map((fish) => ({
      id: fish.id,
      name: fish.name,
      multiplier: fish.multiplier,
      minsize: fish.minsize,
      value: null,
      parts: [], // part weighings typed for this boat
    }));
  }

  /** Shows what is still waiting for the connection as if saved. */
  function showWaiting() {
    outbox.showSignings(signees.value, competition.value._id);
    for (const item of outbox.items.value) {
      if (item.kind !== "weighing" || item.state !== "waiting") continue;
      const boat = signees.value.find((s) => s._id === item.boat_id);
      if (!boat) continue;
      const fishes = item.weighing.fishes ?? [];
      Object.assign(boat, {
        returned: item.weighing.returned !== false,
        fishes,
        total_points: catchPoints(fishes, competition.value.fishes),
      });
      item.biggest.forEach((fish) => showBiggest({ ...item, ...fish }));
    }
  }

  /** Replaces the boat's earlier biggest fish of the species. */
  function showBiggest(fish) {
    biggestFishes.value = [
      ...biggestFishes.value.filter(
        (f) =>
          !(f.boat_number === fish.boat_number && f.fish_id === fish.fish_id),
      ),
      fish,
    ];
  }

  /**
   * Load the competition, its boats and biggest fishes. `quiet` is the
   * background refresh (other laptops' weighings): the boat being weighed
   * and the weights typed for it stay as they are.
   * @returns {Promise<boolean | void>} false: something was saved during a
   *   quiet load, so what it got is already old
   */
  async function load(competitionId, { quiet = false } = {}) {
    if (!quiet) refreshing.value = true;
    loads.value++;
    const before = writes + outbox.changes.value;
    try {
      const found = await CompetitionService.getById(competitionId);
      const [results, fishes] = await Promise.all([
        ResultService.list({ competition_id: found._id }),
        FishService.list({ competition_id: found._id }),
      ]);
      // a save made meanwhile is newer than what was loaded
      if (quiet && (writes + outbox.changes.value !== before || saving.value))
        return false;
      competition.value = found;
      signees.value = results;
      biggestFishes.value = fishes;
      keepCopy(fishesKey(competitionId), fishes);
      showWaiting();
      // one object shared with the store (also after state changes), so the
      // competition header's boat counts stay live
      found.signees = results;
      store.refreshCompetition(found);
      if (!quiet || !weights.value.length) {
        weights.value = emptyWeights(found.fishes);
      }
      if (selectedBoat.value) {
        // keep weighing the same boat, now its fresh copy
        const fresh = results.find((s) => s._id === selectedBoat.value._id);
        if (fresh) selectedBoat.value = fresh;
        else clear();
      }
    } catch (err) {
      if (quiet) console.error(err.response?.data?.error || err.message);
      else toast.failed(err, "errors.load-failed");
    } finally {
      loads.value--;
      loadingSite.value = false;
      refreshing.value = false;
    }
  }

  /** The rest, when CompetitionLayout has just loaded the boats. */
  async function loadFishes(competition_id) {
    loads.value++;
    const before = writes + outbox.changes.value;
    try {
      const fishes = await FishService.list({ competition_id });
      // one saved meanwhile is newer than these
      if (writes + outbox.changes.value !== before || saving.value) {
        return await load(competition_id, { quiet: true });
      }
      biggestFishes.value = fishes;
      keepCopy(fishesKey(competition_id), fishes);
      showWaiting();
    } catch (err) {
      console.error(err.response?.data?.error || err.message);
    } finally {
      loads.value--;
    }
  }

  /**
   * Start from the copy CompetitionLayout loaded (shown at once), then fetch
   * the biggest fishes, and the boats again unless they were loaded just now.
   */
  function start(competitionId) {
    const loaded = store.competition;
    if (loaded?._id === competitionId && Array.isArray(loaded.signees)) {
      competition.value = loaded;
      signees.value = loaded.signees;
      weights.value = emptyWeights(loaded.fishes);
      loadingSite.value = false;
      showWaiting();
      restoreDraft();
      if (loaded.kept_at) showKeptFishes(competitionId);
      else if (takeLoaded(competitionId)) return loadFishes(competitionId);
      return load(competitionId, { quiet: true });
    }
    return load(competitionId).then(restoreDraft);
  }

  /** Opened without a connection: the biggest fishes as they were with one. */
  async function showKeptFishes(competitionId) {
    const copy = await readCopy(fishesKey(competitionId));
    // the server answered first after all
    if (!copy || !competition.value?.kept_at) return;
    biggestFishes.value = copy.data;
    showWaiting();
  }

  /** Background refresh while the page is open. */
  function refresh() {
    if (!competition.value?._id) return Promise.resolve();
    return load(competition.value._id, { quiet: true });
  }

  // a waiting weighing got through, or didn't: show what is saved now
  watch(outbox.changes, refresh);

  // ---- selecting a boat ----
  function selectBoat(boat) {
    // nothing typed for the previous boat may stay in the form
    clear();
    if (!boat || boat.boat_number === -1) return;
    searched.value = true;
    notification.value = null;
    // always work on the boat object from the list, not a copy
    selectedBoat.value =
      signees.value.find((s) => s.boat_number === boat.boat_number) || null;
    for (const w of weights.value) {
      const caught = selectedBoat.value?.fishes?.find((f) => f.id === w.id);
      w.value = caught ? caught.weights : null;
    }
    openedWith.value = catchState();
  }

  function clear() {
    for (const w of weights.value) {
      w.value = null;
      w.parts = [];
    }
    selectedBoat.value = null;
    biggestFishName.value = null;
    biggestFishWeight.value = null;
    searched.value = false;
  }

  // ---- saving ----
  /** The typed biggest fish, or an empty list. */
  function typedBiggest() {
    const fish = competition.value.fishes.find(
      (cf) => cf.name === biggestFishName.value,
    );
    const weight = gramsOf(biggestFishWeight.value);
    if (!fish || !weight) return [];
    return [
      {
        fish_id: fish.id,
        name: fish.name,
        weight,
      },
    ];
  }

  /**
   * Send a boat's weighing and show the result in the lists. Without a
   * connection it stays waiting, and is shown as if it were saved.
   * @returns {Promise<{ ok?: boolean, queued?: boolean, conflict?: boolean, error?: Error }>}
   */
  async function sendWeighing(boat, weighing, biggest = []) {
    saving.value = true;
    try {
      const { saved, queued, conflict, error } = await outbox.submitWeighing({
        user_id: store.user?._id,
        competition_id: boat.competition_id,
        boat_id: boat._id,
        boat_number: boat.boat_number,
        weighing,
        biggest,
        known: undoWeighing(boat),
      });
      if (error) return { error };
      writes++;
      if (conflict) {
        Object.assign(boat, conflict.theirs);
        return { conflict: true };
      }
      if (queued) {
        showWaiting();
        return { ok: true, queued: true };
      }
      // the server's copy: catch, weigh-in time and points
      Object.assign(boat, saved.result);
      saved.fishes.forEach(showBiggest);
      setStatus(saved.status);
      return { ok: true };
    } finally {
      saving.value = false;
    }
  }

  /** The status the server gave after a weighing. */
  function setStatus(status) {
    if (!status || !competition.value) return;
    competition.value.status = status;
  }

  /**
   * Saves the typed weights (or clears them with reset = true) and empties
   * the form. When the server refuses them they stay in the form and an
   * error toast is shown.
   * @returns {Promise<{ boat: object, previous: object, queued: boolean } | null>}
   *   the saved boat and its weighing before the save, or null on failure
   */
  async function saveCatch({ reset = false, noCatch = false } = {}) {
    const boat = selectedBoat.value;
    if (!boat || saving.value) return null;
    const weighing = reset
      ? { returned: false }
      : { fishes: noCatch ? [] : typedCatch(weights.value) };
    // what to send to put the boat back as it was (undo)
    const previous = undoWeighing(boat);
    // a biggest fish typed in is saved too
    const { error, conflict, queued } = await sendWeighing(
      boat,
      weighing,
      typedBiggest(),
    );
    if (error) {
      toast.error(
        isLockedError(error) ? "lock.refused" : "weighing-page.save-failed",
      );
      // finished on another laptop: show it
      if (isLockedError(error)) refresh();
      return null;
    }
    clear();
    if (conflict) {
      toast.error("weighing-page.conflict", {
        params: { n: boat.boat_number },
      });
      return null;
    }
    notification.value = queued ? null : "notification.updated";
    return { boat, previous, queued: !!queued };
  }

  /**
   * Puts a boat back as it was before a save (the toast's "Undo").
   * @returns {Promise<boolean>} false when it failed, with an error toast
   */
  async function restoreCatch(boat, previous) {
    // the list may have been loaded again since the save
    const current = signees.value.find((s) => s._id === boat._id) ?? boat;
    const { ok, error } = await sendWeighing(current, previous);
    if (error) toast.failed(error, "errors.save-failed");
    return !!ok;
  }

  // The boat came back without fish: returned, no catch
  function returnWithoutCatch() {
    return saveCatch({ noCatch: true });
  }

  // "Set all boats as returned"
  async function markAllReturned() {
    const boats = stillOnWater.value;
    if (!boats.length) return true;
    saving.value = true;
    try {
      await ResultService.updateManyResults(
        boats.map((b) => b._id),
        { $set: { returned: true } },
      );
      writes++;
    } catch (err) {
      toast.failed(err, "errors.save-failed");
      return false;
    } finally {
      saving.value = false;
    }
    boats.forEach((b) => (b.returned = true));
    // the server has placed them and moved the status: fetch both
    await load(competition.value._id, { quiet: true });
    return true;
  }

  return {
    competition,
    signees,
    loadingSite,
    refreshing,
    saving,
    busy,
    notification,
    selectedBoat,
    hasUnsaved,
    searched,
    weights,
    biggestFishName,
    biggestFishWeight,
    biggestFishes,
    biggestByName,
    isNewBiggest,
    liveStandings,
    boatsByNumber,
    leaderboard,
    placements,
    stillOnWater,
    returned,
    allReturned,
    totalWeight,
    totalPoints,
    previewPlacement,
    load,
    start,
    refresh,
    selectBoat,
    returnWithoutCatch,
    clear,
    saveCatch,
    restoreCatch,
    markAllReturned,
    weightCheck,
  };
}
