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
          <div class="screen__meta">
            <span
              class="screen__status"
              :class="`screen__status--${status.color}`"
            >
              {{ $t(status.label) }}
            </span>
            <span>{{ meta }}</span>
          </div>
          <!-- the boat counts, small: the big numbers are in Statistics -->
          <div class="screen__pills">
            <span class="screen__pill">
              <Transition name="screen-num" mode="out-in">
                <span :key="counts.boats" class="fs-num">{{
                  counts.boats
                }}</span>
              </Transition>
              {{ $t("screen.boats") }}
            </span>
            <span class="screen__pill screen__pill--water">
              <Transition name="screen-num" mode="out-in">
                <span :key="counts.onWater" class="fs-num">{{
                  counts.onWater
                }}</span>
              </Transition>
              {{ $t("screen.on-water") }}
            </span>
            <span class="screen__pill screen__pill--weighed">
              <Transition name="screen-num" mode="out-in">
                <span :key="counts.weighed" class="fs-num">{{
                  counts.weighed
                }}</span>
              </Transition>
              {{ $t("screen.weighed") }}
            </span>
          </div>
        </div>
        <!-- the countdown only while it counts; the status says when it is over -->
        <div v-if="clock?.text" class="screen__clock">
          <span class="fs-display fs-num screen__time">{{ clock.text }}</span>
          <span class="screen__clock-label">{{ $t(clock.labelKey) }}</span>
        </div>
      </header>

      <!-- overview: standings with the latest weighings and biggest fish -->
      <main v-if="view === 'overview'" key="overview" class="screen__main">
        <section
          class="screen__board"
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
              <span class="screen__boat-head">{{ $t("screen.col-boat") }}</span>
              <span class="screen__name">{{ $t("screen.col-captain") }}</span>
              <span v-if="isCup" class="screen__cup">{{
                $t("screen.col-cup")
              }}</span>
              <span class="screen__points">{{ $t("screen.col-points") }}</span>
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
                :class="{
                  'screen__row--first': row.placement === 1,
                  'screen__row--fresh': fresh.has(String(row._id)),
                }"
              >
                <span class="fs-num screen__place">{{ row.placement }}</span>
                <span class="fs-num screen__boat">{{ row.boat_number }}</span>
                <span class="screen__name">
                  <strong>{{ row.captain_name }}</strong>
                  <span v-if="shown(row.locality)">{{ row.locality }}</span>
                </span>
                <span v-if="isCup" class="fs-num screen__cup">{{
                  row.cup_points_total
                }}</span>
                <span class="fs-num screen__points">{{
                  format(row.total_points)
                }}</span>
              </li>
            </TransitionGroup>
          </template>
        </section>

        <aside class="screen__side" data-side>
          <section aria-labelledby="screen-latest">
            <div class="screen__section-head">
              <h2 id="screen-latest">{{ $t("screen.latest") }}</h2>
              <span class="screen__unit">{{ $t("screen.col-points") }}</span>
            </div>
            <p v-if="!latest.length" class="screen__none">
              {{ $t("screen.no-weighings") }}
            </p>
            <ul class="screen__list" data-side-list>
              <li
                v-for="row in latest"
                :key="row._id"
                :class="{ 'screen__item--fresh': fresh.has(String(row._id)) }"
              >
                <span class="fs-num screen__boat">{{ row.boat_number }}</span>
                <span class="screen__name">
                  <strong>{{ row.captain_name }}</strong>
                  <span>{{ time(row.weighed_at) }}</span>
                </span>
                <span class="fs-num screen__item-points">{{
                  format(row.total_points)
                }}</span>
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
                  class="screen__dot"
                  :style="{ background: fish.color || 'currentColor' }"
                ></span>
                <span class="screen__name">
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

      <!-- standings: the whole width, with the cup points broken down -->
      <section
        v-else-if="view === 'standings'"
        key="standings"
        class="screen__full"
        data-fit-area
        aria-labelledby="screen-standings"
      >
        <div class="screen__section-head">
          <h2 id="screen-standings">{{ boardTitle }}</h2>
          <span v-if="widePages > 1" class="fs-num screen__page"
            >{{ (page % widePages) + 1 }} / {{ widePages }}</span
          >
        </div>
        <p v-if="!leaderboard.length" class="screen__none">
          {{ $t("screen.no-results") }}
        </p>
        <table v-else class="screen__table" data-fit-list>
          <thead>
            <tr>
              <th>#</th>
              <th>{{ $t("screen.col-boat") }}</th>
              <th class="text-left">{{ $t("screen.col-captain") }}</th>
              <th class="text-left">{{ $t("locality") }}</th>
              <template v-if="isCup">
                <th>{{ $t("screen.col-placement-points") }}</th>
                <th>{{ $t("screen.col-participation") }}</th>
                <th>{{ $t("screen.col-cup") }}</th>
              </template>
              <th>{{ $t("screen.col-points") }}</th>
            </tr>
          </thead>
          <tbody :key="`${fit}-${page % widePages}`">
            <tr
              v-for="(row, i) in wideRows"
              :key="row._id"
              data-fit-row
              :style="{ '--i': i }"
              :class="{
                'screen__tr--first': row.placement === 1,
                'screen__row--fresh': fresh.has(String(row._id)),
              }"
            >
              <td class="fs-num screen__place">{{ row.placement }}</td>
              <td>
                <span class="fs-num screen__boat">{{ row.boat_number }}</span>
              </td>
              <td class="text-left">
                <strong>{{ row.captain_name }}</strong>
              </td>
              <td class="text-left screen__muted">
                {{ shown(row.locality) ? row.locality : "" }}
              </td>
              <template v-if="isCup">
                <td class="fs-num screen__muted">
                  {{ row.cup_placement_points }}
                </td>
                <td class="fs-num screen__muted">
                  {{ row.cup_participation_points }}
                </td>
                <td class="fs-num">{{ row.cup_points_total }}</td>
              </template>
              <td class="fs-num screen__points">
                {{ format(row.total_points) }}
              </td>
            </tr>
          </tbody>
        </table>
        <p class="screen__note" data-fit-after>
          {{ $t("results-page.points-help") }}
        </p>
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
          <div v-for="s in topFishes" :key="s.name" class="screen__card">
            <h3>
              <span
                aria-hidden="true"
                class="screen__dot"
                :style="{ background: s.color || 'currentColor' }"
              ></span>
              {{ s.name }}
            </h3>
            <ol class="screen__list">
              <li v-for="(f, i) in s.fishes" :key="f._id ?? i">
                <span class="fs-num screen__place">{{ i + 1 }}</span>
                <span class="screen__name">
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
        <h2 class="mt-2">{{ $t("screen.catch") }}</h2>
        <p v-if="!summary.totalWeight" class="screen__none">
          {{ $t("screen.no-fish") }}
        </p>
        <ul v-else class="screen__bars">
          <li
            v-for="(fish, i) in summary.species"
            :key="fish.name"
            :style="{ '--i': i }"
          >
            <span class="screen__bar-name">
              <span
                aria-hidden="true"
                class="screen__dot"
                :style="{ background: fish.color || 'currentColor' }"
              ></span>
              {{ fish.name }}
            </span>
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

      <!-- cup: standings of the whole cup, today's competition included -->
      <section
        v-else-if="view === 'cup'"
        key="cup"
        class="screen__full"
        data-fit-area
        aria-labelledby="screen-cup"
      >
        <div class="screen__section-head">
          <h2 id="screen-cup">
            {{ $t("screen.cup-standings", { cup: competition.cup_name }) }}
          </h2>
          <span v-if="cupPages > 1" class="fs-num screen__page"
            >{{ (page % cupPages) + 1 }} / {{ cupPages }}</span
          >
        </div>
        <p v-if="!cupRows.length" class="screen__none">
          {{ cupLoading ? $t("screen.loading") : $t("screen.no-cup-results") }}
        </p>
        <template v-else>
          <div class="screen__row screen__row--head" aria-hidden="true">
            <span class="screen__place">#</span>
            <span class="screen__boat-head">{{ $t("screen.col-boat") }}</span>
            <span class="screen__name">{{ $t("screen.col-captain") }}</span>
            <span class="screen__points">{{ $t("screen.col-cup") }}</span>
          </div>
          <ol
            :key="`${fit}-${page % cupPages}`"
            class="screen__rows"
            data-fit-list
          >
            <li
              v-for="(row, i) in shownCupRows"
              :key="row.boat_number"
              data-fit-row
              :style="{ '--i': i }"
              class="screen__row"
              :class="{ 'screen__row--first': row.final_placement === 1 }"
            >
              <span class="fs-num screen__place">{{
                row.final_placement
              }}</span>
              <span class="fs-num screen__boat">{{ row.boat_number }}</span>
              <span class="screen__name">
                <strong>{{ row.captain_name }}</strong>
                <span v-if="shown(row.locality)">{{ row.locality }}</span>
              </span>
              <span class="fs-num screen__points">{{
                row.final_cup_points
              }}</span>
            </li>
          </ol>
          <p class="screen__note" data-fit-after>
            {{ $t("screen.cup-note") }}
          </p>
        </template>
      </section>

      <footer class="screen__foot">
        <span v-if="publicUrl"
          >{{ $t("screen.on-phone") }} <strong>{{ publicUrl }}</strong></span
        >
        <span
          v-if="settings.views.length > 1"
          class="screen__dots"
          role="tablist"
          :aria-label="$t('screen.views')"
        >
          <button
            v-for="v in settings.views"
            :key="v"
            type="button"
            role="tab"
            :aria-selected="v === view"
            :title="$t(`screen.view-${v}`)"
            class="screen__dot-btn"
            :class="{ 'screen__dot-btn--on': v === view }"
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
              <v-btn
                v-bind="activator"
                variant="outlined"
                color="white"
                prepend-icon="mdi-cog-outline"
                >{{ $t("screen.settings") }}</v-btn
              >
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
          <v-btn
            v-if="!isFullscreen"
            variant="outlined"
            color="white"
            prepend-icon="mdi-fullscreen"
            @click="enterFullscreen"
            >{{ $t("screen.fullscreen") }}</v-btn
          >
          <v-btn
            v-if="!isFullscreen && backTo"
            :to="backTo"
            variant="outlined"
            color="white"
            prepend-icon="mdi-close"
            >{{ $t("screen.close") }}</v-btn
          >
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
import { useBigScreen } from "@/composables/useBigScreen";
import { useCupStandings } from "@/composables/useCupStandings";
import { useCompetitionClock } from "@/composables/useCompetitionClock";
import { useLivePolling } from "@/composables/useLivePolling";
import { usePageTitle } from "@/composables/usePageTitle";
import { competitionStatus } from "@/utils/competitionStatus";
import {
  SCREEN_INTERVALS,
  availableViews,
  nextView,
  pageCount,
  pageRows,
  latestWeighed,
  screenSettings,
  topFishesBySpecies,
} from "@/utils/bigScreen";
import { competitionSummary, formatKg } from "@/utils/overview";
import { competitionPath } from "@/utils/routes";
import { absoluteUrl } from "@/utils/share";

