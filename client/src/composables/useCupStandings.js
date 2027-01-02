import { ref } from "vue";
import CupService from "@/services/CupService";
import CompetitionService from "@/services/CompetitionService";
import ResultService from "@/services/ResultService";
import FishService from "@/services/FishService";
import { useMainStore } from "@/store";
import { calculateCupStandings, cupHeaders } from "@/utils/cupResults";
import { sortBy } from "@/utils/format";
import { inPoints } from "@/utils/species";
import { showToast as notify } from "@/composables/useToast";
import { toast } from "@/composables/useToast";

/**
 * Loads a cup with its competitions, results and catches, and calculates the
 * cup standings. Shared by the cup overview (admin) and public cups pages.
 * @param publicOnly only count public competitions
 */
export function useCupStandings({ publicOnly = false } = {}) {
  const store = useMainStore();

  const loading = ref(false);
  const cup = ref(null);
  const notShared = ref(false);
  const notFound = ref(false); // or not public
  // every competition of the cup, by date; tests only in a test cup
  const allCompetitions = ref([]);
  const testCompetitions = ref([]); // the tests in a real cup: not counted
  const competitions = ref([]); // the ones counted in the standings
  const allResults = ref([]); // results (signees) of all competitions
  const signees = ref([]); // the cup's signee list, by boat number
  const biggestFishes = ref([]);
  const biggestAmounts = ref([]);

  const standings = ref([]);
  const headers = ref([]);
  const isResults = ref(false);
  const selectNumbers = ref([]);
  const selectedCompetitions = ref(0);
  const showUnfinishedCompetitions = ref(false);
  const headerLabel = ref("locality");
  // boats in the competitions but not on the cup's list: "(5) - Name"
  const missingBoats = ref([]);

  async function load(cupOrId) {
    loading.value = true;
    notFound.value = false;
    try {
      const found =
        typeof cupOrId === "string"
          ? await CupService.getById(
              cupOrId,
              publicOnly ? { isPublic: true } : {},
            )
          : cupOrId;
      if (!publicOnly && !found.role) {
        // readable through one of its competitions, but not shared itself
        cup.value = null;
        notShared.value = true;
        return;
      }
      notShared.value = false;
      cup.value = found;
      // the sidebar links to this cup's own page: not for someone else's cup
      if (store.canManage(found)) store.refreshCup(found);

      const query = {
        cup_id: found._id,
        ...(publicOnly ? { isPublic: true } : {}),
      };
      const [comps, fishes, results] = await Promise.all([
        CompetitionService.list(query),
        FishService.list(query),
        ResultService.list(query),
      ]);
      const byDate = comps
        .map((c) => ({
          ...c,
          start_date: new Date(c.start_date),
          end_date: new Date(c.end_date),
        }))
        .sort((a, b) => a.start_date - b.start_date);
      const isExtra = (c) => !!c.isTest && !found.isTest;
      testCompetitions.value = byDate.filter(isExtra);
      allCompetitions.value = byDate
        .filter((c) => !isExtra(c))
        .map((c, i) => ({ ...c, key_name: i + 1 }));
      const ids = new Set(allCompetitions.value.map((c) => c._id));
      const counts = (item) => ids.has(item.competition_id);
      biggestFishes.value = fishes
        .filter(counts)
        .sort((a, b) => b.weight - a.weight);
      allResults.value = results.filter(counts);
      biggestAmounts.value = collectAmounts(allResults.value);
      setCompetitionData();
    } catch (err) {
      cup.value = null;
      // the public page tells about it instead of the standings
      notFound.value = publicOnly && [400, 404].includes(err.response?.status);
      if (!notFound.value) toast.failed(err, "errors.load-failed");
    } finally {
      loading.value = false;
    }
  }

  // Every catch of every boat per fish species, biggest first
  function collectAmounts(results) {
    const amounts = [];
    for (const r of results) {
      const comp = allCompetitions.value.find(
        (c) => c._id === r.competition_id,
      );
      for (const f of r.fishes || []) {
        const fish = comp?.fishes.find((cf) => cf.id === f.id);
        if (!fish || inPoints(fish)) continue;
        amounts.push({
          id: fish.id,
          competition_id: comp._id,
          competition_name: comp.name,
          boat_number: r.boat_number,
          captain_name: r.captain_name,
          name: fish.name,
          weight: f.weights,
        });
      }
    }
    return amounts.sort((a, b) => b.weight - a.weight);
  }

  // Which competitions count, and how many of them (cup setting)
  function setCompetitionData() {
    signees.value = [...(cup.value.signees || [])].sort(
      sortBy("boat_number", true),
    );
    competitions.value = showUnfinishedCompetitions.value
      ? [...allCompetitions.value]
      : allCompetitions.value.filter((c) => c.status === "final");
    selectNumbers.value = competitions.value.map((_, i) => i + 1);
    const limit = cup.value.meaningful_competitions;
    selectedCompetitions.value =
      limit > 0
        ? Math.min(limit, competitions.value.length)
        : competitions.value.length;
    recalculate();
  }

  function recalculate(limit = selectedCompetitions.value) {
    selectedCompetitions.value = limit;
    const result = calculateCupStandings(
      competitions.value,
      allResults.value,
      signees.value,
      limit,
    );
    standings.value = result.standings;
    isResults.value = result.standings.length > 0;
    headers.value = cupHeaders(competitions.value, headerLabel.value);
    missingBoats.value = result.missing;
  }

  function setHeaderLabel(label) {
    headerLabel.value = label;
    headers.value = cupHeaders(competitions.value, label);
  }

  function setShowUnfinished(show) {
    showUnfinishedCompetitions.value = show;
    setCompetitionData();
  }

  // jsPDF and its fonts load only when a PDF is made
  async function saveStandingsPdf({ isLandscape, showCounted }) {
    const { saveCupStandingsPdf } = await import("@/pdf");
    await saveCupStandingsPdf({
      cup: cup.value,
      competitions: competitions.value,
      headers: headers.value,
      standings: standings.value,
      counted: selectedCompetitions.value,
      showUnfinished: showUnfinishedCompetitions.value,
      showCounted,
      isLandscape,
    });
  }

  async function saveBoatsPdf({ isLandscape }) {
    const { saveCupBoatsPdf } = await import("@/pdf");
    await saveCupBoatsPdf({
      cup: cup.value,
      competitions: competitions.value,
      boats: signees.value,
      isLandscape,
    });
  }

  function clear() {
    cup.value = null;
    allCompetitions.value = [];
    testCompetitions.value = [];
    competitions.value = [];
    standings.value = [];
    missingBoats.value = [];
  }

  return {
    loading,
    cup,
    notShared,
    notFound,
    allCompetitions,
    testCompetitions,
    competitions,
    allResults,
    signees,
    biggestFishes,
    biggestAmounts,
    standings,
    missingBoats,
    headers,
    isResults,
    selectNumbers,
    selectedCompetitions,
    showUnfinishedCompetitions,
    notify,
    load,
    setCompetitionData,
    recalculate,
    setHeaderLabel,
    setShowUnfinished,
    saveStandingsPdf,
    saveBoatsPdf,
    clear,
  };
}
