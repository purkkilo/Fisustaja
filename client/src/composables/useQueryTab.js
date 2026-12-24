import { toValue, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

/**
 * Keeps a tab ref in the address (?tab=biggest-fishes), so a tab can be
 * linked to and survives a reload. The default tab leaves the query out.
 * A tab that isn't available yet (its data still loading) opens as soon as
 * it is.
 * @param {import("vue").Ref<string>} tab
 * @param {{ allowed: import("vue").MaybeRefOrGetter<string[]>, fallback: string }} options
 */
export function useQueryTab(tab, { allowed, fallback }) {
  const route = useRoute();
  const router = useRouter();
  /** The tab the address asks for. */
  const wanted = () =>
    toValue(allowed).includes(route.query.tab) ? route.query.tab : fallback;

  watch(
    () => [route.query.tab, toValue(allowed).join("|")],
    () => (tab.value = wanted()),
    { immediate: true },
  );

  watch(tab, (value) => {
    // a change made from the address is not written back to it
    if (value === wanted()) return;
    const inQuery = value === fallback ? undefined : value;
    const query = { ...route.query, tab: inQuery };
    if (!inQuery) delete query.tab;
    router.replace({ query });
  });
}
