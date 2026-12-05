import { ref } from "vue";
import CompetitionService from "@/services/CompetitionService";
import { useMainStore } from "@/store";
import { toast } from "@/composables/useToast";

/**
 * Publishing and finishing the competition open in the store. The one
 * place that changes them is the publish menu in the competition header.
 */
export function useCompetitionPublishing() {
  const store = useMainStore();
  const updating = ref(false);

  async function save(values, previous) {
    const c = store.competition;
    Object.assign(c, values);
    updating.value = true;
    try {
      await CompetitionService.updateValues(c._id, { $set: values });
      return true;
    } catch (err) {
      Object.assign(c, previous);
      toast.failed(err, "errors.save-failed");
      return false;
    } finally {
      updating.value = false;
    }
  }

  function setPublic(isPublic) {
    const c = store.competition;
    return save({ isPublic }, { isPublic: c.isPublic });
  }

  function setFinished(isFinished) {
    const c = store.competition;
    return save(
      { isFinished, state: isFinished ? "ended" : "not-finished" },
      { isFinished: c.isFinished, state: c.state },
    );
  }

  return { updating, setPublic, setFinished };
}
