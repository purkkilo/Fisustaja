<template>
  <!-- Results of one competition, used by /c/:id/results and /public-results:
       view switch + actions, provisional banner, podium and the tables. -->
  <div class="cresults">
    <div v-if="!empty" class="cresults__bar">
      <PillTabs
        v-model="tab"
        :items="views"
        :label="$t('results-page.views')"
        :tight="xs"
        tone="results"
      />
      <div class="cresults__actions">
        <!-- the public page has it next to its title -->
        <LiveStatus
          v-if="!publicOnly && lastUpdated && (liveActive || live)"
          :updated-at="updatedAt"
          :active="liveActive"
        />
        <slot name="actions" :competition="competition" :loading="loading" />
        <AllResultsPdf
          v-if="!phone"
          v-model:landscape="isLandscape"
          v-model:ink-saver="inkSaver"
          :disabled="!hasResults || !competition"
          :loading="makingPdf"
          @download="allPdf"
        />
      </div>
    </div>

    <div v-if="upcoming" class="cresults__banner">
      <v-icon icon="mdi-calendar-clock" />
      {{
        $t("results-page.upcoming", {
          date: formatDate(competition.start_date),
          time: formatTime(competition.start_date),
        })
      }}
    </div>
    <div v-else-if="provisional" role="status" class="cresults__banner">
      <v-icon icon="mdi-clock-outline" />
      {{ $t("results-page.provisional", { n: onWater }) }}
    </div>

    <ResultsSkeleton
      v-if="loading && !competition"
      :view="tab"
      :banner="!!expected.banner"
      :podium="!!expected.podium"
    />
    <template v-else-if="competition && !empty">
      <ResultsPodium
        v-if="tab === 'normal-competition' && podium.length"
        :rows="podium"
      />

      <div class="cresults__main">
        <ResultsPanel
          v-if="tab === 'normal-competition'"
          class="cresults__table"
          :style="{ flexBasis: leaderboardWidth }"
          :title="$t('results-page.leaderboard')"
          :options="normalOptions"
          :selected="selected_normal"
          searchable
          :pdf="!!results.length"
          @update:selected="
            (v) => {
              selected_normal = v;
              switchNormalResults();
            }
          "
          @pdf="tablePdf('#normal-table')"
        >
          <template #default="{ search }">
            <!-- phones: a list first, the full table on request -->
            <template v-if="phone && !fullTable">
              <PhoneLeaderboard
                :rows="normal_points"
                :weights="normal_weights"
                :fishes="competition.fishes || []"
                :view="selected_normal"
                :search="search"
                :show-cup="!!competition.isCupCompetition"
                :started="!upcoming"
              />
              <v-btn
                variant="text"
                class="mt-2"
                prepend-icon="mdi-table"
                @click="fullTable = true"
                >{{ $t("results-page.full-table") }}</v-btn
              >
            </template>
            <NormalComp
              v-else
              :loading="loading"
              :search="search"
              :headers="headers"
              :results="results"
              :fish_names="table_fish_names"
            />
            <p class="fs-muted text-body-small mt-2">
              {{ $t("results-page.points-help") }}
            </p>
          </template>
        </ResultsPanel>

        <ResultsPanel
          v-else-if="tab === 'team-competition'"
          class="cresults__table"
          :title="$t('team-comp')"
          searchable
          :search-label="$t('results-page.search-team')"
          :pdf="!!team_results.length"
          @pdf="tablePdf('#team-table')"
        >
          <template #default="{ search }">
            <TeamComp
              :loading="loading"
              :search="search"
              :headers="team_headers"
              :team_results="team_results"
            />
          </template>
        </ResultsPanel>

        <ResultsPanel
          v-else-if="tab === 'biggest-fishes'"
          class="cresults__table"
          :title="$t('biggest-fish')"
          :options="fishOptions(fish_names)"
          :selected="selected_biggest_fish"
          searchable
          :pdf="!!biggest_fishes_results.length"
          @update:selected="
            (v) => {
              selected_biggest_fish = v;
              switchBiggestFishes();
            }
          "
          @pdf="tablePdf('#biggest-fishes-table')"
        >
          <template #default="{ search }">
            <CatchTable
              :loading="loading"
              :search="search"
              :headers="biggest_fishes_headers"
              :rows="biggest_fishes_results"
            />
          </template>
        </ResultsPanel>

        <ResultsPanel
          v-else-if="tab === 'biggest-fish-amounts'"
          class="cresults__table"
          :title="$t('biggest-amounts')"
          :options="fishOptions(fish_amount_names)"
          :selected="selected_biggest_amount"
          searchable
          :pdf="!!biggest_amounts_results.length"
          @update:selected="
            (v) => {
              selected_biggest_amount = v;
              switchBiggestAmounts();
            }
          "
          @pdf="tablePdf('#biggest-amounts-table')"
        >
          <template #default="{ search }">
            <CatchTable
              :loading="loading"
              :search="search"
              :headers="biggest_amounts_headers"
              :rows="biggest_amounts_results"
            />
          </template>
        </ResultsPanel>

        <div v-else-if="tab === 'stats'" class="cresults__table">
          <Stats
            :competition="competition"
            :hasGottenFishCount="hasGottenFishCount"
            :signees="signees"
            :biggest_fishes="biggest_fishes"
            :loading="loading"
            :biggest_amounts="biggest_amounts_results"
            @pdf="statsPdf"
          />
        </div>

        <aside
          v-if="tab === 'normal-competition' && biggestPerSpecies.length"
          aria-labelledby="biggest-title"
          class="fs-panel cresults__biggest"
        >
          <h2 id="biggest-title">{{ $t("biggest-fishes") }}</h2>
          <div
            v-for="fish in biggestPerSpecies"
            :key="fish.name"
            class="cresults__fish"
          >
            <span class="fs-eyebrow cresults__species">{{ fish.name }}</span>
            <span class="fs-display fs-num cresults__weight"
              >{{ formatNumber(fish.weight) }} g</span
            >
            <span class="text-body-small"
              >{{ fish.captain_name }},
              {{ $t("results-page.boat", { n: fish.boat_number }) }}</span
            >
          </div>
        </aside>
      </div>
      <!-- phones: the results first -->
      <AllResultsPdf
        v-if="phone"
        v-model:landscape="isLandscape"
        v-model:ink-saver="inkSaver"
        :disabled="!hasResults"
        :loading="makingPdf"
        @download="allPdf"
      />
    </template>

    <!-- the charts of a PDF, drawn out of sight -->
    <div
      v-if="drawCharts && competition && tab !== 'stats'"
      class="cresults__charts"
      aria-hidden="true"
      inert
    >
      <Stats
        :competition="competition"
        :hasGottenFishCount="hasGottenFishCount"
        :signees="signees"
        :biggest_fishes="biggest_fishes"
      />
    </div>
  </div>
