// Data side of the dashboard: the user's competitions and cups, today's
// competition with its boats, and opening a competition or cup.
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import { useMainStore } from "@/store";
import CompetitionService from "@/services/CompetitionService";
import CupService from "@/services/CupService";
import ResultService from "@/services/ResultService";
import {
  nextCompetition,
  pickTodaysCompetition,
} from "@/utils/competitionStatus";
import { newestCupsFirst } from "@/utils/competition";
import { competitionPath } from "@/utils/routes";
import {
  freshOrKept,
  keepCopy,
  readCompetition,
  readCopy,
} from "@/utils/copies";

const COPY = "dashboard";

export function useDashboard() {
  const store = useMainStore();
  const router = useRouter();

  const loading = ref(false);
  const savingCup = ref(false);
  const error = ref(null);
  const competitions = ref([]);
  const cups = ref([]);
  const todaySignees = ref(null);
  // no connection: when the lists on the page were loaded
  const keptAt = ref(null);

  const today = computed(() => pickTodaysCompetition(competitions.value));
  const upcoming = computed(() => nextCompetition(competitions.value));

  /**
   * Competitions per cup: { total, finished } by cup id. Tests count only
   * in test cups.
   */
  const cupProgress = computed(() => {
    const progress = {};
    const testCups = new Set(
      cups.value.filter((c) => c.isTest).map((c) => c._id),
    );
    for (const c of competitions.value) {
      if (!c.isCupCompetition || !c.cup_id) continue;
      if (c.isTest && !testCups.has(c.cup_id)) continue;
      const entry = (progress[c.cup_id] ??= { total: 0, finished: 0 });
      entry.total += 1;
      if (c.status === "final") entry.finished += 1;
    }
    return progress;
  });

  async function fetchLists() {
    const [comps, cupList] = await Promise.all([
      CompetitionService.list({ user_id: store.user?._id }),
      CupService.list({ user_id: store.user?._id }),
    ]);
    const data = { comps, cupList };
    keepCopy(COPY, data);
    return { data, at: null };
  }

  /** Today's boats, for its card. */
  async function boatsOf(competition, kept) {
    if (!kept) return ResultService.list({ competition_id: competition._id });
    return (await readCompetition(competition._id))?.signees ?? null;
  }

  /** Shows a copy from this device when the server doesn't answer. */
  async function load() {
    loading.value = true;
    error.value = null;
    try {
      await show(await freshOrKept(fetchLists, () => readCopy(COPY)));
    } catch (err) {
      console.error(err);
      error.value = err.response?.data?.error || "errors.something-wrong";
    } finally {
      loading.value = false;
    }
  }

  /** The copy is on the page: try again, without the page noticing. */
  async function reconnect() {
    try {
      await show(await fetchLists());
    } catch (err) {
      console.error(err.response?.data?.error || err.message);
    }
  }

  async function show({ data, at }) {
    const { comps, cupList } = data;
    keptAt.value = at;
    competitions.value = comps
      .map((c) => ({
        ...c,
        start_date: new Date(c.start_date),
        end_date: new Date(c.end_date),
      }))
      .sort((a, b) => b.start_date - a.start_date);
    cups.value = newestCupsFirst(cupList);
    if (today.value) todaySignees.value = await boatsOf(today.value, !!at);
  }

  function openCompetition(competition) {
    router.push(competitionPath(competition._id));
  }

  /**
   * @param form { name, year, limit, isTest } where limit is the number of
   *   counted competitions, or null for all of them
   */
  async function createCup(form) {
    savingCup.value = true;
    try {
      const created = await CupService.createFromForm(form);
      cups.value = newestCupsFirst([created, ...cups.value]);
      return created;
    } catch (err) {
      console.error(err);
      error.value = err.response?.data?.error || "errors.in-saving";
      return null;
    } finally {
      savingCup.value = false;
    }
  }

  return {
    loading,
    savingCup,
    error,
    competitions,
    cups,
    today,
    upcoming,
    todaySignees,
    keptAt,
    cupProgress,
    load,
    reconnect,
    openCompetition,
    createCup,
  };
}
