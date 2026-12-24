<template>
  <!-- /screen/:id: the competition on a TV or projector at the venue.
       Header, countdown and counts stay; the area below cycles through
       views (settings in the footer). Built to be read from across the room. -->
  <div
    ref="root"
    class="screen"
    :class="{
      'screen--idle': isFullscreen && !controlsVisible,
      'screen--measuring': !measured,
    }"
    @mousemove="showControls"
  >
    <div v-if="!competition" class="screen__empty">
      <v-progress-circular v-if="loading || !error" indeterminate size="64" />
      <template v-else>
        <p>{{ $t(error) }}</p>
        <v-btn to="/" variant="outlined" color="white">{{
          $t("shell.home")
        }}</v-btn>
      </template>
    </div>

    <template v-else>
      <header class="screen__top">
        <div class="screen__title">
          <h1>{{ competition.name }}</h1>
          <p class="screen__meta">
            <span
              class="screen__status"
              :class="`screen__status--${status.color}`"
              >{{ $t(status.label) }}</span
            >
            <span>{{ meta }}</span>
          </p>
        </div>
        <div class="screen__figures">
          <div
            v-for="figure in figures"
            :key="figure.key"
            class="screen__figure"
            :class="`screen__figure--${figure.key}`"
          >
            <Transition name="screen-num" mode="out-in">
              <span :key="figure.value" class="fs-num">{{ figure.value }}</span>
            </Transition>
            <span>{{ $t(figure.label) }}</span>
          </div>
          <!-- the countdown only while it counts; the status says when it is over -->
          <div v-if="clock?.text" class="screen__figure">
            <span class="fs-num">{{ clock.text }}</span>
            <span>{{ $t(clock.labelKey) }}</span>
          </div>
        </div>
      </header>

      <!-- overview: standings with the latest weighings and biggest fish -->
      <main v-if="view === 'overview'" key="overview" class="screen__main">
        <section
          class="screen__board"
          :style="pointsStyle"
          data-fit-area
          aria-labelledby="screen-board"
        >
          <div class="screen__section-head">
            <h2 id="screen-board">{{ boardTitle }}</h2>
            <span v-if="pages > 1" class="fs-num screen__page"
              >{{ (page % pages) + 1 }} / {{ pages }}</span
            >
          </div>
          <p v-if="!leaderboard.length" class="screen__none">
            {{ $t("screen.no-results") }}
          </p>
          <template v-else>
            <div class="screen__row screen__row--head" aria-hidden="true">
              <span class="screen__place">#</span>
              <span class="screen__boat">{{ $t("screen.col-boat") }}</span>
              <span class="screen__name">{{ $t("screen.col-captain") }}</span>
              <CatchCells v-if="overviewCatch" :species="catchSpecies" />
              <span class="screen__points">{{
                $t("screen.col-points-short")
              }}</span>
            </div>
            <TransitionGroup
              :key="`${fit}-${page % pages}`"
              tag="ol"
              name="screen-row"
              class="screen__rows"
              data-fit-list
            >
              <li
                v-for="(row, i) in shownRows"
                :key="row._id"
                data-fit-row
                :style="{ '--i': i }"
                class="screen__row"
                :class="{ 'screen__row--fresh': fresh.has(String(row._id)) }"
              >
                <span class="fs-num screen__place"
                  ><span :class="medal(row.placement)">{{
                    row.placement
                  }}</span></span
                >
                <span class="fs-num screen__boat">{{ row.boat_number }}</span>
                <span class="screen__name">
                  <strong>{{ row.captain_name }}</strong>
                </span>
                <CatchCells
                  v-if="overviewCatch"
                  :species="catchSpecies"
                  :result="row"
                />
                <span class="fs-num screen__points">{{
                  format(row.total_points)
                }}</span>
              </li>
            </TransitionGroup>
          </template>
        </section>

        <aside class="screen__side" data-side>
          <section class="screen__latest" aria-labelledby="screen-latest">
            <div class="screen__section-head">
              <h2 id="screen-latest">{{ $t("screen.latest") }}</h2>
            </div>
            <p v-if="!latest.length" class="screen__none">
              {{ $t("screen.no-weighings") }}
            </p>
            <div
              v-else
              class="screen__row screen__row--head"
              aria-hidden="true"
            >
              <span class="screen__time">{{ $t("screen.col-time") }}</span>
              <span class="screen__boat">{{ $t("screen.col-boat") }}</span>
              <span class="screen__name">{{ $t("screen.col-captain") }}</span>
              <span class="screen__place">{{ $t("screen.col-place") }}</span>
            </div>
            <ul class="screen__list" data-side-list>
              <li
                v-for="row in latest"
                :key="row._id"
                :class="{ 'screen__item--fresh': fresh.has(String(row._id)) }"
              >
                <span class="fs-num screen__time">{{
                  time(row.weighed_at)
                }}</span>
                <span class="fs-num screen__boat">{{ row.boat_number }}</span>
                <span class="screen__name">
                  <strong>{{ row.captain_name }}</strong>
                </span>
                <span class="fs-num screen__place"
                  ><span :class="medal(row.placement)">{{
                    row.placement
                  }}</span></span
                >
              </li>
            </ul>
          </section>

          <section
            v-if="biggest.length"
            data-side-after
            aria-labelledby="screen-biggest"
          >
            <div class="screen__section-head">
              <h2 id="screen-biggest">{{ $t("screen.biggest") }}</h2>
              <span class="screen__unit">{{ $t("screen.col-weight") }}</span>
            </div>
            <ul class="screen__list">
              <li v-for="fish in biggest" :key="fish.name">
                <span
                  aria-hidden="true"
                  class="screen__swatch"
                  :style="{ background: fish.color || 'currentColor' }"
                ></span>
                <span class="screen__name screen__name--stacked">
                  <strong>{{ fish.name }}</strong>
                  <span
                    >{{ $t("results-page.boat", { n: fish.boat_number }) }} ·
                    {{ fish.captain_name }}</span
                  >
                </span>
                <span class="fs-num screen__item-points"
                  >{{ format(fish.weight) }} g</span
                >
              </li>
            </ul>
          </section>
        </aside>
      </main>

      <!-- all, standings and cup: every placement at once, so each boat finds
           its own. Standings adds each boat's catch by species; the cup's
           standings include today's competition. -->
      <section
        v-else-if="board"
        :key="view"
        class="screen__full screen__all"
        :class="{ 'screen__all--fish': board.species }"
        aria-labelledby="screen-all"
      >
        <div class="screen__section-head">
          <h2 id="screen-all">{{ board.title }}</h2>
          <span v-if="boardFit.pages > 1" class="fs-num screen__page"
            >{{ (page % boardFit.pages) + 1 }} / {{ boardFit.pages }}</span
          >
        </div>
        <p v-if="!board.rows.length" class="screen__none">{{ board.empty }}</p>
        <template v-else>
          <div
            :key="page % boardFit.pages"
            class="screen__all-columns"
            :style="boardStyle"
            data-all-area
          >
            <div
              v-for="(column, i) in boardColumns"
              :key="i"
              class="screen__all-column"
            >
              <div class="screen__all-head" aria-hidden="true">
                <span class="screen__place">#</span>
                <span class="screen__boat">{{ $t("screen.col-boat") }}</span>
                <span class="screen__name">{{ $t("screen.col-captain") }}</span>
                <CatchCells v-if="board.species" :species="board.species" />
                <span class="screen__points">{{ board.pointsLabel }}</span>
              </div>
              <ol>
                <li
                  v-for="row in column"
                  :key="row.key"
                  class="screen__all-row"
                  :class="{ 'screen__row--fresh': fresh.has(row.key) }"
                >
                  <span class="fs-num screen__place"
                    ><span :class="medal(row.placement)">{{
                      row.placement
                    }}</span></span
                  >
                  <span class="fs-num screen__boat">{{ row.boat }}</span>
                  <span class="screen__name">
                    <strong>{{ row.name }}</strong>
                    <span v-if="boardFit.wide && shown(row.locality)">{{
                      row.locality
                    }}</span>
                  </span>
                  <CatchCells
                    v-if="board.species"
                    :species="board.species"
                    :result="row.result"
                  />
                  <span class="fs-num screen__points">{{
                    format(row.points)
                  }}</span>
                </li>
              </ol>
            </div>
          </div>
          <p v-if="board.note" class="screen__note">{{ board.note }}</p>
        </template>
      </section>

      <!-- biggest fish: the top three of each species -->
      <section
        v-else-if="view === 'biggest'"
        key="biggest"
        class="screen__full"
        aria-labelledby="screen-biggest-all"
      >
        <h2 id="screen-biggest-all">{{ $t("screen.biggest") }}</h2>
        <p v-if="!topFishes.length" class="screen__none">
          {{ $t("screen.no-fish") }}
        </p>
        <div class="screen__cards">
          <div
            v-for="(s, n) in topFishes"
            :key="s.name"
            class="screen__card"
            :style="{ '--i': n, '--species': s.color }"
          >
            <h3>{{ s.name }}</h3>
            <ol class="screen__list">
              <li v-for="(f, i) in s.fishes" :key="f._id ?? i">
                <span class="fs-num screen__place"
                  ><span :class="medal(i + 1)">{{ i + 1 }}</span></span
                >
                <span class="screen__name screen__name--stacked">
                  <strong>{{ f.captain_name }}</strong>
                  <span>{{
                    $t("results-page.boat", { n: f.boat_number })
                  }}</span>
                </span>
                <span class="fs-num screen__item-points"
                  >{{ format(f.weight) }} g</span
                >
              </li>
            </ol>
          </div>
        </div>
      </section>

      <!-- catch: total weight per species -->
      <section
        v-else-if="view === 'catch'"
        key="catch"
        class="screen__full"
        aria-labelledby="screen-catch"
      >
        <h2 id="screen-catch">{{ $t("screen.view-catch") }}</h2>
        <div class="screen__tiles">
          <div class="screen__tile">
            <span class="fs-num">{{ counts.boats }}</span>
            <span>{{ $t("screen.boats") }}</span>
          </div>
          <div class="screen__tile screen__tile--water">
            <span class="fs-num">{{ counts.onWater }}</span>
            <span>{{ $t("screen.on-water") }}</span>
          </div>
          <div class="screen__tile screen__tile--weighed">
            <span class="fs-num">{{ counts.weighed }}</span>
            <span>{{ $t("screen.weighed") }}</span>
          </div>
          <div class="screen__tile">
            <span class="fs-num">{{ summary.withFishPct }} %</span>
            <span>{{
              $t("screen.with-fish", {
                n: summary.withFish,
                total: summary.boats,
              })
            }}</span>
          </div>
          <div class="screen__tile">
            <span class="fs-num">{{
              formatKg(summary.totalWeight, lang)
            }}</span>
            <span>{{ $t("screen.total-kg") }}</span>
          </div>
          <div v-if="heaviest" class="screen__tile">
            <span class="fs-num">{{ format(heaviest.weight) }} g</span>
            <span>{{
              $t("screen.heaviest", {
                fish: heaviest.name,
                boat: heaviest.boat_number,
              })
            }}</span>
          </div>
        </div>
        <h2>{{ $t("screen.catch") }}</h2>
        <p v-if="!summary.totalWeight" class="screen__none">
          {{ $t("screen.no-fish") }}
        </p>
        <ul v-else class="screen__bars">
          <li
            v-for="(fish, i) in summary.species"
            :key="fish.name"
            :style="{ '--i': i }"
          >
            <span class="screen__bar-name">{{ fish.name }}</span>
            <span aria-hidden="true" class="screen__bar">
              <span
                :style="{
                  width: fish.share + '%',
                  background: fish.color || '#7cc4ee',
                }"
              ></span>
            </span>
            <span class="fs-num screen__item-points"
              >{{ formatKg(fish.weight, lang) }} kg</span
            >
          </li>
        </ul>
      </section>

      <footer class="screen__foot">
        <span v-if="publicUrl" class="screen__link"
          >{{ $t("screen.on-phone") }} <strong>{{ publicUrl }}</strong></span
        >
        <span
          v-if="settings.views.length > 1"
          class="screen__tabs"
          role="tablist"
          :aria-label="$t('screen.views')"
        >
          <button
            v-for="v in settings.views"
            :key="v"
            type="button"
            role="tab"
            :aria-selected="v === view"
            class="screen__tab"
            :class="{ 'screen__tab--on': v === view }"
            @click="show(v)"
          >
            {{ $t(`screen.view-${v}`) }}
          </button>
        </span>
        <span v-if="updatedAt" class="screen__updated">{{
          $t("results-page.updated-at", { time: updatedAt })
        }}</span>
        <span class="screen__controls">
          <v-menu
            v-model="settingsOpen"
            :close-on-content-click="false"
            location="top end"
            :attach="root"
          >
            <template #activator="{ props: activator }">
              <button
                v-bind="activator"
                type="button"
                class="screen__btn"
                :title="$t('screen.settings')"
                :aria-label="$t('screen.settings')"
              >
                <v-icon icon="mdi-cog-outline" size="1em" />
              </button>
            </template>
            <v-card class="screen__settings" :title="$t('screen.settings')">
              <v-card-text class="d-flex flex-column ga-2">
                <span class="font-weight-bold">{{ $t("screen.views") }}</span>
                <v-checkbox
                  v-for="v in available"
                  :key="v"
                  :model-value="settings.views.includes(v)"
                  :label="$t(`screen.view-${v}`)"
                  :disabled="
                    settings.views.length === 1 && settings.views.includes(v)
                  "
                  density="compact"
                  hide-details
                  @update:model-value="(on) => toggleView(v, on)"
                />
                <v-switch
                  :model-value="settings.cycle"
                  :label="$t('screen.cycle')"
                  :disabled="settings.views.length < 2"
                  color="results"
                  inset
                  hide-details
                  @update:model-value="(on) => update({ cycle: on })"
                />
                <v-select
                  :model-value="settings.seconds"
                  :items="intervals"
                  :label="$t('screen.every')"
                  :disabled="!settings.cycle || settings.views.length < 2"
                  density="comfortable"
                  hide-details
                  @update:model-value="(s) => update({ seconds: s })"
                />
                <span class="fs-muted text-body-small">{{
                  $t("screen.keys-help")
                }}</span>
              </v-card-text>
            </v-card>
          </v-menu>
          <button
            v-if="!isFullscreen"
            type="button"
            class="screen__btn"
            :title="$t('screen.fullscreen')"
            :aria-label="$t('screen.fullscreen')"
            @click="enterFullscreen"
          >
            <v-icon icon="mdi-fullscreen" size="1.2em" />
          </button>
          <router-link
            v-if="!isFullscreen && backTo"
            :to="backTo"
            class="screen__btn"
            :title="$t('screen.close')"
            :aria-label="$t('screen.close')"
          >
            <v-icon icon="mdi-close" size="1.1em" />
          </router-link>
        </span>
      </footer>
    </template>
  </div>