</template>

<script setup>
import { formatDate, formatNumber, formatTime } from "@/utils/format";
import { competitionStatus } from "@/utils/competitionStatus";
import { computed, defineAsyncComponent, h, provide, ref, watch } from "vue";
import LiveStatus from "./LiveStatus.vue";
import { useI18n } from "vue-i18n";
import { useCompetitionResults } from "@/composables/useCompetitionResults";
import { useLivePolling } from "@/composables/useLivePolling";
import { useReconnect } from "@/composables/useReconnect";
import { useQueryTab } from "@/composables/useQueryTab";
import { resultViews } from "@/utils/resultViews";
import NormalComp from "./NormalComp.vue";
import TeamComp from "./TeamComp.vue";
import CatchTable from "./CatchTable.vue";
import ResultsPanel from "./ResultsPanel.vue";
import ResultsPodium from "./ResultsPodium.vue";
import PhoneLeaderboard from "./PhoneLeaderboard.vue";
import AllResultsPdf from "./AllResultsPdf.vue";
import { useDisplay } from "vuetify";
import PillTabs from "@/components/ui/PillTabs.vue";
import ResultsSkeleton from "@/components/skeleton/ResultsSkeleton.vue";
import StatsSkeleton from "@/components/skeleton/StatsSkeleton.vue";
import { useSkeletonCount } from "@/composables/useSkeletonCount";

// The statistics view brings chart.js with it: load it when opened
const Stats = defineAsyncComponent({
  loader: () => import("./Stats.vue"),
  loadingComponent: { render: () => h(StatsSkeleton, { tiles: 5, charts: 2 }) },
  delay: 0,
});

const props = defineProps({
  // _id of the competition to show; changing it loads the new competition
  competitionId: { type: String, default: null },
  // Public page: only public data is requested (works without a login)
  publicOnly: Boolean,
  // Refresh by itself while the competition is still running
  live: Boolean,
  liveIntervalMs: { type: Number, default: 30000 },
});
// missing: there is no such competition, or it isn't public
const emit = defineEmits(["loaded", "missing"]);
// NameLink: on the public page the names open their other results
provide("linkNames", props.publicOnly);
const { t, locale } = useI18n();

const {
  loading,
  notFound,
  competition,
  signees,
  hasGottenFishCount,
  tab,
  hasResults,
  isTeamCompetition,
  fish_names,
  fish_amount_names,
  table_fish_names,
  normal_options,
  selected_normal,
  normal_points,
  normal_weights,
  results,
  headers,
  team_results,
  team_headers,
  biggest_fishes,
  biggest_fishes_results,
  biggest_fishes_headers,
  selected_biggest_fish,
  biggest_amounts_results,
  biggest_amounts_headers,
  selected_biggest_amount,
  isLandscape,
  inkSaver,
  makingPdf,
  drawCharts,
  lastUpdated,
  load,
  clear,
  switchNormalResults,
  switchBiggestFishes,
  switchBiggestAmounts,
  optionLabel,
  statsPdf,
  tablePdf,
  allPdf,
} = useCompetitionResults({ publicOnly: props.publicOnly });

