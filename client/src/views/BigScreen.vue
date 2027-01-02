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
          :style="{ '--points': pointsWidth }"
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
              :key="`${rows}-${page % pages}`"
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
                <ScreenPlace :placement="row.placement" />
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
                  formatNumber(row.total_points)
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
                <ScreenPlace :placement="row.placement" />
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
                  >{{ formatNumber(fish.weight) }} g</span
                >
              </li>
            </ul>
          </section>
        </aside>
      </main>

      <ScreenBoard
        v-else-if="board"
        :key="view"
        :board="board"
        :fit="boardFit"
        :page="page"
        :points-width="pointsWidth"
        :fresh="fresh"
      />
      <ScreenBiggest v-else-if="view === 'biggest'" :species="topFishes" />
      <ScreenCatch
        v-else-if="view === 'catch'"
        :competition="competition"
        :results="results"
        :counts="counts"
        :biggest="biggest"
      />

      <footer class="screen__foot">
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
          <ScreenSettings
            v-model:open="settingsOpen"
            :settings="settings"
            :available="available"
            :attach="root"
            @update="update"
          />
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
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { useMainStore } from "@/store";
import CatchCells from "@/components/screen/CatchCells.vue";
import ScreenBiggest from "@/components/screen/ScreenBiggest.vue";
import ScreenBoard from "@/components/screen/ScreenBoard.vue";
import ScreenCatch from "@/components/screen/ScreenCatch.vue";
import ScreenPlace from "@/components/screen/ScreenPlace.vue";
import ScreenSettings from "@/components/screen/ScreenSettings.vue";
import { useBigScreen } from "@/composables/useBigScreen";
import { useCupStandings } from "@/composables/useCupStandings";
import { useCompetitionClock } from "@/composables/useCompetitionClock";
import { useFullscreen } from "@/composables/useFullscreen";
import { useLiveEvents } from "@/composables/useLiveEvents";
import { useLivePolling } from "@/composables/useLivePolling";
import { usePageTitle } from "@/composables/usePageTitle";
import { useScreenFit } from "@/composables/useScreenFit";
import { useScreenViews } from "@/composables/useScreenViews";
import CompetitionService from "@/services/CompetitionService";
import { competitionStatus } from "@/utils/competitionStatus";
import {
  catchColumns,
  fitColumns,
  latestWeighed,
  numberWidth,
  pageCount,
  pageRows,
  topFishesBySpecies,
} from "@/utils/bigScreen";
import { formatNumber } from "@/utils/format";
import { language } from "@/utils/language";
import { oneAtATime } from "@/utils/oneAtATime";
import { competitionPath } from "@/utils/routes";

defineOptions({ name: "BigScreen" });

// The server tells about changes right away; the timed refresh is the
// backup, and more frequent while there is no connection to listen to.
const REFRESH_MS = 15000;
const BACKUP_REFRESH_MS = 60000;

const route = useRoute();
const store = useMainStore();
const { t } = useI18n();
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
const cup = useCupStandings({ publicOnly: !store.logged_in });
cup.showUnfinishedCompetitions.value = true; // today's counts too
const cupLoading = cup.loading;
const cupRows = computed(() => cup.standings.value);

// ---- the header and the footer ----
const status = computed(() => competitionStatus(competition.value, now.value));
const figures = computed(() => [
  { key: "boats", value: counts.value.boats, label: "screen.boats" },
  { key: "water", value: counts.value.onWater, label: "screen.on-water" },
  { key: "weighed", value: counts.value.weighed, label: "screen.weighed" },
]);
const meta = computed(() =>
  [competition.value.locality, competition.value.cup_name]
    .filter(Boolean)
    .join(" · "),
);
const time = (d) =>
  new Date(d).toLocaleTimeString(language.value, {
    hour: "2-digit",
    minute: "2-digit",
  });
const updatedAt = computed(() =>
  lastUpdated.value ? time(lastUpdated.value) : "",
);
// the organizer gets back to the competition; a TV has nowhere to go
const backTo = computed(() =>
  store.logged_in ? competitionPath(id.value, "results") : null,
);

