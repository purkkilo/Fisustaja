import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import CompetitionService from "@/services/CompetitionService";
import CupService from "@/services/CupService";
import { useMainStore } from "@/store";
import { getRandomColors } from "@/utils/colors";
import {
  combineDateTime,
  competitionFieldErrors,
  cupFields,
  latestCompetition,
  newestCupsFirst,
  settingsFrom,
} from "@/utils/competition";
import { isOrganizer } from "@/utils/roles";
import { toast } from "@/composables/useToast";
import constants from "@/data/constants";

const copy = (value) => JSON.parse(JSON.stringify(value));

/**
 * The "create competition" wizard: basic info -> fish species ->
 * multipliers and minimum sizes -> summary. Each step is validated and then
 * locked; "modify" unlocks it again.
 */
export function useCompetitionForm() {
  const { t } = useI18n();
  const store = useMainStore();

  const tab = ref("basic-info");
  const errors = ref([]);
  const loading = ref(false);
  const saving = ref(false);

  // which steps are validated (and locked)
  const locked = ref({ basic: false, species: false, specs: false });

  // ---- step 1: basic info ----
  const name = ref(null);
  const locality = ref(null);
  const isCupCompetition = ref(true);
  const isTeamCompetition = ref(false);
  const isTest = ref(false);
  const cups = ref([]);
  const cup = ref(null);
  const inTestCup = computed(
    () => isCupCompetition.value && !!cup.value?.isTest,
  );
  const participationPoints = ref(5);
  const pointsMultiplier = ref(1);
  const placementPoints = ref(copy(constants.placement_points));
  const startDate = ref(new Date());
  const endDate = ref(new Date());
  const startTime = ref(null);
  const endTime = ref(null);
  const basicInfo = ref(null); // what will be saved, built when step 1 is validated

  // ---- step 2 and 3: fish species and their multipliers/min sizes ----
  const species = ref([]); // [{ text, color, id }]
  const fishSpecs = ref([]); // [{ name, multiplier, minsize }]
  const completedFishSpecs = ref([]);

  // ---- unsaved changes: the form compared to what it was filled with ----
  const formState = () =>
    JSON.stringify([
      name.value || "",
      locality.value || "",
      isTeamCompetition.value,
      isTest.value,
      isCupCompetition.value,
      cup.value?._id,
      participationPoints.value,
      pointsMultiplier.value,
      placementPoints.value,
      startDate.value,
      endDate.value,
      startTime.value || "",
      endTime.value || "",
      species.value,
      fishSpecs.value,
    ]);
  const filledWith = ref(formState());
  const hasUnsaved = computed(() => formState() !== filledWith.value);

  const canSubmit = computed(
    () => locked.value.basic && locked.value.species && locked.value.specs,
  );

  function showError(error) {
    errors.value.push(error);
    nextTick(() => document.getElementById("error-list")?.scrollIntoView());
  }

  async function loadCups(preferredCupId) {
    loading.value = true;
    try {
      // a weigher of a cup can't add competitions to it
      const list = (await CupService.list({ user_id: store.user?._id })).filter(
        isOrganizer,
      );
      for (const c of list) c.select = `${c.name} (${c.year})`;
      const untouched = !hasUnsaved.value;
      cups.value = newestCupsFirst(list);
      cup.value =
        cups.value.find((c) => c._id === preferredCupId) ??
        cups.value[0] ??
        null;
      // nothing to choose from: default to a competition outside cups
      if (!list.length) isCupCompetition.value = false;
      // what the page filled in is not the user's change
      if (untouched) filledWith.value = formState();
    } catch (err) {
      showError(err.message);
    } finally {
      loading.value = false;
    }
  }

  /** A new cup made in the middle of the wizard; it becomes the chosen one. */
  const savingCup = ref(false);
  async function createCup(cupForm) {
    savingCup.value = true;
    try {
      const created = await CupService.createFromForm(cupForm);
      created.select = `${created.name} (${created.year})`;
      cups.value = newestCupsFirst([...cups.value, created]);
      cup.value = created;
      return true;
    } catch (err) {
      toast.failed(err, "errors.in-saving");
      return false;
    } finally {
      savingCup.value = false;
    }
  }

  // ---- copying settings from the cup's previous competition ----
  const previous = ref(null);
  watch(
    () => (isCupCompetition.value ? cup.value?._id : null),
    async (cupId) => {
      previous.value = null;
      if (!cupId) return;
      try {
        const list = await CompetitionService.list({ cup_id: cupId });
        if (cup.value?._id !== cupId) return;
        // a real competition doesn't copy a test's settings
        previous.value = latestCompetition(
          list.filter((c) => !c.isTest || inTestCup.value),
        );
      } catch (err) {
        console.error(err.response?.data?.error || err.message);
      }
    },
  );

  /** Fish species, multipliers and cup points from `previous`. */
  function copyFromPrevious() {
    if (!previous.value) return;
    const s = settingsFrom(previous.value);
    isTeamCompetition.value = s.isTeamCompetition;
    participationPoints.value = s.participationPoints;
    pointsMultiplier.value = s.pointsMultiplier;
    if (s.placementPoints.length) placementPoints.value = s.placementPoints;
    species.value = s.fishes.map((f, i) => ({
      text: f.name,
      color: f.color,
      id: i,
    }));
    fishSpecs.value = s.fishes.map((f) => ({
      name: f.name,
      multiplier: f.multiplier,
      minsize: f.minsize,
    }));
    // the copied steps are checked again before saving
    locked.value.species = false;
    locked.value.specs = false;
    toast.success("create-page.copied", {
      params: { name: previous.value.name },
    });
  }

  function unlock(step) {
    locked.value[step] = false;
  }

  // ---- step 1 ----
  function validateBasicInfo() {
    errors.value = [];
    const fields = {
      name: name.value,
      locality: locality.value,
      isCupCompetition: isCupCompetition.value,
      cup: cup.value,
      placementPoints: placementPoints.value,
      participationPoints: participationPoints.value,
      pointsMultiplier: pointsMultiplier.value,
      startDate: startDate.value,
      endDate: endDate.value,
      startTime: startTime.value,
      endTime: endTime.value,
    };
    competitionFieldErrors(fields).forEach(showError);
    if (errors.value.length) return;

    basicInfo.value = {
      name: name.value,
      locality: locality.value,
      isTeamCompetition: isTeamCompetition.value,
      isTest: isTest.value || inTestCup.value,
      isCupCompetition: isCupCompetition.value,
      start_date: combineDateTime(
        startDate.value,
        startTime.value,
      ).toISOString(),
      end_date: combineDateTime(endDate.value, endTime.value).toISOString(),
      start_time: startTime.value,
      end_time: endTime.value,
      ...(isCupCompetition.value ? cupFields(fields) : {}),
    };
    locked.value.basic = true;
    tab.value = "fishes";
  }

  // ---- step 2 ----
  function validateSpecies() {
    errors.value = [];
    if (!species.value.length) {
      showError("errors.missing-fishes");
      return;
    }
    // one multiplier/min size row per species; keep values already typed in
    fishSpecs.value = species.value.map((s) => {
      const nameText = s.text.slice(0, 40);
      const old = fishSpecs.value.find((f) => f.name === nameText);
      return old ?? { name: nameText, multiplier: 1, minsize: "0" };
    });
    locked.value.species = true;
    tab.value = "points";
  }

  // ---- step 3 ----
  function validateSpecs() {
    errors.value = [];
    const colors = getRandomColors(fishSpecs.value.length);
    const specs = [];
    fishSpecs.value.forEach((f, i) => {
      const multiplier = Number(f.multiplier);
      if (
        !multiplier ||
        multiplier < 1 ||
        f.minsize === "" ||
        Number(f.minsize) < 0
      ) {
        showError(
          `${t("input-fish-genetive")} '${f.name} ${t("all-correct-info")}! (${t(
            "multiplier",
          )} > 0, ${t("min-size")} >= 0 )`,
        );
        return;
      }
      specs.push({
        id: i,
        name: f.name,
        multiplier,
        minsize: f.minsize,
        weights: 0,
        // a species' own colour (picked, or copied from an earlier competition)
        color:
          species.value.find((s) => s.text.slice(0, 40) === f.name)?.color ??
          colors[i],
      });
    });
    if (errors.value.length) return;
    if (!locked.value.basic) showError("errors.check-basic-info");
    if (!locked.value.species) showError("errors.check-fish-info");
    if (errors.value.length) return;

    completedFishSpecs.value = specs;
    locked.value.specs = true;
    tab.value = "summary";
  }

  // ---- submit ----
  /** @returns {Promise<object | null>} the created competition */
  async function submit() {
    if (!canSubmit.value) return null;
    saving.value = true;
    try {
      const created = await CompetitionService.insertCompetitions([
        {
          user_id: store.user?._id,
          ...basicInfo.value,
          fishes: completedFishSpecs.value,
        },
      ]);
      filledWith.value = formState();
      return created;
    } catch (err) {
      errors.value.push(err.message);
      return null;
    } finally {
      saving.value = false;
    }
  }

  return {
    tab,
    errors,
    loading,
    saving,
    locked,
    name,
    locality,
    isCupCompetition,
    isTeamCompetition,
    isTest,
    inTestCup,
    cups,
    cup,
    previous,
    copyFromPrevious,
    participationPoints,
    pointsMultiplier,
    placementPoints,
    startDate,
    endDate,
    startTime,
    endTime,
    basicInfo,
    species,
    fishSpecs,
    completedFishSpecs,
    canSubmit,
    hasUnsaved,
    loadCups,
    savingCup,
    createCup,
    unlock,
    validateBasicInfo,
    validateSpecies,
    validateSpecs,
    submit,
  };
}