</template>

<script setup>
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { useMainStore } from "@/store";
import CatchCells from "@/components/screen/CatchCells.vue";
import { useBigScreen } from "@/composables/useBigScreen";
import { useCupStandings } from "@/composables/useCupStandings";
import { useCompetitionClock } from "@/composables/useCompetitionClock";
import { useLiveEvents } from "@/composables/useLiveEvents";
import { useLivePolling } from "@/composables/useLivePolling";
import { usePageTitle } from "@/composables/usePageTitle";
import CompetitionService from "@/services/CompetitionService";
import { competitionStatus } from "@/utils/competitionStatus";
import {
  COLUMN_GAP,
  SCREEN_INTERVALS,
  availableViews,
  catchColumns,
  columnsOf,
  fitColumns,
  nextView,
  numberWidth,
  pageCount,
  pageRows,
  latestWeighed,
  screenSettings,
  topFishesBySpecies,
} from "@/utils/bigScreen";
import { oneAtATime } from "@/utils/oneAtATime";
import { competitionSummary, formatKg } from "@/utils/overview";
import { competitionPath } from "@/utils/routes";
import { absoluteUrl } from "@/utils/share";

defineOptions({ name: "BigScreen" });

// The server tells about changes right away; the timed refresh is the
// backup, and more frequent while there is no connection to listen to.
const REFRESH_MS = 15000;
const BACKUP_REFRESH_MS = 60000;
const PAGE_MS = 12000;
const PAGE_SIZE = 10; // until the screen has been measured
const SETTINGS_KEY = "screen-settings";

