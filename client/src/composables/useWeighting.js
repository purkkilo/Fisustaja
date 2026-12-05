import { computed, ref } from "vue";
import CompetitionService from "@/services/CompetitionService";
import ResultService from "@/services/ResultService";
import FishService from "@/services/FishService";
import { useMainStore } from "@/store";
import { rankByPoints } from "@/utils/results";
import { catchChanges, weighingState } from "@/utils/weighing";
import { toast } from "@/composables/useToast";

/**
 * State and actions of the weighing page: the competition's boats, the boat
 * being weighed, its catch per fish species and the biggest single fish.
 */
export function useWeighting() {
  const store = useMainStore();

  const competition = ref(null);
  const signees = ref([]);
  const loadingSite = ref(true); // first load
  const refreshing = ref(false);
  const saving = ref(false);
  const savingFish = ref(false);
  const notification = ref(null); // translation key of the last success message
  // bumped by every save, so a refresh that started before it is dropped
  let writes = 0;

  // the boat being weighed and the weights typed in for it
  const selectedBoat = ref(null);
  const searched = ref(false);
  const weights = ref([]); // [{ id, name, multiplier, value }]

  // biggest single fish of the boat
  const biggestFishName = ref(null);
  const biggestFishWeight = ref(null);
  // biggest single fishes saved so far in this competition
  const biggestFishes = ref([]);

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
    const w = parseInt(biggestFishWeight.value) || 0;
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
    weights.value.reduce((sum, w) => sum + (parseInt(w.value) || 0), 0),
  );
  const totalPoints = computed(() =>
    weights.value.reduce(
      (sum, w) => sum + (parseInt(w.value) || 0) * w.multiplier,
      0,
    ),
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

  function pointsOf(signee) {
    return signee.fishes.reduce((sum, f) => {
      const fish = competition.value.fishes.find((cf) => cf.id === f.id);
      return sum + (fish ? f.weights * fish.multiplier : 0);
    }, 0);
  }

  // ---- loading ----
  function emptyWeights(fishes) {
    return fishes.map((fish) => ({
      id: fish.id,
      name: fish.name,
      multiplier: fish.multiplier,
      minsize: fish.minsize,
      value: null,
    }));
  }

  /**
   * Load the competition, its boats and biggest fishes. `quiet` is the
   * background refresh (other laptops' weighings): the boat being weighed
   * and the weights typed for it stay as they are.
   */
  async function load(competitionId, { quiet = false } = {}) {
    if (!quiet) refreshing.value = true;
    const writesBefore = writes;
    try {
      const found = await CompetitionService.getById(competitionId);
      const [results, fishes] = await Promise.all([
        ResultService.list({ competition_id: found._id }),
        FishService.list({ competition_id: found._id }),
      ]);
      // a save made meanwhile is newer than what was loaded
      if (quiet && (writes !== writesBefore || saving.value)) return;
      competition.value = found;
      for (const s of results) s.total_points = pointsOf(s);
      signees.value = results;
      // one object shared with the store (also after state changes), so the
      // competition header's boat counts stay live
      found.signees = results;
      store.refreshCompetition(found);
      biggestFishes.value = fishes;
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
      loadingSite.value = false;
      refreshing.value = false;
    }
  }

  /**
   * Start from the copy CompetitionLayout loaded (shown at once), then
   * fetch the biggest fishes and a fresh boat list in the background.
   */
  function start(competitionId) {
    const loaded = store.competition;
    if (loaded?._id === competitionId && Array.isArray(loaded.signees)) {
      competition.value = loaded;
      for (const s of loaded.signees) s.total_points = pointsOf(s);
      signees.value = loaded.signees;
      weights.value = emptyWeights(loaded.fishes);
      loadingSite.value = false;
      return load(competitionId, { quiet: true });
    }
    return load(competitionId);
  }

  /** Background refresh while the page is open. */
  function refresh() {
    if (!competition.value?._id || saving.value || savingFish.value) {
      return Promise.resolve();
    }
    return load(competition.value._id, { quiet: true });
  }

  // ---- selecting a boat ----
  function selectBoat(boat) {
    if (!boat || boat.boat_number === -1) {
      clear();
      return;
    }
    searched.value = true;
    notification.value = null;
    // always work on the boat object from the list, not a copy
    selectedBoat.value =
      signees.value.find((s) => s.boat_number === boat.boat_number) || null;
    for (const w of weights.value) {
      const caught = selectedBoat.value?.fishes.find((f) => f.id === w.id);
      w.value = caught ? caught.weights : null;
    }
  }

  function clear() {
    for (const w of weights.value) w.value = null;
    selectedBoat.value = null;
    biggestFishName.value = null;
    biggestFishWeight.value = null;
    searched.value = false;
  }

  // ---- saving ----
  async function saveBiggestFish() {
    const boat = selectedBoat.value;
    if (!biggestFishName.value || !boat || !biggestFishWeight.value)
      return false;
    const compFish = competition.value.fishes.find(
      (cf) => cf.name === biggestFishName.value,
    );
    savingFish.value = true;
    try {
      const existing = await FishService.list({
        boat_number: boat.boat_number,
        competition_id: boat.competition_id,
        fish_id: compFish.id,
      });
      if (existing.length) {
        await FishService.updateFish(existing[0]._id, {
          ...existing[0],
          weight: biggestFishWeight.value,
        });
      } else {
        await FishService.insertFishes([
          {
            fish_id: compFish.id,
            boat_number: boat.boat_number,
            captain_name: boat.captain_name,
            name: biggestFishName.value,
            weight: biggestFishWeight.value,
            competition_id: boat.competition_id,
            cup_id: boat.cup_id,
          },
        ]);
      }
      writes++;
      notification.value = "notification.updated";
      biggestFishes.value = [
        ...biggestFishes.value.filter(
          (f) =>
            !(f.boat_number === boat.boat_number && f.fish_id === compFish.id),
        ),
        {
          fish_id: compFish.id,
          name: compFish.name,
          boat_number: boat.boat_number,
          weight: biggestFishWeight.value,
        },
      ];
      biggestFishName.value = null;
      biggestFishWeight.value = null;
      return true;
    } catch (err) {
      toast.failed(err, "errors.save-failed");
      return false;
    } finally {
      savingFish.value = false;
    }
  }

  /** Moves the competition to weighing / all in, as the boats come back. */
  async function syncState() {
    const state = weighingState(competition.value, signees.value);
    if (!state) return;
    try {
      await CompetitionService.updateValues(competition.value._id, {
        $set: { state },
      });
      competition.value.state = state;
      store.refreshCompetition(competition.value);
    } catch (err) {
      toast.failed(err, "errors.save-failed");
    }
  }

  /**
   * Saves the typed weights (or clears them with reset = true). The boat is
   * changed only after the server has saved it; on failure the typed
   * weights stay in the form and an error toast is shown.
   * @returns {Promise<{ boat: object, previous: object } | null>} the saved
   *   boat and its fields before the save, or null on failure
   */
  async function saveCatch({ reset = false, noCatch = false } = {}) {
    const boat = selectedBoat.value;
    if (!boat || saving.value) return null;
    // a biggest fish typed in but not saved yet is saved too
    if (biggestFishName.value && biggestFishWeight.value) {
      if (!(await saveBiggestFish())) return null;
    }

    const changes = catchChanges(boat, noCatch ? [] : weights.value, {
      reset,
    });
    const previous = {
      returned: boat.returned,
      fishes: boat.fishes,
      weighed_at: boat.weighed_at ?? null,
    };
    saving.value = true;
    try {
      await ResultService.updateValues(boat._id, { $set: changes });
      writes++;
    } catch (err) {
      console.error(err.response?.data?.error || err.message);
      toast.error("weighing-page.save-failed");
      return null;
    } finally {
      saving.value = false;
    }
    Object.assign(boat, changes);
    boat.total_points = pointsOf(boat);
    clear();
    notification.value = "notification.updated";
    await syncState();
    return { boat, previous };
  }

  function selectBoatByNumber(number) {
    const boat = signees.value.find(
      (s) => Number(s.boat_number) === Number(number),
    );
    if (boat) selectBoat(boat);
    return !!boat;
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
    await syncState();
    return true;
  }

  return {
    competition,
    signees,
    loadingSite,
    refreshing,
    saving,
    savingFish,
    notification,
    selectedBoat,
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
    selectBoatByNumber,
    returnWithoutCatch,
    clear,
    saveBiggestFish,
    saveCatch,
    markAllReturned,
  };
}
