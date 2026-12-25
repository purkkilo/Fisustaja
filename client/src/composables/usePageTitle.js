import {
  computed,
  onBeforeUnmount,
  shallowReactive,
  toValue,
  watchEffect,
} from "vue";

// names given by the open page (and a page that is about to close)
const names = shallowReactive(new Map());

/** The browser tab shows this name while the page is open. */
export function usePageTitle(name) {
  const key = Symbol("page");
  watchEffect(() => names.set(key, toValue(name) || ""));
  onBeforeUnmount(() => names.delete(key));
}

/**
 * "Punnitus · Kallaveden uistelu · Fisustaja"
 * @param {string} page what the page is
 * @param {string} name what it is about (a competition, a cup, a person)
 */
export const tabTitle = (page, name) =>
  [page, name, "Fisustaja"].filter(Boolean).join(" · ");

/**
 * Keeps the browser tab's title up to date; used once, in App.
 * @param {(name: string) => string} page the open page's own title; empty
 *   when the name alone tells enough
 */
export function useDocumentTitle(page) {
  const name = computed(() => [...names.values()].filter(Boolean).at(-1) || "");
  watchEffect(() => {
    document.title = tabTitle(page(name.value), name.value);
  });
}
