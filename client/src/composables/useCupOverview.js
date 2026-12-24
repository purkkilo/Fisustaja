import { ref } from "vue";
import CupService from "@/services/CupService";
import { useMainStore } from "@/store";
import { capitalize_words } from "@/utils/format";
import { normalizeCrew } from "@/utils/signees";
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
  async function saveCupDetails(name, year) {
    if (!name || !year) return notify("errors.missing-cup-name-or-year");
    if (name === cup.value.name && String(year) === String(cup.value.year))
      return notify("errors.no-changes-made");
    saving.value = true;
    try {
      await CupService.updateValues(cup.value._id, { $set: { name, year } });
      cup.value.name = name;
      cup.value.year = year;
      store.refreshCup(cup.value);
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
  async function saveSignees(list) {
    saving.value = true;
    try {
      await CupService.updateValues(cup.value._id, { $set: { signees: list } });
      cup.value.signees = list;
      store.refreshCup(cup.value);
      notify("notification.updated");
      return true;
    } catch (err) {
      toast.failed(err, "errors.save-failed");
      return false;
    } finally {
      saving.value = false;
    }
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

    const ok = await saveSignees([
      ...signees.value,
      {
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
      },
    ]);
    if (ok) standings.setCompetitionData();
    return ok;
  }

  async function editSignee(signee, form) {
    signeeError.value = "";
    if (!form.captain_name?.trim())
      signeeError.value = "errors.missing-captain";
    else if (!form.locality?.trim())
      signeeError.value = "errors.missing-locality";
    if (signeeError.value) return false;

    const updated = {
      ...signee,
      captain_name: capitalize_words(form.captain_name.trim()),
      temp_captain_name: form.temp_captain_name?.trim()
        ? capitalize_words(form.temp_captain_name.trim())
        : "-",
      crew: normalizeCrew(form.crew),
      locality: capitalize_words(form.locality.trim()),
    };
    const ok = await saveSignees(
      signees.value.map((s) =>
        Number(s.boat_number) === Number(signee.boat_number) ? updated : s,
      ),
    );
    if (ok) standings.setCompetitionData();
    return ok;
  }

  async function deleteSignee(signee) {
    const ok = await saveSignees(
      signees.value.filter(
        (s) => Number(s.boat_number) !== Number(signee.boat_number),
      ),
    );
    if (ok) standings.setCompetitionData();
    return ok;
  }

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