defineOptions({ name: "BigScreen" });

const REFRESH_MS = 15000;
const CUP_REFRESH_MS = 60000;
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
  const after = area.querySelector("[data-fit-after]");
  const space =
    area.getBoundingClientRect().bottom -
    rowTop(row) -
    (after
      ? after.getBoundingClientRect().height +
        (parseFloat(getComputedStyle(after).marginTop) || 0)
      : 0) -
    4; // breathing room above the footer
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

// again after a new view has faded in (out-in transition)
const measureAll = () => {
  measureFit();
  measureSide();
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
const widePages = computed(() => pageCount(leaderboard.value, fit.value));
const wideRows = computed(() =>
  pageRows(leaderboard.value, page.value, fit.value),
);
const pagesOfView = computed(
  () =>
    ({
      overview: pages.value,
      standings: widePages.value,
      cup: cupPages.value,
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
useLivePolling(() => load(id.value, { quiet: true }), {
  active: () => !!competition.value,
  intervalMs: REFRESH_MS,
});

// ---- cup standings, only while the cup view is in use ----
const cup = useCupStandings({
  publicOnly: !store.logged_in,
  reportMissing: false,
});
cup.showUnfinishedCompetitions.value = true; // today's counts too
const cupLoading = cup.loading;
const cupRows = computed(() => cup.standings.value);
const cupPages = computed(() => pageCount(cupRows.value, fit.value));
const shownCupRows = computed(() =>
  pageRows(cupRows.value, page.value, fit.value),
);
const cupWanted = computed(
  () => isCup.value && settings.value.views.includes("cup"),
);
function loadCup() {
  if (competition.value?.cup_id) return cup.load(competition.value.cup_id);
  return Promise.resolve();
}
watch(cupWanted, (wanted) => wanted && loadCup(), { immediate: true });
useLivePolling(loadCup, { active: cupWanted, intervalMs: CUP_REFRESH_MS });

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
/* dark and big: read from across the room, on any TV */
/* exactly one screen tall: lists page instead of running under the footer */
.screen {
  height: 100vh;
  overflow: hidden;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 2vh;
  padding: 3vh 3vw;
  background: #0d2433;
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
.screen h2 {
  margin: 0;
}
.screen__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 3vw;
}
.screen__title h1 {
  font-size: 2.4em;
  line-height: 1.05;
}
.screen__meta {
  display: flex;
  align-items: center;
  gap: 1em;
  margin-top: 0.4em;
  color: #a9becb;
}
.screen__status {
  padding: 0.2em 0.8em;
  border-radius: 999px;
  font-weight: 700;
  background: #f2c46d;
  color: #3b2604;
}
.screen__status--results {
  background: #e8a34a;
}
.screen__status--grey {
  background: #a9becb;
  color: #13344a;
}
.screen__clock {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}
.screen__time {
  font-size: 4.2em;
  font-weight: 700;
  line-height: 1;
}
.screen__clock-label {
  color: #a9becb;
}
.screen__main {
  flex: 1;
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  gap: 2vw;
  min-height: 0;
  overflow: hidden;
}
.screen__board {
  min-height: 0;
  overflow: hidden;
}
.screen__section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}
.screen h2 {
  font-size: 1.3em;
  margin-bottom: 0.5em;
  color: #f2c46d;
}
.screen__page {
  color: #a9becb;
}
.screen__none {
  color: #a9becb;
}
.screen__rows,
.screen__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35em;
}
.screen__row,
.screen__list li {
  display: flex;
  align-items: center;
  gap: 0.8em;
  padding: 0.35em 0.7em;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.05);
}
.screen__row--first {
  background: rgba(242, 196, 109, 0.22);
}
.screen__row--fresh,
.screen__item--fresh {
  animation: screen-fresh 3s ease-out 2;
}
@keyframes screen-fresh {
  0% {
    background: rgba(159, 211, 138, 0.55);
  }
  100% {
    background: rgba(255, 255, 255, 0.05);
  }
}
@media (prefers-reduced-motion: reduce) {
  .screen__row--fresh,
  .screen__item--fresh {
    animation: none;
    outline: 3px solid #9fd38a;
  }
}
.screen__place {
  width: 2em;
  font-size: 1.4em;
  font-weight: 700;
  text-align: center;
  color: #f2c46d;
}
.screen__boat {
  min-width: 2.2em;
  padding: 0.1em 0.4em;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.12);
  text-align: center;
  font-weight: 700;
}
.screen__name {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
  line-height: 1.2;
}
.screen__name > span {
  font-size: 0.75em;
  color: #a9becb;
}
.screen__name strong {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.screen__cup {
  color: #a9becb;
}
.screen__points {
  min-width: 4.5em;
  text-align: right;
  font-size: 1.4em;
  font-weight: 700;
}
.screen__item-points {
  font-weight: 700;
}
.screen__side {
  display: flex;
  flex-direction: column;
  gap: 3vh;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
.screen__dot {
  width: 0.8em;
  height: 0.8em;
  border-radius: 50%;
  flex: 0 0 auto;
}
/* one line: the footer never grows over the lists */
.screen__foot {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 1.5em;
  min-width: 0;
  font-size: 0.7em;
  white-space: nowrap;
  color: #a9becb;
}
.screen__foot > span:first-child {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.screen__foot strong {
  color: #ffffff;
}
.screen__updated {
  margin-left: auto;
}
.screen__controls {
  display: flex;
  gap: 0.5em;
}
/* a button that is a link (Close) got a smaller font than the others */
.screen__controls :deep(.v-btn) {
  font-size: 1rem;
}
@media (max-width: 900px) {
  .screen__main {
    grid-template-columns: 1fr;
  }
  .screen__top {
    flex-direction: column;
    align-items: flex-start;
  }
  .screen__clock {
    align-items: flex-start;
  }
}
/* column labels above a list */
.screen__row--head {
  background: none;
  padding-top: 0;
  padding-bottom: 0;
  font-size: 0.7em;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #a9becb;
}
.screen__row--head .screen__place,
.screen__row--head .screen__points {
  font-size: 1em;
  color: inherit;
}
.screen__boat-head {
  min-width: 2.2em;
  text-align: center;
}
/* cup points sit midway between the name and the competition points */
.screen__rows .screen__name,
.screen__row--head .screen__name {
  flex: 2 1 0;
}
.screen__cup {
  flex: 1 1 0;
  min-width: 5em;
  text-align: center;
}
.screen__unit {
  font-size: 0.7em;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #a9becb;
}
.screen__muted {
  color: #a9becb;
}
.screen__note {
  margin: 0.6em 0 0;
  font-size: 0.7em;
  color: #a9becb;
}
/* full-width views */
.screen__full {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.screen__table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0 0.35em;
}
.screen__table th {
  font-size: 0.7em;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #a9becb;
  text-align: right;
  padding: 0 0.7em;
}
.screen__table td {
  padding: 0.2em 0.7em;
  text-align: right;
  background: rgba(255, 255, 255, 0.05);
}
.screen__table td:first-child {
  border-radius: 12px 0 0 12px;
}
.screen__table td:last-child {
  border-radius: 0 12px 12px 0;
}
.screen__table .text-left {
  text-align: left;
}
.screen__tr--first td {
  background: rgba(242, 196, 109, 0.22);
}
.screen__cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(18em, 1fr));
  gap: 1.5vw;
}
.screen__card {
  padding: 0.8em 1em;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.05);
}
.screen__card h3 {
  display: flex;
  align-items: center;
  gap: 0.5em;
  margin: 0 0 0.5em;
  font-size: 1.2em;
}
.screen__bars {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.7em;
}
.screen__bars li {
  display: grid;
  grid-template-columns: 9em 1fr 6em;
  align-items: center;
  gap: 1em;
}
.screen__bar-name {
  display: flex;
  align-items: center;
  gap: 0.5em;
  font-weight: 700;
}
.screen__bar {
  height: 1.1em;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}
