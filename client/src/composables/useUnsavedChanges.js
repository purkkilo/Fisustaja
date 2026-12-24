import { onBeforeUnmount, onMounted, toValue } from "vue";
import { onBeforeRouteLeave, onBeforeRouteUpdate } from "vue-router";
import { useMainStore } from "@/store";
import { confirm } from "@/plugins/alerts";
import { t } from "@/i18n";

/**
 * Asks before typed but unsaved changes are thrown away: when leaving the
 * page inside the app, and (the browser's own question) when closing or
 * reloading the tab. Call it in the setup of a page (a route component).
 * @param {import("vue").MaybeRefOrGetter<boolean>} isDirty
 * @returns {{ confirmDiscard: () => Promise<boolean> }} for other actions
 *   that would drop the changes; true when it is fine to go on
 */
export function useUnsavedChanges(isDirty) {
  const store = useMainStore();
  // once logged out nothing can be saved any more: don't hold the user here
  const dirty = () => store.logged_in && !!toValue(isDirty);

  async function confirmDiscard() {
    if (!dirty()) return true;
    return confirm(t("unsaved.text"), t("unsaved.title"), "question", {
      confirmButtonText: t("unsaved.discard"),
      cancelButtonText: t("unsaved.stay"),
    }).then(
      () => true,
      () => false,
    );
  }

  onBeforeRouteLeave(confirmDiscard);
  // the same page for another competition; a changed query (?publish=1) is fine
  onBeforeRouteUpdate((to, from) => to.path === from.path || confirmDiscard());

  function onBeforeUnload(event) {
    if (dirty()) event.preventDefault();
  }
  onMounted(() => window.addEventListener("beforeunload", onBeforeUnload));
  onBeforeUnmount(() =>
    window.removeEventListener("beforeunload", onBeforeUnload),
  );

  return { confirmDiscard };
}
