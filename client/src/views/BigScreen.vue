<template>
  <!-- /screen/:id: the competition on a TV or projector at the venue.
       Status, countdown, leaderboard pages and the latest weighings; it
       refreshes by itself. Built to be read from across the room. -->
  <div ref="root" class="screen">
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
        </div>
        <div v-if="clock" class="screen__clock">
          <span v-if="clock.text" class="fs-display fs-num screen__time">{{
            clock.text
          }}</span>
          <span class="screen__clock-label">{{ $t(clock.labelKey) }}</span>
        </div>
      </header>

      <div class="screen__counts">
        <div class="screen__count">
          <span class="fs-num">{{ counts.boats }}</span>
          <span>{{ $t("screen.boats") }}</span>
        </div>
        <div class="screen__count screen__count--water">
          <span class="fs-num">{{ counts.onWater }}</span>
          <span>{{ $t("screen.on-water") }}</span>
        </div>
        <div class="screen__count screen__count--weighed">
          <span class="fs-num">{{ counts.weighed }}</span>
          <span>{{ $t("screen.weighed") }}</span>
        </div>
      </div>

      <main class="screen__main">
        <section class="screen__board" aria-labelledby="screen-board">
          <div class="screen__section-head">
            <h2 id="screen-board">
              {{
                status.key === "finished"
                  ? $t("screen.final-results")
                  : $t("screen.standings")
              }}
            </h2>
            <span v-if="pages > 1" class="fs-num screen__page"
              >{{ (page % pages) + 1 }} / {{ pages }}</span
            >
          </div>
          <p v-if="!leaderboard.length" class="screen__none">
            {{ $t("screen.no-results") }}
          </p>
          <TransitionGroup
            v-else
            tag="ol"
            name="screen-row"
            class="screen__rows"
          >
            <li
              v-for="row in shownRows"
              :key="row._id"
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
              <span v-if="isCup" class="fs-num screen__cup"
                >{{ row.cup_points_total }} p</span
              >
              <span class="fs-num screen__points">{{
                format(row.total_points)
              }}</span>
            </li>
          </TransitionGroup>
        </section>

        <aside class="screen__side">
          <section aria-labelledby="screen-latest">
            <h2 id="screen-latest">{{ $t("screen.latest") }}</h2>
            <p v-if="!latest.length" class="screen__none">
              {{ $t("screen.no-weighings") }}
            </p>
            <ul class="screen__list">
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

          <section v-if="biggest.length" aria-labelledby="screen-biggest">
            <h2 id="screen-biggest">{{ $t("screen.biggest") }}</h2>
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
                    >{{ $t("results-page.boat", { n: fish.boat_number }) }}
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

      <footer class="screen__foot">
        <span v-if="publicUrl"
          >{{ $t("screen.on-phone") }} <strong>{{ publicUrl }}</strong></span
        >
        <span v-if="updatedAt" class="screen__updated">{{
          $t("results-page.updated-at", { time: updatedAt })
        }}</span>
        <span class="screen__controls">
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
            variant="text"
            color="white"
            >{{ $t("screen.close") }}</v-btn
          >
        </span>
      </footer>
    </template>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { useMainStore } from "@/store";
import { useBigScreen } from "@/composables/useBigScreen";
import { useCompetitionClock } from "@/composables/useCompetitionClock";
import { useLivePolling } from "@/composables/useLivePolling";
import { usePageTitle } from "@/composables/usePageTitle";
import { competitionStatus } from "@/utils/competitionStatus";
import { pageCount, pageRows } from "@/utils/bigScreen";
import { competitionPath } from "@/utils/routes";
import { absoluteUrl } from "@/utils/share";

defineOptions({ name: "BigScreen" });

const REFRESH_MS = 15000;
const PAGE_MS = 12000;
const PAGE_SIZE = 10;

const route = useRoute();
const router = useRouter();
const store = useMainStore();
const { locale } = useI18n();
const id = computed(() => String(route.params.id));

const {
  competition,
  loading,
  error,
  lastUpdated,
  fresh,
  counts,
  leaderboard,
  latest,
  biggest,
  load,
} = useBigScreen();
const { now, clock } = useCompetitionClock(competition);
usePageTitle(() => competition.value?.name);

const lang = computed(() => (locale.value === "fi" ? "fi-FI" : "en-GB"));
const status = computed(() => competitionStatus(competition.value, now.value));
const isCup = computed(() => !!competition.value?.isCupCompetition);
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

// ---- leaderboard pages: a long list turns pages by itself ----
const page = ref(0);
const pages = computed(() => pageCount(leaderboard.value, PAGE_SIZE));
const shownRows = computed(() =>
  pageRows(leaderboard.value, page.value, PAGE_SIZE),
);
const pager = setInterval(() => {
  if (pages.value > 1) page.value = (page.value + 1) % pages.value;
  else page.value = 0;
}, PAGE_MS);

// ---- refreshing ----
load(id.value);
useLivePolling(() => load(id.value, { quiet: true }), {
  active: () => !!competition.value,
  intervalMs: REFRESH_MS,
});

// ---- fullscreen ----
const root = ref(null);
const isFullscreen = ref(false);
function onFullscreenChange() {
  isFullscreen.value = !!document.fullscreenElement;
}
async function enterFullscreen() {
  try {
    await (root.value ?? document.documentElement).requestFullscreen();
  } catch (err) {
    console.error(err.message);
  }
}
onMounted(() =>
  document.addEventListener("fullscreenchange", onFullscreenChange),
);
onBeforeUnmount(() => {
  clearInterval(pager);
  document.removeEventListener("fullscreenchange", onFullscreenChange);
});
</script>

<style scoped>
/* dark and big: read from across the room, on any TV */
.screen {
  min-height: 100vh;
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
.screen__counts {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1.5vw;
}
.screen__count {
  display: flex;
  align-items: baseline;
  gap: 0.5em;
  padding: 0.6em 1em;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.07);
  color: #c3d5e0;
}
.screen__count .fs-num {
  font-size: 2.2em;
  font-weight: 700;
  color: #ffffff;
}
.screen__count--water .fs-num {
  color: #7cc4ee;
}
.screen__count--weighed .fs-num {
  color: #9fd38a;
}
.screen__main {
  flex: 1;
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  gap: 2vw;
  min-height: 0;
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
}
.screen__dot {
  width: 0.8em;
  height: 0.8em;
  border-radius: 50%;
  flex: 0 0 auto;
}
.screen__foot {
  display: flex;
  align-items: center;
  gap: 2em;
  font-size: 0.8em;
  color: #a9becb;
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
.screen-row-move {
  transition: transform 0.6s ease;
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
</style>
