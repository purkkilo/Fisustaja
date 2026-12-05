import { toValue, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

/**
 * Keeps a tab ref in the address (?tab=biggest-fishes), so a tab can be
 * linked to and survives a reload. The default tab leaves the query out.
 * @param {import("vue").Ref<string>} tab
 * @param {{ allowed: import("vue").MaybeRefOrGetter<string[]>, fallback: string }} options
 */
export function useQueryTab(tab, { allowed, fallback }) {
  const route = useRoute();
  const router = useRouter();

  const valid = (value) => toValue(allowed).includes(value);

  watch(
    () => route.query.tab,
    (value) => {
      const wanted = valid(value) ? value : fallback;
      if (tab.value !== wanted) tab.value = wanted;
    },
    { immediate: true },
  );

  watch(tab, (value) => {
    const inQuery = value === fallback ? undefined : value;
    if ((route.query.tab ?? undefined) === inQuery) return;
    const query = { ...route.query, tab: inQuery };
    if (!inQuery) delete query.tab;
    router.replace({ query });
  });
}
