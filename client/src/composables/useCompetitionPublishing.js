import { ref } from "vue";
import CompetitionService from "@/services/CompetitionService";
import ResultService from "@/services/ResultService";
import { t } from "@/i18n";
import { confirm } from "@/plugins/alerts";
import { useMainStore } from "@/store";
import { toast } from "@/composables/useToast";

/**
 * Publishing, finishing and opening the competition in the store: for the
 * publish menu in the competition header and the bar of a locked one.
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

  const ask = (message, title, button) =>
    confirm(message, title, "question", { confirmButtonText: button }).catch(
      () => false,
    );

  /** Finishing locks: ask first when boats haven't been weighed yet. */
  async function mayFinish(competition) {
    const boats = await ResultService.list({
      competition_id: competition._id,
    });
    const n = boats.filter((boat) => !boat.returned).length;
    return (
      !n ||
      ask(t("lock.unweighed", { n }, n), t("lock.finish"), t("lock.finish"))
    );
  }

  /**
   * Finish and lock, or open again (the server then sets the status from the
   * boats).
   * @returns {Promise<boolean>} false when it failed or the user cancelled
   */
  async function setFinished(final) {
    const c = store.competition;
    updating.value = true;
    try {
      const ok = final
        ? await mayFinish(c)
        : await ask(t("lock.open-help"), t("lock.open"), t("lock.open"));
      if (!ok) return false;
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
