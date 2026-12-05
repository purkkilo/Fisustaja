import { computed, ref } from "vue";
import CompetitionService from "@/services/CompetitionService";
import ResultService from "@/services/ResultService";
import FishService from "@/services/FishService";
import { useMainStore } from "@/store";
import {
  biggestBySpecies,
  latestWeighed,
  newlyWeighed,
  screenCounts,
  screenLeaderboard,
  weighedIds,
} from "@/utils/bigScreen";

/**
 * Data of the big screen. The organizer's own competition loads with their
 * login; on a device without one (a TV at the venue) a public competition
 * works too.
 */
export function useBigScreen() {
  const store = useMainStore();

  const competition = ref(null);
  const results = ref([]);
  const fishes = ref([]);
  const loading = ref(false);
  const error = ref("");
  const lastUpdated = ref(null);
  const fresh = ref(new Set()); // boats weighed since the last refresh
  let previous = null;

  async function fetchCompetition(id) {
    if (store.logged_in) {
      try {
        return { found: await CompetitionService.getById(id), visibility: {} };
      } catch (err) {
        // someone else's competition: try it as a public one
        if (![403, 404].includes(err.response?.status)) throw err;
      }
    }
    const visibility = { isPublic: true };
    return {
      found: await CompetitionService.getById(id, visibility),
      visibility,
    };
  }

  /** quiet: a background refresh (no spinner, the old data stays on error) */
  async function load(id, { quiet = false } = {}) {
    if (!quiet) loading.value = true;
    try {
      const { found, visibility } = await fetchCompetition(id);
      const query = { competition_id: found._id, ...visibility };
      const [resultList, fishList] = await Promise.all([
        ResultService.list(query),
        FishService.list(query),
      ]);
      fresh.value = newlyWeighed(previous, resultList);
      previous = weighedIds(resultList);
      competition.value = found;
      results.value = resultList;
      fishes.value = fishList;
      lastUpdated.value = new Date();
      error.value = "";
    } catch (err) {
      console.error(err.response?.data?.error || err.message);
      if (quiet && competition.value) return;
      const status = err.response?.status;
      error.value =
        status === 404 || status === 400 || status === 401
          ? "screen.not-found"
          : "errors.load-failed";
    } finally {
      loading.value = false;
    }
  }

  const counts = computed(() => screenCounts(results.value));
  const leaderboard = computed(() => screenLeaderboard(results.value));
  const latest = computed(() => latestWeighed(results.value));
  const biggest = computed(() =>
    biggestBySpecies(fishes.value, competition.value?.fishes ?? []),
  );

  return {
    competition,
    results,
    fishes,
    loading,
    error,
    lastUpdated,
    fresh,
    counts,
    leaderboard,
    latest,
    biggest,
    load,
  };
}
