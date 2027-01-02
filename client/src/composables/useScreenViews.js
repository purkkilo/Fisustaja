import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { availableViews, nextView, screenSettings } from "@/utils/bigScreen";

const PAGE_MS = 12000;
const SETTINGS_KEY = "screen-settings";

function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
  } catch {
    return null;
  }
}

/**
 * The big screen's views: the settings (kept in this browser), the view on
 * show and its page. They change by themselves, and with the arrow keys.
 * @param {import("vue").Ref<object | null>} competition
 * @param {{ pages: () => number, paused: () => boolean }} options
 *   pages: how many the view on show has; paused: the arrow keys do nothing
 */
export function useScreenViews(competition, { pages, paused }) {
  const available = computed(() => availableViews(competition.value));
  const saved = ref(readSaved());
  const settings = computed(() => screenSettings(saved.value, available.value));
  function update(changes) {
    saved.value = { ...settings.value, ...changes };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(saved.value));
  }

  const view = ref("overview");
  const page = ref(0);
  let lastSwitch = Date.now();
  function show(v) {
    view.value = v;
    page.value = 0;
    lastSwitch = Date.now();
  }
  const step = (by) => show(nextView(settings.value.views, view.value, by));
  // a view taken out of the settings is not shown any more
  watch(
    () => settings.value.views,
    (views) => {
      if (!views.includes(view.value)) show(views[0]);
    },
    { immediate: true },
  );

  // one timer turns pages and moves to the next view: a view stays at least
  // its interval, and long enough to show each of its pages once
  const ticker = setInterval(() => {
    const due = Date.now() - lastSwitch >= settings.value.seconds * 1000;
    const lastPage = page.value >= pages() - 1;
    const cycling = settings.value.cycle && settings.value.views.length > 1;
    if (cycling && due && lastPage) step(1);
    else if (pages() > 1) page.value = (page.value + 1) % pages();
  }, PAGE_MS);

  function onKey(event) {
    if (paused()) return;
    if (event.key === "ArrowRight") step(1);
    else if (event.key === "ArrowLeft") step(-1);
  }
  onMounted(() => document.addEventListener("keydown", onKey));
  onBeforeUnmount(() => {
    clearInterval(ticker);
    document.removeEventListener("keydown", onKey);
  });

  return { available, settings, update, view, page, show };
}