const route = useRoute();
const router = useRouter();
const store = useMainStore();
const { t, locale } = useI18n();
const id = computed(() => String(route.params.id));

const {
  competition,
  results,
  fishes,
  loading,
  error,
  lastUpdated,
  fresh,
  counts,
  leaderboard,
  biggest,
  load,
} = useBigScreen();
const { now, clock } = useCompetitionClock(competition);
usePageTitle(() => competition.value?.name);

const lang = computed(() => (locale.value === "fi" ? "fi-FI" : "en-GB"));
const status = computed(() => competitionStatus(competition.value, now.value));
const isCup = computed(() => !!competition.value?.isCupCompetition);
const boardTitle = computed(() =>
  status.value.key === "finished"
    ? t("screen.final-results")
    : t("screen.standings"),
);
const figures = computed(() => [
  { key: "boats", value: counts.value.boats, label: "screen.boats" },
  { key: "water", value: counts.value.onWater, label: "screen.on-water" },
  { key: "weighed", value: counts.value.weighed, label: "screen.weighed" },
]);
// gold, silver and bronze for the first three
const medal = (placement) =>
  placement >= 1 && placement <= 3
    ? `screen__medal screen__medal--${placement}`
    : undefined;
const shown = (v) => v && v !== "-";
const format = (n) => Number(n || 0).toLocaleString("fi-FI");
const time = (d) =>
  new Date(d).toLocaleTimeString(lang.value, {
    hour: "2-digit",
    minute: "2-digit",
  });