const { smAndDown: phone, xs } = useDisplay();
const fullTable = ref(false);

const views = computed(() =>
  resultViews({ teams: isTeamCompetition.value, short: xs.value }).map(
    ({ value, label }) => ({ value, label: t(label) }),
  ),
);
// the open view is in the address: ?tab=biggest-fishes
useQueryTab(tab, {
  allowed: () => views.value.map((v) => v.value),
  fallback: "normal-competition",
});
const normalOptions = computed(() =>
  normal_options.map((value) => ({ value, label: t(value) })),
);
const fishOptions = (names) =>
  names.map((value) => ({ value, label: optionLabel(value) }));

// not started yet: there is nothing to rank, and without boats nothing to show.
// By the time of the latest refresh: an open page notices the start too.
const upcoming = computed(
  () =>
    !!competition.value &&
    competitionStatus(competition.value, lastUpdated.value ?? undefined).key ===
      "upcoming",
);
const empty = computed(() => upcoming.value && !signees.value.length);
const onWater = computed(() => signees.value.filter((s) => !s.returned).length);
const provisional = computed(
  () =>
    !!competition.value &&
    competition.value.status !== "final" &&
    !upcoming.value &&
    onWater.value > 0,
);
const podium = computed(() =>
  normal_points.value.filter((r) => Number(r.total_points) > 0).slice(0, 3),
);
// what the placeholder expects next time (also in CompetitionPageSkeleton)
const expected = {
  banner: useSkeletonCount(
    "results-banner",
    () => (competition.value ? Number(provisional.value) : null),
    { fallback: 0, min: 0 },
  ),
  podium: useSkeletonCount(
    "results-podium",
    () => (competition.value ? Math.min(1, podium.value.length) : null),
    { fallback: 1, min: 0 },
  ),
};
/** The heaviest single fish of each species. */
const biggestPerSpecies = computed(() => {
  const best = new Map();
  for (const fish of biggest_fishes.value) {
    const current = best.get(fish.name);
    if (!current || Number(fish.weight) > Number(current.weight)) {
      best.set(fish.name, fish);
    }
  }
  return [...best.values()];
});

async function refresh(options) {
  const id = props.competitionId;
  await load(id, options);
  if (competition.value) emit("loaded", competition.value);
  else if (notFound.value) emit("missing", id);
}

// Live leaderboard: refresh quietly until the competition is finished
const liveActive = computed(
  () =>
    props.live && !!competition.value && competition.value.status !== "final",
);
useLivePolling(() => refresh({ quiet: true }), {
  active: liveActive,
  intervalMs: props.liveIntervalMs,
});
useReconnect(
  () => refresh({ quiet: true }),
  () => !!competition.value?.kept_at,
);
// The species each need a column: with many of them the biggest fishes go
// under the table instead of next to it
const leaderboardWidth = computed(
  () =>
    `${Math.max(640, 270 + 74 * (competition.value?.fishes?.length ?? 0))}px`,
);
const updatedAt = computed(() =>
  lastUpdated.value?.toLocaleTimeString(
    locale.value === "fi" ? "fi-FI" : "en-GB",
    {
      hour: "2-digit",
      minute: "2-digit",
    },
  ),
);

watch(
  () => props.competitionId,
  (id) => (id ? refresh({ opening: true }) : clear()),
  { immediate: true },
);

defineExpose({
  refresh,
  competition,
  loading,
  lastUpdated,
  updatedAt,
  liveActive,
});
</script>

<style scoped>
.cresults {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.cresults__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.cresults__actions {
  margin-left: auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.cresults__charts {
  position: fixed;
  top: 0;
  left: -3000px;
  width: 1100px;
}
.cresults__banner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 18px;
  border-radius: 12px;
  background: rgb(var(--v-theme-results-soft));
  font-weight: 600;
}
.cresults__main {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  align-items: flex-start;
}
.cresults__table {
  flex: 3 1 640px;
  min-width: 0;
}
/* one column next to the table, more when it is under it */
.cresults__biggest {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  flex: 1 1 260px;
  min-width: 0;
  overflow: hidden;
}
.cresults__biggest h2 {
  position: relative;
  z-index: 1;
  grid-column: 1 / -1;
  margin: 0;
  padding: 14px 20px;
  font-size: 19px;
  background: rgb(var(--v-theme-results-soft));
}
.cresults__fish {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: -1px 20px 0; /* the first row's line goes under the heading */
  padding: 14px 0;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.cresults__species {
  color: rgb(var(--v-theme-results));
}
.cresults__weight {
  font-size: 26px;
}
</style>
