import { computed, nextTick, ref } from "vue";
import { useI18n } from "vue-i18n";
import CompetitionService from "@/services/CompetitionService";
import ResultService from "@/services/ResultService";
import FishService from "@/services/FishService";
import { useMainStore } from "@/store";
import { useTheme } from "vuetify";
import {
  calculateNormalResults,
  calculateTeamResults,
  rankCatches,
} from "@/utils/results";
import { usePdfSettings } from "@/composables/usePdfSettings";
import { showToast as notify } from "@/composables/useToast";
import { toast } from "@/composables/useToast";
import {
  fishesKey,
  freshOrKept,
  keepCopy,
  readCompetition,
  readCopy,
} from "@/utils/copies";
import { takeLoaded } from "@/utils/loadedCompetition";
import { inPoints, unitOf } from "@/utils/species";

// jsPDF, its fonts and chart.js load only when a PDF is made
const loadPdf = () => import("@/pdf");
const loadLiveCharts = () => import("@/utils/charts");

const NORMAL_HEADERS = [
  { title: "placement", key: "placement" },
  { title: "boat-number", key: "boat_number" },
  { title: "captain-name", key: "captain_name" },
  { title: "temp-captain-name", key: "temp_captain_name" },
  { title: "locality", key: "locality" },
  { title: "points", key: "total_points" },
  {
    title: "results-page.behind",
    unit: "p",
    key: "points_behind",
    align: "end",
  },
];
const CUP_HEADERS = [
  ...NORMAL_HEADERS,
  { title: "cup.normal", unit: "p", key: "cup_points_total" },
];
const TEAM_HEADERS = [
  { title: "placement", key: "placement" },
  { title: "team", key: "name" },
  { title: "member", number: 1, key: "captain_name_1" },
  { title: "member", number: 2, key: "captain_name_2" },
  { title: "member", number: 3, key: "captain_name_3" },
  { title: "points", key: "total_points" },
];
const SIGNEE_HEADERS = [
  { title: "boat-number", key: "boat_number" },
  { title: "captain-name", key: "captain_name" },
  { title: "temp-captain-name", key: "temp_captain_name" },
  { title: "locality", key: "locality" },
  { title: "starting-place", key: "starting_place" },
];

/**
 * Loads one competition with its signees and catches, and calculates every
 * results table, chart and PDF export shown on the Results/PublicResults pages.
 */