const meta = computed(() =>
  [competition.value.locality, competition.value.cup_name]
    .filter(Boolean)
    .join(" · "),
);
const updatedAt = computed(() =>
  lastUpdated.value ? time(lastUpdated.value) : "",
);
// spectators can follow on their phones when the results are public
const publicUrl = computed(() =>
  competition.value?.isPublic
    ? absoluteUrl(
        router.resolve({ name: "PublicResults", params: { id: id.value } })
          .href,
      ).replace(/^https?:\/\//, "")
    : "",
);
// the organizer gets back to the competition; a TV has nowhere to go
const backTo = computed(() =>
  store.logged_in ? competitionPath(id.value, "results") : null,
);
// as many of the latest weighings as fit next to the biggest fish
const sideFit = ref(4);
const latest = computed(() => latestWeighed(results.value, sideFit.value));
const summary = computed(() =>
  competitionSummary(competition.value, results.value),
);
// the heaviest single fish of the competition
const heaviest = computed(
  () => [...biggest.value].sort((a, b) => b.weight - a.weight)[0] ?? null,
);
const topFishes = computed(() =>
  topFishesBySpecies(fishes.value, competition.value?.fishes ?? []),
);

// ---- settings (kept in this browser) and the view on show ----
function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
  } catch {
    return null;
  }
}
const available = computed(() => availableViews(competition.value));
const saved = ref(readSaved());
const settings = computed(() => screenSettings(saved.value, available.value));
const intervals = computed(() =>
  SCREEN_INTERVALS.map((s) => ({
    value: s,
    title: t("screen.seconds", { n: s }),
  })),
);
const settingsOpen = ref(false);

function update(changes) {
  saved.value = { ...settings.value, ...changes };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(saved.value));
}
function toggleView(v, on) {
  const views = on
    ? [...settings.value.views, v]
    : settings.value.views.filter((x) => x !== v);
  update({ views });
}

// ---- rows per page: as many as fit above the footer on this screen ----
const fit = ref(PAGE_SIZE);
/**
 * How many rows like the list's fit in `space` pixels: each row is its
 * height plus the gap to the next (measured from two rows), and the last
 * row needs no gap below it.
 */
function rowsThatFit(list, selector, space) {
  // offsets, not rects: rows may be mid-animation (moved by a transform)
  const [first, second] = list.querySelectorAll(selector);
  const height = first.offsetHeight;
  const step = second ? second.offsetTop - first.offsetTop : height * 1.25;
  return Math.floor((space + (step - height)) / step);
}

/** A row's top on the page, without the transform of its animation. */
function rowTop(row) {
  const parent = row.offsetParent;
  return parent
    ? parent.getBoundingClientRect().top + row.offsetTop
    : row.getBoundingClientRect().top;
}

// lists stay hidden until the first measurement, so the rows don't jump
const measured = ref(false);
function measureFit() {
  const area = root.value?.querySelector("[data-fit-area]");
  // not a list that is fading out (a page or row count just changed)
  const list = area?.querySelector('[data-fit-list]:not([class*="-leave-"])');
  const row = list?.querySelector("[data-fit-row]");
  if (!area || !list || !row) {
    // nothing to fit: a view without a list, or one with no rows yet
    if (competition.value && (!area || area.querySelector(".screen__none"))) {
      measured.value = true;
    }
    return;
  }
  // with breathing room above the footer
  const space = area.getBoundingClientRect().bottom - rowTop(row) - 4;
  const rows = Math.max(3, rowsThatFit(list, "[data-fit-row]", space));
  if (rows !== fit.value) {
    fit.value = rows;
    page.value = 0;
    // shown once a measurement confirms the count (the first time the
    // unmeasured list is still fading away)
    return;
  }
  measured.value = true;
}
function measureSide() {
  const side = root.value?.querySelector("[data-side]");
  const list = side?.querySelector("[data-side-list]");
  const row = list?.querySelector("li");
  if (!side || !list || !row) return;
  const after = side.querySelector("[data-side-after]");
  const gap = parseFloat(getComputedStyle(side).rowGap) || 0;
  const space =
    side.getBoundingClientRect().bottom -
    list.getBoundingClientRect().top -
    (after ? after.getBoundingClientRect().height + gap : 0);
  const rows = Math.min(6, Math.max(1, rowsThatFit(list, "li", space)));
  if (rows !== sideFit.value) sideFit.value = rows;
}

// room for the views with every placement
const allRoom = ref({ width: 0, height: 0, text: 16 });
function measureAllRoom() {
  const area = root.value?.querySelector("[data-all-area]");
  if (!area) return;
  allRoom.value = {
    width: area.clientWidth,
    height: area.clientHeight,
    text: parseFloat(getComputedStyle(root.value).fontSize),
  };
}

// the overview's list: its width in ems of its own text (0.9em)
const listWidth = ref(0);
function measureList() {
  const area = root.value?.querySelector("[data-fit-area]");
  if (!area) return;
  const text = parseFloat(getComputedStyle(root.value).fontSize) * 0.9;
  listWidth.value = area.clientWidth / text;
}