// ---- the view on show, and how much fits in it ----
const root = ref(null);
const settingsOpen = ref(false);
const { available, settings, update, view, page, show } = useScreenViews(
  competition,
  { pages: () => pagesOfView.value, paused: () => settingsOpen.value },
);
const { isFullscreen, controlsVisible, showControls, enterFullscreen } =
  useFullscreen(root, { inUse: () => settingsOpen.value });
const { rows, sideRows, listWidth, allRoom, measured } = useScreenFit(root, {
  ready: () => !!competition.value,
  onRows: () => (page.value = 0),
  again: [
    view,
    () => leaderboard.value.length,
    () => cupRows.value.length,
    () => biggest.value.length,
  ],
});

// ---- the overview: a long list turns pages by itself ----
const boardTitle = computed(() =>
  status.value.key === "finished"
    ? t("screen.final-results")
    : t("screen.standings"),
);
const pages = computed(() => pageCount(leaderboard.value, rows.value));
const shownRows = computed(() =>
  pageRows(leaderboard.value, page.value, rows.value),
);
// as many of the latest weighings as fit next to the biggest fish
const latest = computed(() => latestWeighed(results.value, sideRows.value));
const topFishes = computed(() =>
  topFishesBySpecies(fishes.value, competition.value?.fishes ?? []),
);

// each boat's catch, in columns as wide as their numbers need
const catchSpecies = computed(() =>
  catchColumns(leaderboard.value, competition.value?.fishes ?? []),
);
const catchWidth = computed(() =>
  catchSpecies.value.reduce((sum, s) => sum + s.width, 0),
);
const pointsWidth = computed(() =>
  Math.max(
    3.5, // the label
    ...leaderboard.value.map((r) => numberWidth(r.total_points)),
  ),
);
// in the overview only when the names have room next to it (7.4: place,
// boat and gaps), not on phones or with very many species
const overviewCatch = computed(
  () =>
    catchSpecies.value.length > 0 &&
    listWidth.value - 7.4 - pointsWidth.value - catchWidth.value >= 10,
);

// ---- every placement at once. Standings adds each boat's catch by species;
// the cup's standings include today's competition. ----
function standingsBoard(species) {
  return {
    title: boardTitle.value,
    empty: t("screen.no-results"),
    pointsLabel: t("screen.col-points-short"),
    species,
    // the catch with its gaps, and points longer than usual
    extra: species ? catchWidth.value + pointsWidth.value - 2.75 : 0,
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
const cupBoard = () => ({
  title: t("screen.cup-standings", { cup: competition.value.cup_name }),
  empty: cupLoading.value ? t("screen.loading") : t("screen.no-cup-results"),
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
});
// null in the other views
const board = computed(() => {
  if (view.value === "all") return standingsBoard(null);
  if (view.value === "standings") return standingsBoard(catchSpecies.value);
  return view.value === "cup" ? cupBoard() : null;
});
const boardFit = computed(() =>
  fitColumns(board.value?.rows.length ?? 0, allRoom.value, board.value?.extra),
);
const pagesOfView = computed(() => {
  if (view.value === "overview") return pages.value;
  return board.value ? boardFit.value.pages : 1;
});

// ---- refreshing ----
load(id.value);
const refresh = oneAtATime(() => load(id.value, { quiet: true }));
const { connected } = useLiveEvents(
  () =>
    competition.value && CompetitionService.eventsUrl(competition.value._id),
  (version) => {
    if (version && version === competition.value?.live_version) return;
    refresh();
    if (cupWanted.value) refreshCup();
  },
);
useLivePolling(refresh, {
  active: () => !!competition.value,
  intervalMs: () => (connected.value ? BACKUP_REFRESH_MS : REFRESH_MS),
});

// ---- cup standings, only while the cup view is in use ----
const cupWanted = computed(
  () =>
    !!competition.value?.isCupCompetition &&
    settings.value.views.includes("cup"),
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
</script>

<style src="@/styles/bigScreen.css"></style>
