<template>
  <!-- Placeholder of CompetitionResults: the real panel headings and tools
       (not usable yet) with empty rows. -->
  <div class="skel-results" inert aria-busy="true">
    <PillTabs
      v-if="bar"
      :model-value="view"
      :items="tabs"
      :label="$t('results-page.views')"
      tone="results"
      class="skel-results__tabs"
    />
    <SkeletonBar v-if="banner" height="51px" radius="12px" />
    <StatsSkeleton v-if="view === 'stats'" :tiles="5" :charts="2" />
    <template v-else>
      <div v-if="leaderboard && podium" class="skel-results__podium">
        <SkeletonBar v-for="n in 3" :key="n" height="101px" radius="14px" />
      </div>
      <div class="skel-results__main">
        <ResultsPanel
          class="skel-results__table"
          :title="tabs.find((t) => t.value === view)?.label || ''"
          :options="options"
          selected="fishes"
          searchable
          pdf
        >
          <SkeletonRows :rows="12" :row-height="phone ? 90 : 52" />
        </ResultsPanel>
        <SkeletonPanel
          v-if="leaderboard && podium"
          class="skel-results__side"
          :rows="3"
          :row-height="106"
        />
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useDisplay } from "vuetify";
import PillTabs from "@/components/ui/PillTabs.vue";
import ResultsPanel from "@/components/results/ResultsPanel.vue";
import SkeletonBar from "./SkeletonBar.vue";
import SkeletonPanel from "./SkeletonPanel.vue";
import SkeletonRows from "./SkeletonRows.vue";
import StatsSkeleton from "./StatsSkeleton.vue";

const props = defineProps({
  // the open view: normal-competition, biggest-fishes, stats...
  view: { type: String, default: "normal-competition" },
  // the view switch too, where the real one isn't on the page yet
  bar: Boolean,
  // what the results had last time: the "provisional" banner, the top three
  banner: Boolean,
  podium: Boolean,
});
const { t } = useI18n();
const { smAndDown: phone } = useDisplay();

const leaderboard = computed(() => props.view === "normal-competition");
const tabs = computed(() => [
  { value: "normal-competition", label: t("results-page.leaderboard") },
  { value: "biggest-fishes", label: t("biggest-fish") },
  { value: "biggest-fish-amounts", label: t("biggest-amounts") },
  { value: "stats", label: t("statistics") },
]);
const options = computed(() =>
  leaderboard.value
    ? ["fishes", "points", "signees-signed"].map((value) => ({
        value,
        label: t(value),
      }))
    : [],
);
</script>

<style scoped>
.skel-results {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.skel-results__tabs {
  align-self: flex-start;
}
.skel-results__podium {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}
@media (max-width: 800px) {
  .skel-results__podium {
    grid-template-columns: minmax(0, 1fr);
  }
}
.skel-results__main {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  align-items: flex-start;
}
.skel-results__table {
  flex: 3 1 640px;
  min-width: 0;
}
.skel-results__side {
  flex: 1 1 260px;
}
</style>
