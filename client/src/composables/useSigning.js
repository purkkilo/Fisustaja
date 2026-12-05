// Data side of the signing view: loading the competition, saving and
// deleting signees, and keeping the cup's signee list in sync.
import { computed, ref } from "vue";
import { useMainStore } from "@/store";
import CompetitionService from "@/services/CompetitionService";
import ResultService from "@/services/ResultService";
import CupService from "@/services/CupService";
import {
  mergeCupSignees,
  nextBoatNumber,
  signeeSaveError,
} from "@/utils/signees";
import { toast } from "@/composables/useToast";

export function useSigning() {
  const store = useMainStore();

  const loadingSite = ref(false);
  const refreshing = ref(false);
  const saving = ref(false);
  const competitionId = ref(null);
  const cup = ref(null);

  const competition = computed(() => store.competition);
  const signees = computed(() =>
    competition.value?.signees ? store.sortedSignees : [],
  );
  const teams = computed(() =>
    (competition.value?.teams ?? []).filter((t) => t && t !== "-"),
  );
  const isTeamCompetition = computed(
    () => !!competition.value?.isTeamCompetition,
  );

  const sameNumber = (a, b) => Number(a) === Number(b);
  // bumped by every save, so a refresh that started before it is dropped
  let writes = 0;

  /**
   * Load the competition and its boats. `quiet` is the background refresh
   * (boats signed on other laptops): no spinner, no error toast.
   */
  async function load(id = competitionId.value, { quiet = false } = {}) {
    if (!id) return;
    competitionId.value = id;
    if (!quiet) refreshing.value = true;
    const writesBefore = writes;
    try {
      const comp = await CompetitionService.getById(id);
      const results = await ResultService.list({
        competition_id: comp._id,
      });
      if (quiet && (writes !== writesBefore || saving.value)) return;
      comp.signees = results;
      store.refreshCompetition(comp);
      cup.value = comp.isCupCompetition
        ? await CupService.getById(comp.cup_id)
        : null;
    } catch (err) {
      if (quiet) console.error(err.response?.data?.error || err.message);
      else toast.failed(err, "errors.load-failed");
    } finally {
      loadingSite.value = false;
      refreshing.value = false;
    }
  }

  /** Background refresh while the page is open. */
  function refresh() {
    if (!competitionId.value || saving.value) return Promise.resolve();
    return load(competitionId.value, { quiet: true });
  }

  const nextNumber = () => nextBoatNumber(signees.value);

  /** Signee with this boat number, ignoring the one with `exceptId`. */
  function findByBoatNumber(boatNumber, exceptId = null) {
    return signees.value.find(
      (s) => sameNumber(s.boat_number, boatNumber) && s._id !== exceptId,
    );
  }

  const findById = (id) => signees.value.find((s) => s._id === id);

  function findFromCup(boatNumber) {
    return cup.value?.signees?.find((s) =>
      sameNumber(s.boat_number, boatNumber),
    );
  }

  function rememberTeam(team) {
    if (!team || team === "-") return;
    const all = competition.value.teams ?? [];
    if (!all.includes(team)) store.setTeams([...all, team]);
  }

  // A boat's details live in the cup list too. New boats are added there;
  // details are updated only from the competition where the boat first signed.
  async function syncCupSignees(saved) {
    const comp = competition.value;
    if (!comp.isCupCompetition || !cup.value) return;
    const list = mergeCupSignees(cup.value.signees, saved, comp._id);
    if (!list) return;
    try {
      await CupService.updateValues(comp.cup_id, { $set: { signees: list } });
      cup.value.signees = list;
    } catch (err) {
      // the boats themselves are saved; only the cup's list is behind
      toast.failed(err, "errors.save-failed");
    }
  }

  /**
   * Insert a new signee, or update `existing` with the given details. An
   * update sends only the signing details (`$set`), so it never overwrites
   * a catch weighed on another laptop.
   * @returns {Promise<{ signee?: object, error?: string }>} the saved
   *   signee, or the translation key of the error
   */
  async function saveSignee(details, existing = null) {
    const comp = competition.value;
    saving.value = true;
    let signee;
    try {
      if (existing) {
        await ResultService.updateValues(existing._id, { $set: details });
        signee = { ...existing, ...details };
        store.replaceSignee(signee);
      } else {
        signee = {
          returned: false,
          ...details,
          competition_id: comp._id,
          cup_id: comp.cup_id,
        };
        const created = await ResultService.insertResults([signee]);
        signee._id = created._id;
        store.addSignee(signee);
      }
      writes++;
    } catch (err) {
      console.error(err.response?.data?.error || err.message);
      const error = signeeSaveError(err);
      // someone else took the number: show their boat in the list
      if (error === "errors.number-used") {
        saving.value = false;
        await load(comp._id, { quiet: true });
      }
      return { error };
    } finally {
      saving.value = false;
    }
    rememberTeam(signee.team);
    await syncCupSignees([signee]);
    return { signee };
  }

  /**
   * Sign in several boats at once (CSV import). The server checks the
   * numbers again; a taken number fails the whole import.
   * @returns {Promise<{ count?: number, error?: string }>}
   */
  async function importSignees(list) {
    const comp = competition.value;
    if (!list.length) return { count: 0 };
    const rows = list.map((details) => ({
      returned: false,
      fishes: [],
      crew: [],
      ...details,
      competition_id: comp._id,
      cup_id: comp.cup_id,
    }));
    saving.value = true;
    try {
      await ResultService.insertResults(rows);
      writes++;
    } catch (err) {
      console.error(err.response?.data?.error || err.message);
      return { error: signeeSaveError(err) };
    } finally {
      saving.value = false;
    }
    rows.forEach((r) => rememberTeam(r.team));
    await syncCupSignees(rows);
    await load(comp._id, { quiet: true });
    return { count: rows.length };
  }

  async function deleteSignee(signee) {
    saving.value = true;
    try {
      await ResultService.deleteResult(signee._id);
      store.removeSignee(signee);
      writes++;
      return true;
    } catch (err) {
      toast.failed(err, "errors.delete-failed");
      return false;
    } finally {
      saving.value = false;
    }
  }

  return {
    loadingSite,
    refreshing,
    saving,
    competitionId,
    cup,
    signees,
    teams,
    isTeamCompetition,
    load,
    refresh,
    nextNumber,
    findByBoatNumber,
    findById,
    findFromCup,
    saveSignee,
    importSignees,
    deleteSignee,
  };
}
