import { computed, nextTick, ref } from "vue";
import CompetitionService from "@/services/CompetitionService";
import CupService from "@/services/CupService";
import { useMainStore } from "@/store";
import {
  combineDateTime,
  competitionFieldErrors,
  cupFields,
  editableFishes,
  newestCupsFirst,
  nextFishId,
} from "@/utils/competition";
import constants from "@/data/constants";
import { forgetCompetition } from "@/utils/routes";
import { isOrganizer } from "@/utils/roles";
import { isLockedError, toast } from "@/composables/useToast";

const copy = (value) => JSON.parse(JSON.stringify(value));

function randomColor() {
  return `#${Math.floor(Math.random() * 0xffffff)
    .toString(16)
    .padStart(6, "0")}`;
}

/**
 * The competition settings page: shows the saved settings, lets them be
 * edited (same fields as when creating), and publishes/finishes/deletes.
 */
export function useCompetitionSettings() {
  const store = useMainStore();

  const competition = ref(null);
  const loading = ref(false);
  const updating = ref(false);
  const editing = ref(false);
  const errors = ref([]);
  const cups = ref([]);

  // form fields (filled from the competition when editing starts)
  const name = ref(null);
  const locality = ref(null);
  const isCupCompetition = ref(false);
  const isTeamCompetition = ref(false);
  const isTest = ref(false);
  const cup = ref(null);
  const inTestCup = computed(
    () => isCupCompetition.value && !!cup.value?.isTest,
  );
  const participationPoints = ref(5);
  const pointsMultiplier = ref(1);
  const placementPoints = ref(copy(constants.placement_points));
  const startDate = ref(null);
  const endDate = ref(null);
  const startTime = ref(null);
  const endTime = ref(null);
  const fishes = ref([]); // [{ id, name, multiplier, minsize, weights, color }]

  // ---- unsaved changes: the form compared to what it was filled with ----
  const filledWith = ref("");
  const formState = () =>
    JSON.stringify([
      name.value,
      locality.value,
      isTeamCompetition.value,
      isTest.value,
      isCupCompetition.value,
      isCupCompetition.value
        ? [
            cup.value?._id,
            participationPoints.value,
            pointsMultiplier.value,
            placementPoints.value,
          ]
        : null,
      startDate.value,
      endDate.value,
      startTime.value,
      endTime.value,
      fishes.value,
    ]);
  const hasUnsaved = computed(
    () => editing.value && formState() !== filledWith.value,
  );

  function showError(error) {
    errors.value.push(error);
    nextTick(() => document.getElementById("error-list")?.scrollIntoView());
  }

  /** Uses the copy CompetitionLayout loaded; fetches only without one. */
  async function load(competitionId) {
    loading.value = true;
    try {
      if (store.competition?._id !== competitionId) {
        store.refreshCompetition(
          await CompetitionService.getById(competitionId),
        );
      }
      competition.value = store.competition;
      resetForm();
      if (!cups.value.length) await loadCups();
    } catch (err) {
      toast.failed(err, "errors.load-failed");
    } finally {
      loading.value = false;
    }
  }

  async function loadCups() {
    try {
      const list = (await CupService.list({ user_id: store.user?._id })).filter(
        isOrganizer,
      );
      // the competition can be in a cup that isn't shared with the user
      const { cup_id, isCupCompetition: inCup } = competition.value ?? {};
      if (inCup && cup_id && !list.some((c) => c._id === cup_id)) {
        const own = await CupService.getById(cup_id).catch(() => null);
        if (own) list.push(own);
      }
      for (const c of list) c.select = `${c.name} (${c.year})`;
      const untouched = !hasUnsaved.value;
      cups.value = newestCupsFirst(list);
      cup.value =
        list.find((c) => c._id === competition.value?.cup_id) ?? cup.value;
      // the cup filled in late is not the user's change
      if (untouched) filledWith.value = formState();
    } catch (err) {
      toast.failed(err, "errors.load-failed");
    }
  }

  // Form fields back to the saved values ("cancel")
  function resetForm() {
    const c = competition.value;
    errors.value = [];
    name.value = c.name;
    locality.value = c.locality;
    isCupCompetition.value = !!c.isCupCompetition;
    isTeamCompetition.value = !!c.isTeamCompetition;
    isTest.value = !!c.isTest;
    fishes.value = editableFishes(c.fishes);
    if (c.isCupCompetition) {
      const multiplier = Number(c.cup_points_multiplier) || 1;
      // saved points include the multiplier; the editor shows base points
      placementPoints.value = (c.cup_placement_points || []).map((p) => ({
        placement: p.placement,
        points: Math.round((p.points / multiplier) * 100) / 100,
      }));
      participationPoints.value = c.cup_participation_points;
      pointsMultiplier.value = multiplier;
      cup.value = cups.value.find((x) => x._id === c.cup_id) ?? cup.value;
    } else {
      placementPoints.value = copy(constants.placement_points);
      participationPoints.value = 5;
      pointsMultiplier.value = 1;
    }
    // Date objects in local time (ISO strings would shift the day near midnight)
    startDate.value = new Date(c.start_date);
    endDate.value = new Date(c.end_date);
    startTime.value = c.start_time;
    endTime.value = c.end_time;
    filledWith.value = formState();
  }

  function startEditing() {
    resetForm();
    editing.value = true;
  }

  function cancelEditing() {
    resetForm();
    editing.value = false;
  }

  function addFish() {
    fishes.value.push({
      // not reused after deleting rows, saved or not
      id: nextFishId(
        [...(competition.value.fishes || []), ...fishes.value],
        competition.value.signees,
      ),
      name: "",
      multiplier: 1,
      minsize: "0",
      weights: 0,
      color: randomColor(),
    });
  }

  function removeFish(index) {
    fishes.value.splice(index, 1);
  }

  async function save(t) {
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
    for (const fish of fishes.value) {
      const label = fish.name || t("fish-genetive");
      if (!fish.name) showError("errors.missing-fish-name");
      if (!fish.multiplier)
        showError(`${label} ${t("errors.invalid-fish-multiplier")}`);
      if (fish.minsize === "" || fish.minsize == null)
        showError(`${label} ${t("errors.invalid-fish-minsize")}`);
    }
    if (errors.value.length) return false;

    const { signees, ...saved } = competition.value;
    const test = isTest.value || inTestCup.value;
    const updated = {
      ...saved,
      name: name.value,
      locality: locality.value,
      isTeamCompetition: isTeamCompetition.value,
      isTest: test,
      // a test is never public
      isPublic: !test && !!saved.isPublic,
      isCupCompetition: isCupCompetition.value,
      start_date: combineDateTime(
        startDate.value,
        startTime.value,
      ).toISOString(),
      end_date: combineDateTime(endDate.value, endTime.value).toISOString(),
      start_time: startTime.value,
      end_time: endTime.value,
      fishes: fishes.value.map((f) => ({
        ...f,
        multiplier: Number(f.multiplier),
      })),
    };
    if (isCupCompetition.value) {
      Object.assign(updated, cupFields(fields));
    } else {
      for (const key of [
        "cup_id",
        "cup_name",
        "cup_points_multiplier",
        "cup_placement_points",
        "cup_participation_points",
        "teams",
      ])
        delete updated[key];
    }

    loading.value = true;
    try {
      await CompetitionService.updateCompetition(updated._id, updated);
      store.refreshCompetition({ ...updated, signees });
      competition.value = store.competition;
      editing.value = false;
      return true;
    } catch (err) {
      if (isLockedError(err)) {
        // finished on another laptop: the page shows it instead of the form
        competition.value.status = "final";
        toast.failed(err);
      } else showError(err.message);
      return false;
    } finally {
      loading.value = false;
    }
  }

  async function remove() {
    updating.value = true;
    try {
      await CompetitionService.deleteCompetition(competition.value._id);
      forgetCompetition(competition.value._id);
      store.competition = null;
      return true;
    } catch (err) {
      toast.failed(err, "errors.delete-failed");
      return false;
    } finally {
      updating.value = false;
    }
  }

  return {
    competition,
    loading,
    updating,
    editing,
    hasUnsaved,
    errors,
    cups,
    name,
    locality,
    isCupCompetition,
    isTeamCompetition,
    isTest,
    inTestCup,
    cup,
    participationPoints,
    pointsMultiplier,
    placementPoints,
    startDate,
    endDate,
    startTime,
    endTime,
    fishes,
    load,
    startEditing,
    cancelEditing,
    addFish,
    removeFish,
    save,
    remove,
  };
}