// again after a new view has faded in (out-in transition)
const measureAll = () => {
  measureList();
  measureFit();
  measureSide();
  measureAllRoom();
};
const remeasure = () => {
  nextTick(() => requestAnimationFrame(measureAll));
  setTimeout(measureAll, 900);
};

const view = ref("overview");
const page = ref(0);
let lastSwitch = Date.now();
function show(v) {
  view.value = v;
  page.value = 0;
  lastSwitch = Date.now();
}
// a view taken out of the settings is not shown any more
watch(
  () => settings.value.views,
  (views) => {
    if (!views.includes(view.value)) show(views[0]);
  },
  { immediate: true },
);

// ---- pages inside a view: a long list turns pages by itself ----
const pages = computed(() => pageCount(leaderboard.value, fit.value));
const shownRows = computed(() =>
  pageRows(leaderboard.value, page.value, fit.value),
);
// ---- each boat's catch, in columns as wide as their numbers need ----
const catchSpecies = computed(() =>
  catchColumns(leaderboard.value, competition.value?.fishes ?? []),
);
const pointsWidth = computed(() =>
  Math.max(
    3.5, // the label
    ...leaderboard.value.map((r) => numberWidth(r.total_points)),
  ),
);
const pointsStyle = computed(() => ({ "--points": pointsWidth.value }));
const catchWidth = computed(() =>
  catchSpecies.value.reduce((sum, s) => sum + s.width, 0),
);
// in the overview only when the names have room next to it (7.4: place,
// boat and gaps), not on phones or with very many species
const overviewCatch = computed(
  () =>
    catchSpecies.value.length > 0 &&
    listWidth.value - 7.4 - pointsWidth.value - catchWidth.value >= 10,
);
// the views with every placement on one page, when the boats fit
const board = computed(() => {
  if (view.value === "all" || view.value === "standings") {
    const species = view.value === "standings" ? catchSpecies.value : null;
    return {
      title: boardTitle.value,
      empty: t("screen.no-results"),
      pointsLabel: t("screen.col-points-short"),
      species,
      // the catch with its gaps, and points longer than usual
      extra: species ? catchWidth.value + pointsWidth.value - 2.75 : 0,
      note: species && t("results-page.points-help"),
      rows: leaderboard.value.map((r) => ({
        key: String(r._id),
        placement: r.placement,
        boat: r.boat_number,
        name: r.captain_name,
        locality: r.locality,
        points: r.total_points,
        result: r,
      })),
    };
  }
  if (view.value === "cup") {
    return {
      title: t("screen.cup-standings", { cup: competition.value.cup_name }),
      empty: cupLoading.value
        ? t("screen.loading")
        : t("screen.no-cup-results"),
      pointsLabel: t("screen.col-cup"),
      note: t("screen.cup-note"),
      rows: cupRows.value.map((r) => ({
        key: `cup-${r.boat_number}`,
        placement: r.final_placement,
        boat: r.boat_number,
        name: r.captain_name,
        locality: r.locality,
        points: r.final_cup_points,
      })),
    };
  }
  return null;
});
const boardFit = computed(() =>
  fitColumns(board.value?.rows.length ?? 0, allRoom.value, board.value?.extra),
);
const boardColumns = computed(() => {
  const { columns, rows } = boardFit.value;
  return columnsOf(
    pageRows(board.value?.rows ?? [], page.value, columns * rows),
    rows,
  );
});
const boardStyle = computed(() => ({
  fontSize: `${boardFit.value.text}px`,
  gridTemplateColumns: `repeat(${boardFit.value.columns}, minmax(0, 1fr))`,
  columnGap: `${COLUMN_GAP}em`,
  ...pointsStyle.value,
}));
const pagesOfView = computed(
  () =>
    ({
      overview: pages.value,
      all: boardFit.value.pages,
      standings: boardFit.value.pages,
      cup: boardFit.value.pages,
    })[view.value] ?? 1,
);

// one timer turns pages and moves to the next view: a view stays at least
// its interval, and long enough to show each of its pages once
const ticker = setInterval(() => {
  const due = Date.now() - lastSwitch >= settings.value.seconds * 1000;
  const lastPage = page.value >= pagesOfView.value - 1;
  const cycling = settings.value.cycle && settings.value.views.length > 1;
  if (cycling && due && lastPage) {
    show(nextView(settings.value.views, view.value));
  } else if (pagesOfView.value > 1) {
    page.value = (page.value + 1) % pagesOfView.value;
  }
}, PAGE_MS);

// arrow keys change the view by hand
function onKey(event) {
  if (settingsOpen.value) return;
  if (event.key === "ArrowRight") {
    show(nextView(settings.value.views, view.value));
  } else if (event.key === "ArrowLeft") {
    show(nextView(settings.value.views, view.value, -1));
  }
}

// ---- refreshing ----
load(id.value);
const refresh = oneAtATime(() => load(id.value, { quiet: true }));
const { connected } = useLiveEvents(
  () =>
    competition.value && CompetitionService.eventsUrl(competition.value._id),
  () => {
    refresh();
    if (cupWanted.value) refreshCup();
  },
);
useLivePolling(refresh, {
  active: () => !!competition.value,
  intervalMs: () => (connected.value ? BACKUP_REFRESH_MS : REFRESH_MS),
});

// ---- cup standings, only while the cup view is in use ----
const cup = useCupStandings({
  publicOnly: !store.logged_in,
  reportMissing: false,
});
cup.showUnfinishedCompetitions.value = true; // today's counts too
const cupLoading = cup.loading;
const cupRows = computed(() => cup.standings.value);
const cupWanted = computed(
  () => isCup.value && settings.value.views.includes("cup"),
);
function loadCup() {
  if (competition.value?.cup_id) return cup.load(competition.value.cup_id);
  return Promise.resolve();
}
const refreshCup = oneAtATime(loadCup);
watch(cupWanted, (wanted) => wanted && refreshCup(), { immediate: true });
useLivePolling(refreshCup, {
  active: cupWanted,
  intervalMs: BACKUP_REFRESH_MS,
});