.screen__bar span {
  display: block;
  height: 100%;
  border-radius: 999px;
}
.screen__bars .screen__item-points {
  text-align: right;
}
/* view switcher in the footer */
.screen__dots {
  display: flex;
  flex: 0 0 auto;
  gap: 0.4em;
}
.screen__dot-btn {
  white-space: nowrap;
  padding: 0.25em 0.8em;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 999px;
  color: #c3d5e0;
  font: inherit;
  font-size: 0.9em;
  cursor: pointer;
  background: none;
}
.screen__dot-btn--on {
  background: #f2c46d;
  border-color: #f2c46d;
  color: #3b2604;
  font-weight: 700;
}
.screen__settings {
  min-width: 300px;
}
/* in fullscreen the controls hide while the mouse rests */
.screen__controls,
.screen__dots {
  transition: opacity 0.4s ease;
}
.screen--idle .screen__controls,
.screen--idle .screen__dots {
  opacity: 0;
  pointer-events: none;
}
.screen--idle {
  cursor: none;
}
/* ---- motion: a new view fades in, its rows rise one after another.
   Plain CSS animations on mount (a new view or page is a new element),
   so nothing waits on a leaving element. ---- */
.screen__main,
.screen__full {
  animation: screen-fade 0.6s cubic-bezier(0.2, 0.7, 0.2, 1) both;
}
@keyframes screen-fade {
  from {
    opacity: 0;
  }
}
[data-fit-row],
.screen__list > li,
.screen__bars > li,
.screen__tile,
.screen__card {
  animation: screen-rise 0.6s cubic-bezier(0.2, 0.7, 0.2, 1) both;
  animation-delay: calc(var(--i, 0) * 60ms + 80ms);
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
.screen-row-move {
  transition: transform 0.8s cubic-bezier(0.2, 0.7, 0.2, 1);
}
.screen-row-enter-active {
  transition:
    opacity 0.6s ease-out,
    transform 0.6s ease-out;
}
.screen-row-leave-active {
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
  .screen-row-move,
  .screen-row-enter-active,
  .screen-row-leave-active,
  .screen-num-enter-active,
  .screen-num-leave-active {
    transition: none;
  }
  .screen__main,
  .screen__full,
  [data-fit-row],
  .screen__list > li,
  .screen__bars > li,
  .screen__tile,
  .screen__card,
  .screen__bar span {
    animation: none !important;
  }
}
.screen--measuring [data-fit-list] {
  visibility: hidden;
}
/* ---- compact counts in the header ---- */
.screen__pills {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6em;
  margin-top: 0.6em;
}
.screen__pill {
  display: inline-flex;
  align-items: baseline;
  gap: 0.35em;
  padding: 0.15em 0.8em;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  color: #c3d5e0;
}
.screen__pill .fs-num {
  display: inline-block;
  font-size: 1.3em;
  font-weight: 700;
  color: #ffffff;
}
.screen__pill--water .fs-num {
  color: #7cc4ee;
}
.screen__pill--weighed .fs-num {
  color: #9fd38a;
}
/* ---- statistics tiles ---- */
.screen__tiles {
  display: grid;
  /* one row of tiles on a TV, so the catch bars fit below */
  grid-template-columns: repeat(auto-fit, minmax(8em, 1fr));
  gap: 1vw;
  margin-bottom: 2vh;
}
.screen__tile {
  display: flex;
  flex-direction: column;
  gap: 0.2em;
  padding: 0.6em 1em;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.06);
  color: #c3d5e0;
}
.screen__tile > span:last-child {
  font-size: 0.75em;
}
.screen__tile .fs-num {
  font-size: 1.8em;
  font-weight: 700;
  color: #ffffff;
}
.screen__tile--water .fs-num {
  color: #7cc4ee;
}
.screen__tile--weighed .fs-num {
  color: #9fd38a;
}
</style>
