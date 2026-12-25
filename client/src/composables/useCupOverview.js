import { ref } from "vue";
import CupService from "@/services/CupService";
import { useMainStore } from "@/store";
import { capitalize_words } from "@/utils/format";
import { normalizeCrew, signeeSaveError } from "@/utils/signees";
import { useCupStandings } from "./useCupStandings";
import { toast } from "@/composables/useToast";

/**
 * Cup overview for the cup's owner: everything from useCupStandings plus
 * editing the cup, its signee list and its competitions' public/finished state.
 */
export function useCupOverview() {
  const store = useMainStore();
  const standings = useCupStandings();
  const { cup, signees, notify } = standings;

  const saving = ref(false);
  const signeeError = ref("");

  // ---- the cup itself ----
  /**
   * @param details { name, year, limit, isTest } where limit is the number of
   *   counted competitions, or null for all of them
   */
  async function saveCupDetails({ name, year, limit, isTest = false }) {
    if (!name || !year) return notify("errors.missing-cup-name-or-year");
    if (limit !== null && !(limit > 0))
      return notify("errors.missing-meaningfull-comps");
    const details = { name, year, meaningful_competitions: limit ?? -1 };
    const markChanged = isTest !== !!cup.value.isTest;
    if (markChanged) details.isTest = isTest;
    if (
      Object.entries(details).every(
        ([key, value]) => String(value) === String(cup.value[key] ?? -1),
      )
    )
      return notify("errors.no-changes-made");
    saving.value = true;
    try {
      await CupService.updateValues(cup.value._id, { $set: details });
      if (markChanged) {
        // the mark changes the cup's competitions and hides them all
        await standings.load(cup.value._id);
      } else {
        Object.assign(cup.value, details);
        store.refreshCup(cup.value);
        standings.setCompetitionData();
      }
      notify("notification.updated");
    } catch (err) {
      toast.failed(err, "errors.save-failed");
    } finally {
      saving.value = false;
    }
  }

  async function toggleCupPublic() {
    const previous = cup.value.isPublic;
    cup.value.isPublic = !previous;
    saving.value = true;
    try {
      store.refreshCup(cup.value);
      await CupService.updateValues(cup.value._id, {
        $set: { isPublic: cup.value.isPublic },
      });
    } catch (err) {
      cup.value.isPublic = previous;
      store.refreshCup(cup.value);
      toast.failed(err, "errors.save-failed");
    } finally {
      saving.value = false;
    }
  }

  // ---- signees ----
  /** @param change sends one change, returns the cup's boats after it */
  async function changeBoats(change) {
    saving.value = true;
    try {
      showBoats(await change(cup.value._id));
      notify("notification.updated");
      return true;
    } catch (err) {
      if (signeeSaveError(err) === "errors.number-used") {
        // added on another laptop: show that boat in the list
        signeeError.value = "errors.number-used";
        const { signees } = await CupService.getById(cup.value._id).catch(
          () => cup.value,
        );
        showBoats(signees);
      } else toast.failed(err, "errors.save-failed");
      return false;
    } finally {
      saving.value = false;
    }
  }

  function showBoats(boats) {
    cup.value.signees = boats;
    store.refreshCup(cup.value);
    standings.setCompetitionData();
  }

  const nextBoatNumber = () =>
    Math.max(0, ...signees.value.map((s) => Number(s.boat_number) || 0)) + 1;

  async function addSignee(form) {
    signeeError.value = "";
    const number = Number(form.boat_number);
    if (!number || number < 1) signeeError.value = "errors.missing-number";
    else if (!form.captain_name?.trim())
      signeeError.value = "errors.missing-captain";
    else if (signees.value.some((s) => Number(s.boat_number) === number))
      signeeError.value = "errors.number-used";
    if (signeeError.value) return false;

    return changeBoats((id) =>
      CupService.addBoat(id, {
        boat_number: number,
        captain_name: capitalize_words(form.captain_name.trim()),
        temp_captain_name: form.temp_captain_name?.trim()
          ? capitalize_words(form.temp_captain_name.trim())
          : "-",
        crew: normalizeCrew(form.crew),
        locality: form.locality?.trim()
          ? capitalize_words(form.locality.trim())
          : "-",
        starting_place: "-",
      }),
    );
  }

  async function editSignee(signee, form) {
    signeeError.value = "";
    if (!form.captain_name?.trim())
      signeeError.value = "errors.missing-captain";
    else if (!form.locality?.trim())
      signeeError.value = "errors.missing-locality";
    if (signeeError.value) return false;

    const details = {
      captain_name: capitalize_words(form.captain_name.trim()),
      temp_captain_name: form.temp_captain_name?.trim()
        ? capitalize_words(form.temp_captain_name.trim())
        : "-",
      crew: normalizeCrew(form.crew),
      locality: capitalize_words(form.locality.trim()),
    };
    return changeBoats((id) =>
      CupService.updateBoat(id, signee.boat_number, details),
    );
  }

  const deleteSignee = (signee) =>
    changeBoats((id) => CupService.deleteBoat(id, signee.boat_number));

  return {
    ...standings,
    saving,
    signeeError,
    saveCupDetails,
    toggleCupPublic,
    nextBoatNumber,
    addSignee,
    editSignee,
    deleteSignee,
  };
}