// ---- fullscreen; the controls hide when the mouse rests ----
const root = ref(null);
const isFullscreen = ref(false);
const controlsVisible = ref(true);
let hideTimer = null;
function showControls() {
  controlsVisible.value = true;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    if (!settingsOpen.value) controlsVisible.value = false;
  }, 3000);
}
function onFullscreenChange() {
  isFullscreen.value = !!document.fullscreenElement;
  showControls();
}
async function enterFullscreen() {
  try {
    await (root.value ?? document.documentElement).requestFullscreen();
  } catch (err) {
    console.error(err.message);
  }
}
let resizeObserver = null;
watch(
  [
    view,
    fit, // check the new count once its page is in
    () => leaderboard.value.length,
    () => cupRows.value.length,
    () => biggest.value.length,
  ],
  remeasure,
);
onMounted(() => {
  resizeObserver = new ResizeObserver(remeasure);
  if (root.value) resizeObserver.observe(root.value);
  remeasure();
  document.addEventListener("fullscreenchange", onFullscreenChange);
  document.addEventListener("keydown", onKey);
});
onBeforeUnmount(() => {
  clearInterval(ticker);
  resizeObserver?.disconnect();
  clearTimeout(hideTimer);
  document.removeEventListener("fullscreenchange", onFullscreenChange);
  document.removeEventListener("keydown", onKey);
});
</script>

<style scoped>
/* A scoreboard for the venue: read from across the room, on any TV.
   Thin lines and big figures, no cards. Exactly one screen tall: long
   lists turn pages instead of running under the footer. */
.screen {
  --line: rgba(195, 213, 224, 0.18);
  --soft: #a9becb;
  --gold: #f2c46d;
  height: 100vh;
  overflow: hidden;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  background: #0b1f2d;
  color: #ffffff;
  font-size: clamp(16px, 1.6vw, 34px);
}
.screen__empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 24px;
}
.screen h1,
.screen h2,
.screen h3,
.screen p {
  margin: 0;
}
/* ---- header: name on the left, figures and the clock on the right ---- */
.screen__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 2vw;
  padding: 2vh 3vw;
  background: #13344a;
  border-bottom: 3px solid var(--gold);
}
.screen__title {
  min-width: 0;
}
.screen__title h1 {
  font-size: 1.9em;
  line-height: 1.1;
}
.screen__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0 1.2em;
  color: #c3d5e0;
}
.screen__status {
  font-weight: 700;
  color: var(--gold);
}
.screen__status--grey {
  color: #c3d5e0;
}
.screen__figures {
  display: flex;
  flex: 0 0 auto;
  margin: 0;
}
.screen__figure {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0 1.1em;
  border-left: 1px solid var(--line);
  color: #c3d5e0;
  white-space: nowrap;
}
.screen__figure:last-child {
  padding-right: 0;
}
.screen__figure .fs-num {
  font-family: var(--fs-display);
  font-size: 2em;
  font-weight: 700;
  line-height: 1.1;
  color: #ffffff;
}
.screen__figure > span:last-child {
  font-size: 0.75em;
}
.screen__figure--water .fs-num {
  color: #7cc4ee;
}
.screen__figure--weighed .fs-num {
  color: #9fd38a;
}
/* ---- the area that changes ---- */
.screen__main,
.screen__full {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  margin: 2vh 3vw 1vh;
}
.screen__main {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  gap: 2.4vw;
}
.screen__board {
  min-height: 0;
  overflow: hidden;
}
.screen__side {
  display: flex;
  flex-direction: column;
  gap: 2.5vh;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  padding-left: 2.4vw;
  border-left: 1px solid var(--line);
}
.screen__section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1em;
}
.screen h2 {
  font-size: 1.25em;
  line-height: 1.2;
  margin-bottom: 0.35em;
}
.screen__page,
.screen__none,
.screen__unit,
.screen__note {
  color: var(--soft);
}
.screen__unit,
.screen__note {
  font-size: 0.75em;
}
.screen .screen__note {
  margin-top: 0.7em;
}
/* ---- lists: one line per boat, a thin line between them ---- */
.screen__rows,
.screen__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}
.screen__row,
.screen__list li {
  display: flex;
  align-items: center;
  gap: 0.8em;
  padding: 0.3em 0;
  border-top: 1px solid var(--line);
}
/* the overview: a little smaller, so that more boats fit */
.screen__board .screen__row {
  box-sizing: border-box;
  height: 1.75em;
  padding: 0;
  font-size: 0.9em;
}
.screen__row .screen__medal {
  width: 1.45em;
  height: 1.45em;
}
.screen__row--head {
  border-top: 0;
  padding-top: 0;
}
.screen__row--head,
.screen__all-head {
  font-weight: 500;
  color: var(--soft);
}
.screen__row--head > span,
.screen__all-head > span {
  font-size: 0.75em;
}
/* the cells keep their width in the smaller text of the labels */
.screen__place,
.screen__boat {
  flex: 0 0 auto;
  width: 2.1em;
  text-align: center;
}
.screen__row--head .screen__place,
.screen__row--head .screen__boat {
  width: 2.8em;
}
.screen__place {
  font-weight: 700;
}
/* medals: the same colours as in the app's result tables */
.screen__medal {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.55em;
  height: 1.55em;
  border-radius: 50%;
  line-height: 1;
}
.screen__medal--1 {
  background: #f2c46d;
  color: #3b2604;
}
.screen__medal--2 {
  background: #d5dde2;
  color: #1f2d36;
}
.screen__medal--3 {
  background: #e3b58f;
  color: #43230b;
}
.screen__boat {
  color: var(--soft);
}
.screen__name {
  display: flex;
  align-items: baseline;
  gap: 0.7em;
  flex: 1 1 0;
  min-width: 0;
  white-space: nowrap;
}
.screen__name > * {
  overflow: hidden;
  text-overflow: ellipsis;
}
.screen__name strong {
  flex: 0 1 auto;
  min-width: 0;
}
.screen__name > span {
  flex: 1 1 0;
  min-width: 0;
  font-size: 0.75em;
  color: var(--soft);
}
/* name above, details below: the fish lists */
.screen__name--stacked {
  flex-direction: column;
  align-items: stretch;
  gap: 0;
  line-height: 1.25;
}
.screen__name--stacked > span {
  flex: 0 0 auto;
}
.screen__points,
.screen__item-points {
  flex: 0 0 auto;
  text-align: right;
}
.screen__points {
  width: calc(var(--points) * 1em);
}
/* the latest weighings: a little smaller, for whole names */
.screen__latest .screen__row,
.screen__latest .screen__list {
  font-size: 0.9em;
}
.screen__latest .screen__row,
.screen__latest .screen__list li {
  gap: 0.6em;
}
/* a medal does not make its row taller */
.screen__latest .screen__medal {
  margin-block: -0.2em;
}
.screen__time {
  flex: 0 0 auto;
  width: 3em;
  color: var(--soft);
}
.screen__row--head .screen__time {
  width: calc(3em / 0.75);
}
.screen__latest .screen__row--head .screen__place {
  font-weight: inherit;
}
.screen__row--head .screen__points {
  width: calc(var(--points) * 1em / 0.75);
}
.screen__row:not(.screen__row--head) .screen__points,
.screen__item-points,
.screen__all-row .screen__points {
  font-weight: 700;
}
/* a boat weighed just now: a gold line and a soft glow on the left, which
   ease in once, stay for a while and fade away (0 = none, 1 = full) */
