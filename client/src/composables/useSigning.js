// Data side of the signing view: loading the competition, saving and
// deleting signees. The server adds them to the cup's list of boats too.
import { computed, ref, watch } from "vue";
import { useMainStore } from "@/store";
import CompetitionService from "@/services/CompetitionService";
import ResultService from "@/services/ResultService";
import CupService from "@/services/CupService";
import {
  newBoatId,
  nextBoatNumber,
  signeeSaveError,
  signingDetails,
  teamNames,
} from "@/utils/signees";
import { cupKey, keepCopy, readCopy } from "@/utils/copies";
import { takeLoaded } from "@/utils/loadedCompetition";
import { useOutbox } from "@/composables/useOutbox";
import { toast } from "@/composables/useToast";

export function useSigning() {
  const store = useMainStore();
  const outbox = useOutbox();

  const refreshing = ref(false);
  const saving = ref(false);
  const loads = ref(0); // going on now, also the quiet ones
  const busy = computed(() => saving.value || loads.value > 0);
  const competitionId = ref(null);
  const cup = ref(null);
  let cupAsOf = null; // the signed boats when the cup was loaded

  const competition = computed(() => store.competition);
  const signees = computed(() =>
    competition.value?.signees ? store.sortedSignees : [],
  );
  // suggested when signing the next boat
  const teams = computed(() => teamNames(competition.value));
  const isTeamCompetition = computed(
    () => !!competition.value?.isTeamCompetition,
  );

  const sameNumber = (a, b) => Number(a) === Number(b);
  // bumped by every save, so a refresh that started before it is dropped
  let writes = 0;

  /**
   * Load the competition and its boats. `quiet` is the background refresh
   * (boats signed on other laptops): no spinner, no error toast. `opening`:
   * the page opens, and CompetitionLayout may have loaded the boats already.
   * @returns {Promise<boolean | void>} false: something was saved during a
   *   quiet load, so what it got is already old
   */
  async function load(
    id = competitionId.value,
    { quiet = false, opening = false } = {},
  ) {
    if (!id) return;
    competitionId.value = id;
    // opened without a connection: the page tells about it, and has the boats
    if (competition.value?.kept_at) {
      quiet = true;
      showKeptCup();
    }
    if (!quiet) refreshing.value = true;
    loads.value++;
    const before = writes + outbox.changes.value;
    try {
      const comp = (opening && takeLoaded(id)) || (await fetchBoats(id));
      if (quiet && (writes + outbox.changes.value !== before || saving.value))
        return false;
      const signed = JSON.stringify(comp.signees.map(signingDetails));
      outbox.showSignings(comp.signees, comp._id);
      store.refreshCompetition(comp);
      await loadCup(comp, signed, quiet);
    } catch (err) {
      if (quiet) console.error(err.response?.data?.error || err.message);
      else toast.failed(err, "errors.load-failed");
    } finally {
      loads.value--;
      refreshing.value = false;
    }
  }

  async function fetchBoats(id) {
    const comp = await CompetitionService.getById(id);
    comp.signees = await ResultService.list({ competition_id: comp._id });
    return comp;
  }

  /**
   * The cup's boats, for suggestions. A boat signed in goes to the cup's list
   * too; weighing doesn't change it.
   */
  async function loadCup(comp, signed, quiet) {
    if (!comp.isCupCompetition) {
      cup.value = null;
      return;
    }
    const asOf = `${comp.cup_id} ${signed}`;
    if (quiet && cup.value && asOf === cupAsOf) return;
    cup.value = await CupService.getById(comp.cup_id);
    cupAsOf = asOf;
    keepCopy(cupKey(comp.cup_id), cup.value);
  }

  /** The cup's boats as they were with a connection. */
  async function showKeptCup() {
    const { isCupCompetition, cup_id } = competition.value;
    if (cup.value || !isCupCompetition) return;
    const copy = await readCopy(cupKey(cup_id));
    cup.value ??= copy?.data ?? null;
  }

  /** Background refresh while the page is open. */
  function refresh() {
    if (!competitionId.value) return Promise.resolve();
    return load(competitionId.value, { quiet: true });
  }

  // a waiting boat got through, or didn't: show what is saved now
  watch(outbox.changes, refresh);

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

  /**
   * Insert a new signee, or update `existing` with the given details. Only
   * the signing details are sent, so a catch weighed on another laptop stays.
   * Without a connection the boat waits, and is shown as if it were saved.
   * @returns {Promise<{ ok?: boolean, queued?: boolean, conflict?: boolean, error?: string }>}
   *   error: a translation key
   */
  async function saveSignee(details, existing = null) {
    const comp = competition.value;
    saving.value = true;
    let answer;
    try {
      answer = await outbox.submitSigning({
        user_id: store.user?._id,
        competition_id: comp._id,
        boat_id: existing?._id ?? newBoatId(),
        details,
        known: existing ? signingDetails(existing) : undefined,
      });
    } finally {
      saving.value = false;
    }
    if (answer.error) {
      const error = signeeSaveError(answer.error);
      // someone else took the number, or finished the competition: show it
      if (["errors.number-used", "lock.refused"].includes(error)) {
        await load(comp._id, { quiet: true });
      }
      return { error };
    }
    writes++;
    if (answer.conflict) {
      store.replaceSignee(answer.conflict.theirs);
      return { conflict: true };
    }
    if (answer.saved) store.replaceSignee(answer.saved.result);
    else outbox.showSignings(comp.signees, comp._id);
    return { ok: true, queued: !!answer.queued };
  }

  /**
   * Boats of a CSV file, from boatsToImport(). The server checks them again;
   * one that it refuses fails the whole import.
   * @returns {Promise<{ weighed?: number, error?: string }>}
   */
  async function importBoats(boats) {
    const comp = competition.value;
    let counts;
    saving.value = true;
    try {
      counts = await ResultService.importBoats(comp._id, boats);
      writes++;
    } catch (err) {
      console.error(err.response?.data?.error || err.message);
      return { error: signeeSaveError(err) };
    } finally {
      saving.value = false;
    }
    await load(comp._id, { quiet: true });
    return counts;
  }

  /**
   * Deletes a boat. A new one that is still waiting for the connection is
   * deleted at once; for others the server is needed.
   */
  async function deleteSignee(signee) {
    if (outbox.removeNewBoat(signee._id)) {
      store.removeSignee(signee);
      writes++;
      return true;
    }
    saving.value = true;
    try {
      await ResultService.deleteResult(signee._id);
      outbox.forgetBoat(signee._id);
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
    refreshing,
    saving,
    busy,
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
    importBoats,
    deleteSignee,
  };
}
