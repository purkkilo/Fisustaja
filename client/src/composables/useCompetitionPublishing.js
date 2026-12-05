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

  async function setPublic(isPublic) {
    const c = store.competition;
    const previous = c.isPublic;
    c.isPublic = isPublic;
    updating.value = true;
    try {
      await CompetitionService.updateValues(c._id, { $set: { isPublic } });
      return true;
    } catch (err) {
      c.isPublic = previous;
      toast.failed(err, "errors.save-failed");
      return false;
    } finally {
      updating.value = false;
    }
  }

  /** Finish, or reopen (the server then sets the status from the boats). */
  async function setFinished(final) {
    const c = store.competition;
    updating.value = true;
    try {
      c.status = await CompetitionService.setFinal(c._id, final);
      return true;
    } catch (err) {
      toast.failed(err, "errors.save-failed");
      return false;
    } finally {
      updating.value = false;
    }
  }

  return { updating, setPublic, setFinished };
}