export function useCompetitionResults({ publicOnly = false } = {}) {
  const store = useMainStore();
  const { t } = useI18n();
  const theme = useTheme();

  const loading = ref(false);
  const lastUpdated = ref(null); // when the results were last loaded
  const notFound = ref(false); // or not public
  const competition = ref(null);
  const signees = ref([]);
  const hasGottenFishCount = ref(0);
  const tab = ref("normal-competition");

  // select options: fish names plus "all"/"winners"
  const fish_names = ref([]);
  const fish_amount_names = ref([]);
  const table_fish_names = ref([]); // only fish names

  // normal competition
  const normal_options = ["fishes", "points", "signees-signed"];
  const selected_normal = ref("fishes");
  const normal_points = ref([]);
  const normal_weights = ref([]);
  const results = ref([]);
  const headers = ref([]);
  const weight_headers = ref([]);
  const signee_headers = ref([]);

  // team competition
  const team_results = ref([]);
  const team_headers = TEAM_HEADERS;
  const isTeamCompetition = computed(
    () => !!competition.value?.isTeamCompetition,
  );

  // biggest fishes / biggest amounts
  const biggest_fishes = ref([]);
  const biggest_fishes_results = ref([]);
  const biggest_fishes_headers = ref([]);
  const selected_biggest_fish = ref(null);
  const biggest_amounts = ref([]); // each boat's catch per species
  const biggest_amounts_results = ref([]);
  const biggest_amounts_headers = ref([]);
  const selected_biggest_amount = ref(null);

  // notifications

  const hasResults = computed(
    () =>
      normal_points.value.length > 0 ||
      team_results.value.length > 0 ||
      biggest_fishes_results.value.length > 0 ||
      biggest_amounts_results.value.length > 0,
  );

  function resetFishLists(fishes) {
    table_fish_names.value = fishes.map((fish) => fish.name);
    fish_names.value = [
      "all",
      ...fishes.filter((fish) => !inPoints(fish)).map((fish) => fish.name),
      "winners",
    ];
    fish_amount_names.value = [...fish_names.value];
    weight_headers.value = [
      { title: "placement", key: "placement" },
      { title: "boat-number", key: "boat_number" },
      { title: "captain-name", key: "captain_name" },
      ...fishes.map((fish) => ({
        title: fish.name,
        unit: unitOf(fish),
        key: String(fish.id),
      })),
      { title: "points", key: "total_points" },
    ];
  }

  // Adds up the catch of every species. The points are the server's.
  function processResults(rawResults) {
    const comp = competition.value;
    comp.total_weights = 0;
    hasGottenFishCount.value = 0;
    const amounts = [];

    for (const result of rawResults) {
      for (const fish of comp.fishes) {
        const found = result.fishes.find((rf) => rf.id === fish.id);
        if (found) {
          fish.weights += found.weights;
          if (!inPoints(fish)) comp.total_weights += found.weights;
          if (found.weights > 0 && !inPoints(fish)) {
            amounts.push({
              name: fish.name,
              boat_number: result.boat_number,
              captain_name: result.captain_name,
              weight: found.weights,
            });
          }
        } else {
          // "-" placeholder so every PDF row has a cell for every fish
          result.fishes.push({ id: fish.id, name: fish.name, weights: "-" });
        }
      }
      if (result.total_points > 0) hasGottenFishCount.value++;
    }
    biggest_amounts.value = amounts;
    signees.value = rawResults;
  }

  /**
   * @param {{ opening?: boolean, known?: string }} options opening: the page
   *   opens, and CompetitionLayout may have loaded the boats already; known:
   *   the version on the page
   * @returns {Promise<object | null>} null: it is still the known one
   */
  async function fetchResults(competitionId, visibility, { opening, known }) {
    const loaded = opening && !publicOnly ? takeLoaded(competitionId) : null;
    const { signees: boats, ...found } =
      loaded ?? (await CompetitionService.getById(competitionId, visibility));
    if (known && known === found.live_version) return null;
    const query = { competition_id: found._id, ...visibility };
    const [rawResults, fishes] = await Promise.all([
      boats ?? ResultService.list(query),
      FishService.list(query),
    ]);
    if (!publicOnly) keepCopy(fishesKey(competitionId), fishes);
    return { found, rawResults, fishes };
  }

  /** The same from this device, when the server doesn't answer. */
  async function readKept(competitionId) {
    const found = await readCompetition(competitionId);
    if (!found) return null;
    const fishes = await readCopy(fishesKey(competitionId));
    return { found, rawResults: found.signees, fishes: fishes?.data ?? [] };
  }

  // quiet: an automatic refresh. No loading bars, and if it fails the
  // results already on screen stay there. opening: see fetchResults.
  async function load(competitionId, { quiet = false, opening = false } = {}) {
    if (!competitionId) return;
    if (!quiet) {
      loading.value = true;
      notFound.value = false;
    }
    // a copy kept on this device is always loaded again
    const known =
      quiet && !competition.value?.kept_at
        ? competition.value?.live_version
        : undefined;
    try {
      // Logged-out visitors may only read public competitions
      const visibility = publicOnly ? { isPublic: true } : {};
      const request = () =>
        fetchResults(competitionId, visibility, { opening, known });
      const fetched =
        quiet || publicOnly
          ? await request()
          : await freshOrKept(request, () => readKept(competitionId));
      if (!fetched) {
        lastUpdated.value = new Date();
        return;
      }
      const { found, rawResults, fishes } = fetched;
      // everything fetched: only now replace what is on screen
      competition.value = found;
      found.fishes.forEach((fish) => (fish.weights = 0));
      resetFishLists(found.fishes);
      // the other pages (and the copy on this device) keep the saved boats
      processResults(structuredClone(rawResults));
      biggest_fishes.value = fishes;

      signee_headers.value = found.isTeamCompetition
        ? [...SIGNEE_HEADERS, { title: "team", key: "team" }]
        : [...SIGNEE_HEADERS];

      calculateAll();
      // a public visitor's page must not change the organizer's current competition
      // (the same object, so the header and publish menu stay in step)
      if (!publicOnly) {
        if (store.competition?._id === found._id) {
          Object.assign(store.competition, found, {
            signees: rawResults,
            kept_at: found.kept_at,
          });
          competition.value = store.competition;
        } else {
          store.refreshCompetition({ ...found, signees: rawResults });
        }
      }

      lastUpdated.value = new Date();
    } catch (err) {
      if (quiet) {
        console.error(err.response?.data?.error || err.message);
        return;
      }
      // the public page tells about it instead of the results
      notFound.value = publicOnly && [400, 404].includes(err.response?.status);
      if (!notFound.value) toast.failed(err, "errors.load-failed");
      competition.value = null;
      signees.value = [];
      biggest_fishes.value = [];
      biggest_amounts.value = [];
    } finally {
      if (!quiet) loading.value = false;
    }
  }

  function clear() {
    competition.value = null;
    signees.value = [];
    normal_points.value = [];
    normal_weights.value = [];
    results.value = [];
    team_results.value = [];
    biggest_fishes.value = [];
    biggest_fishes_results.value = [];
    biggest_amounts.value = [];
    biggest_amounts_results.value = [];
    tab.value = "normal-competition";
  }

  function calculateAll() {
    const calculated = calculateNormalResults(competition.value, signees.value);
    signees.value = calculated.signees.sort(
      (a, b) => a.boat_number - b.boat_number,
    );
    normal_points.value = calculated.normal_points;
    normal_weights.value = calculated.normal_weights;
    team_results.value = isTeamCompetition.value
      ? calculateTeamResults(signees.value)
      : [];
    switchNormalResults();
    switchBiggestFishes();
    switchBiggestAmounts();
  }

  // Table contents for the "normal competition" select
  function switchNormalResults() {
    if (!selected_normal.value) selected_normal.value = "fishes";
    if (selected_normal.value === "points") {
      results.value = normal_points.value;
      headers.value = competition.value.isCupCompetition
        ? CUP_HEADERS
        : NORMAL_HEADERS;
    } else if (selected_normal.value === "fishes") {
      results.value = normal_weights.value;
      headers.value = weight_headers.value;
    } else {
      results.value = signees.value;
      headers.value = signee_headers.value;
    }
  }

  function switchBiggestFishes() {
    const r = rankCatches(
      biggest_fishes.value,
      selected_biggest_fish.value,
      table_fish_names.value,
    );
    selected_biggest_fish.value = r.selected_fish;
    biggest_fishes_headers.value = r.header;
    biggest_fishes_results.value = r.results;
  }

  function switchBiggestAmounts() {
    const r = rankCatches(
      biggest_amounts.value,
      selected_biggest_amount.value,
      table_fish_names.value,
    );
    selected_biggest_amount.value = r.selected_fish;
    biggest_amounts_headers.value = r.header;
    biggest_amounts_results.value = r.results;
  }

  // "all"/"winners" are translation keys, fish names are shown as is
  const optionLabel = (item) =>
    item === "all" || item === "winners" ? t(item) : item;

  // ---- PDF ----
  const { isLandscape, inkSaver } = usePdfSettings();
  const orientation = () => (isLandscape.value ? "landscape" : "portrait");
  const makingPdf = ref(false);
  // the statistics are drawn out of sight while a PDF needs their charts
  const drawCharts = ref(false);

  async function restoreCharts() {
    const { applyChartThemeColors, setChartsResponsive } =
      await loadLiveCharts();
    applyChartThemeColors(theme.current.value.dark);
    setChartsResponsive();
  }

  /** Draw the statistics' charts and wait until they are there. */
  async function chartsReady() {
    drawCharts.value = true;
    await nextTick();
    // the statistics and chart.js load on demand, so the first time can
    // take a moment
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      const species = document.getElementById("species_chart");
      const topBoats = document.getElementById("top_boats_chart");
      if (species && topBoats) break;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    // One more paint so Chart.js finishes its first layout
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  }

  /** One PDF at a time; `charts`: it has the statistics in it. */
  async function makePdf(make, { charts = false } = {}) {
    if (makingPdf.value) return;
    makingPdf.value = true;
    try {
      const pdf = await loadPdf();
      if (charts) await chartsReady();
      const { chartsLoaded = true } = (await make(pdf)) ?? {};
      if (!chartsLoaded) notify("errors.charts-missing", { type: "error" });
    } catch (err) {
      console.error(err);
      notify("errors.pdf-failed", { type: "error" });
    } finally {
      if (charts) await restoreCharts();
      drawCharts.value = false;
      makingPdf.value = false;
    }
  }

  const statsPdf = () =>
    makePdf(
      ({ saveStatsAsPDF }) =>
        saveStatsAsPDF(
          orientation(),
          competition.value,
          signees.value,
          hasGottenFishCount.value,
        ),
      { charts: true },
    );

  /** The table on screen, as it is chosen there. */
  function tablePdf(table) {
    const titles = {
      "#normal-table": () =>
        `${t("normal-results")} (${t(selected_normal.value)})`,
      "#team-table": () => t("team-results"),
      "#biggest-fishes-table": () =>
        `${t("biggest-fishes")} (${optionLabel(selected_biggest_fish.value)})`,
      "#biggest-amounts-table": () =>
        `${t("biggest-amounts")} (${optionLabel(selected_biggest_amount.value)})`,
    };
    return makePdf(({ saveAsPDF }) =>
      saveAsPDF(
        titles[table](),
        table,
        orientation(),
        competition.value,
        signees.value,
        selected_normal.value,
        selected_biggest_fish.value,
        selected_biggest_amount.value,
        normal_points.value,
        normal_weights.value,
        biggest_fishes_results.value,
        biggest_amounts_results.value,
        team_results.value,
      ),
    );
  }

  /** Every table and the statistics in one PDF. */
  function allPdf() {
    const charts = hasGottenFishCount.value > 0;
    return makePdf(
      ({ saveAllAsPDF }) =>
        saveAllAsPDF(orientation(), {
          competition: competition.value,
          signees: signees.value,
          hasGottenFishCount: hasGottenFishCount.value,
          biggest_fishes: biggest_fishes.value,
          biggest_amounts: biggest_amounts.value,
          normal_points: normal_points.value,
          normal_weights: normal_weights.value,
          team_results: team_results.value,
          stats: charts,
        }),
      { charts },
    );
  }

  return {
    // state
    loading,
    notFound,
    competition,
    signees,
    hasGottenFishCount,
    tab,
    hasResults,
    isTeamCompetition,
    fish_names,
    fish_amount_names,
    table_fish_names,
    normal_options,
    selected_normal,
    normal_points,
    normal_weights,
    results,
    headers,
    team_results,
    team_headers,
    biggest_fishes,
    biggest_fishes_results,
    biggest_fishes_headers,
    selected_biggest_fish,
    biggest_amounts_results,
    biggest_amounts_headers,
    selected_biggest_amount,
    isLandscape,
    inkSaver,
    makingPdf,
    drawCharts,
    lastUpdated,
    // actions
    load,
    clear,
    notify,
    switchNormalResults,
    switchBiggestFishes,
    switchBiggestAmounts,
    optionLabel,
    statsPdf,
    tablePdf,
    allPdf,
  };
}