@property --screen-fresh {
  syntax: "<number>";
  inherits: false;
  initial-value: 0;
}
.screen__rows > li,
.screen__list > li,
.screen__all-row {
  --glow:
    linear-gradient(
        rgba(242, 196, 109, var(--screen-fresh)),
        rgba(242, 196, 109, var(--screen-fresh))
      )
      left center / 3px calc(var(--screen-fresh) * 100%) no-repeat,
    linear-gradient(
        90deg,
        rgba(242, 196, 109, calc(var(--screen-fresh) * 0.24)),
        rgba(242, 196, 109, 0) 80%
      )
      no-repeat;
  transition: --screen-fresh 2.5s ease-in-out;
}
.screen__rows > li,
.screen__all-row {
  background: var(--glow);
}
/* the side lists start with text: the glow begins a little outside it */
.screen__list > li {
  position: relative;
  isolation: isolate;
}
.screen__list > li::before {
  content: "";
  position: absolute;
  inset: 0 0 0 -0.5em;
  z-index: -1;
  background: var(--glow);
}
.screen__rows > .screen__row--fresh,
.screen__list > .screen__item--fresh,
.screen__all-row.screen__row--fresh {
  --screen-fresh: 1;
  transition-duration: 1s;
}
/* a boat new to the list starts without the glow */
@starting-style {
  .screen__rows > .screen__row--fresh,
  .screen__list > .screen__item--fresh,
  .screen__all-row.screen__row--fresh {
    --screen-fresh: 0;
  }
}
.screen__swatch {
  width: 0.45em;
  height: 1.5em;
  border-radius: 2px;
  flex: 0 0 auto;
}
/* ---- every placement at once: the text and the number of columns
   follow the number of boats (fitColumns) ---- */
.screen__all {
  display: flex;
  flex-direction: column;
}
.screen__all-columns {
  flex: 1;
  min-height: 0;
  display: grid;
  align-content: start;
}
.screen__all-column {
  min-width: 0;
  max-width: 44em;
}
.screen__all-column ol {
  list-style: none;
  margin: 0;
  padding: 0;
}
.screen__all-head,
.screen__all-row {
  display: flex;
  align-items: center;
  gap: 0.5em;
  box-sizing: border-box;
  height: 1.4em;
  line-height: 1.2;
}
.screen__all-row {
  border-top: 1px solid var(--line);
}
.screen__all-row .screen__medal {
  width: 1.35em;
  height: 1.35em;
  font-size: 0.9em;
}
.screen__all .screen__points {
  width: auto;
}
.screen__all-head .screen__place,
.screen__all-head .screen__boat {
  width: 2.8em;
}
/* with the catch: the points as wide on every row, so the columns line up */
.screen__all--fish .screen__all-column {
  max-width: none;
}
.screen__all--fish .screen__points {
  width: calc(var(--points) * 1em + 0.25em);
}
.screen__all--fish .screen__all-head .screen__points {
  width: calc((var(--points) * 1em + 0.25em) / 0.75);
}
/* ---- biggest fish: a column per species under its colour ---- */
.screen__cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(16em, 1fr));
  gap: 3vh 2.4vw;
}
.screen__card h3 {
  padding-bottom: 0.3em;
  border-bottom: 4px solid var(--species, #7cc4ee);
  font-size: 1.15em;
}
.screen__card li:first-child {
  border-top: 0;
}
.screen__card li {
  padding: 0.5em 0;
}
.screen__card strong {
  white-space: normal;
}
/* ---- statistics: a strip of figures, then the catch by species ---- */
.screen__tiles {
  display: grid;
  /* one row on a TV, so the catch bars fit below */
  grid-template-columns: repeat(auto-fit, minmax(8em, 1fr));
  gap: 2vh 0;
  margin-bottom: 3.5vh;
}
.screen__tile {
  display: flex;
  flex-direction: column;
  padding: 0 1em;
  border-left: 1px solid var(--line);
  color: #c3d5e0;
}
.screen__tile > span:last-child {
  font-size: 0.75em;
}
.screen__tile .fs-num {
  font-family: var(--fs-display);
  font-size: 1.9em;
  font-weight: 700;
  line-height: 1.2;
  color: #ffffff;
}
.screen__tile--water .fs-num {
  color: #7cc4ee;
}
.screen__tile--weighed .fs-num {
  color: #9fd38a;
}
.screen__bars {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6em;
}
.screen__bars li {
  display: grid;
  grid-template-columns: 8em 1fr 6em;
  align-items: center;
  gap: 1em;
}
.screen__bar-name {
  font-weight: 700;
}
.screen__bar {
  height: 1.3em;
  background: rgba(195, 213, 224, 0.08);
}
.screen__bar span {
  display: block;
  height: 100%;
}
/* ---- footer: one line, never grows over the lists ---- */
.screen__foot {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 1.5em;
  min-width: 0;
  height: max(44px, 3.4em);
  margin: 0 3vw 0.5vh;
  border-top: 1px solid var(--line);
  font-size: 0.75em;
  white-space: nowrap;
  color: var(--soft);
}
.screen__link {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.screen__link strong {
  color: #ffffff;
}
.screen__updated {
  margin-left: auto;
}
.screen__tabs {
  display: flex;
  flex: 0 0 auto;
  align-self: stretch;
  gap: 1.3em;
}
.screen__tab,
.screen__btn {
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: none;
  cursor: pointer;
}
/* the open view: a gold line on the footer's edge */
.screen__tab {
  margin-top: -1px;
  padding: 0 0 3px;
  border-top: 3px solid transparent;
}
.screen__tab:hover,
.screen__btn:hover {
  color: #ffffff;
}
.screen__tab--on {
  border-top-color: var(--gold);
  color: #ffffff;
  font-weight: 700;
}
.screen__controls {
  display: flex;
  flex: 0 0 auto;
  gap: 0.3em;
}
.screen__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 40px;
  height: 40px;
  font-size: max(20px, 1.4em);
}
.screen__tab:focus-visible,
.screen__btn:focus-visible {
  outline: 3px solid var(--gold);
  outline-offset: 2px;
}
.screen__settings {
  min-width: 300px;
}
@media (max-width: 1000px) {
  .screen__top {
    flex-wrap: wrap;
  }
  .screen__figure:first-child {
    padding-left: 0;
    border-left: 0;
  }
  .screen__link,
  .screen__updated {
    display: none;
  }
  .screen__tabs {
    flex: 1 1 auto;
    min-width: 0;
    overflow-x: auto;
  }
}
@media (max-width: 700px) {
  .screen__main {
    grid-template-columns: minmax(0, 1fr);
  }
  /* phones: the standings only, the other lists have their own views */
  .screen__side,
  .screen__name:not(.screen__name--stacked) > span {
    display: none;
  }
  .screen__full {
    overflow-y: auto;
  }
  .screen__figure {
    padding: 0 0.7em;
  }
  .screen__figure .fs-num {
    font-size: 1.5em;
  }
}
/* in fullscreen the controls hide while the mouse rests, which leaves
   room for the whole address of the public results */
.screen--idle .screen__controls,
.screen--idle .screen__tabs {
  display: none;
}
.screen--idle {
  cursor: none;
}
/* ---- motion: a new view fades in, its rows rise one after another.
   Plain CSS animations on mount (a new view or page is a new element),
   so nothing waits on a leaving element. ---- */
.screen__main,
.screen__full,
.screen__all-columns {
  animation: screen-fade 0.6s cubic-bezier(0.2, 0.7, 0.2, 1) both;
}
@keyframes screen-fade {
  from {
    opacity: 0;
  }
}
[data-fit-row],
.screen__card,
.screen__bars > li {
  animation: screen-rise 0.6s cubic-bezier(0.2, 0.7, 0.2, 1) both;
  animation-delay: calc(var(--i, 0) * 40ms + 80ms);
}
@keyframes screen-rise {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
}
/* catch bars fill up */
.screen__bar span {
  animation: screen-grow 1s cubic-bezier(0.2, 0.7, 0.2, 1) both;
  animation-delay: calc(var(--i, 0) * 90ms + 200ms);
}
@keyframes screen-grow {
  from {
    width: 0;
  }
}
/* a live change inside a page: rows glide to their new place */
.screen__rows {
  position: relative;
}
.screen__rows > .screen-row-move {
  transition:
    transform 0.8s cubic-bezier(0.2, 0.7, 0.2, 1),
    --screen-fresh 1s ease-in-out;
}
.screen__rows > .screen-row-enter-active {
  transition:
    opacity 0.6s ease-out,
    transform 0.6s ease-out,
    --screen-fresh 1s ease-in-out;
}
.screen__rows > .screen-row-leave-active {
  position: absolute;
  left: 0;
  right: 0;
  transition: opacity 0.4s ease-in;
}
.screen-row-enter-from {
  opacity: 0;
  transform: translateY(14px);
}
.screen-row-leave-to {
  opacity: 0;
}
/* a count that changes fades to its new value */
.screen-num-enter-active,
.screen-num-leave-active {
  transition:
    opacity 0.35s ease,
    transform 0.35s ease;
}
.screen-num-enter-from {
  opacity: 0;
  transform: translateY(-0.3em);
}
.screen-num-leave-to {
  opacity: 0;
  transform: translateY(0.3em);
}
@media (prefers-reduced-motion: reduce) {
  .screen__rows > li,
  .screen__list > li,
  .screen__all-row,
  .screen__rows > .screen-row-move,
  .screen__rows > .screen-row-enter-active,
  .screen__rows > .screen-row-leave-active,
  .screen-num-enter-active,
  .screen-num-leave-active {
    transition: none;
  }
  .screen__main,
  .screen__full,
  .screen__all-columns,
  [data-fit-row],
  .screen__card,
  .screen__bars > li,
  .screen__bar span {
    animation: none !important;
  }
}
.screen--measuring [data-fit-list] {
  visibility: hidden;
}
</style>
