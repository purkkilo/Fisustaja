<template>
  <!-- /public-records: cup winners by year, the biggest fishes and catches,
       who has won the most, and the closest and biggest competitions with
       charts of the years, from the public results. ?tab=catches -->
  <div class="fs-page records">
    <PageHead
      :title="$t('shell.public-records')"
      :eyebrow="$t('shell.public')"
      :subtitle="lead"
      tone="results"
    >
      <template #actions>
        <ShareLinkButton
          :to="{ name: 'PublicRecords', query: $route.query }"
          :title="$t('shell.public-records')"
        />
      </template>
    </PageHead>
    <PillTabs
      v-model="tab"
      :items="tabs"
      :label="$t('records-page.views')"
      :tight="mdAndDown"
    />

    <v-alert v-if="failed" type="error" variant="tonal">{{
      $t("errors.load-failed")
    }}</v-alert>
    <SkeletonPanel v-else-if="loading" :rows="10" aria-busy="true" />
    <p v-else-if="!records.competitions" class="fs-panel pa-8 fs-muted">
      {{ $t("records-page.none") }}
    </p>
    <CupWinners v-else-if="tab === 'cups'" :cups="records.cups" />
    <BiggestFishes v-else-if="tab === 'fishes'" :species="records.species" />
    <BiggestCatches v-else-if="tab === 'catches'" :catches="records.catches" />
    <MostWins v-else-if="tab === 'people'" :people="records.people" />
    <RaceRecords v-else :races="records.races" :years="records.years" />
  </div>
</template>

<script setup>
import {
  computed,
  defineAsyncComponent,
  h,
  onMounted,
  provide,
  ref,
} from "vue";
import { useI18n } from "vue-i18n";
import { useDisplay } from "vuetify";
import RecordsService from "@/services/RecordsService";
import { useQueryTab } from "@/composables/useQueryTab";
import BiggestCatches from "@/components/records/BiggestCatches.vue";
import BiggestFishes from "@/components/records/BiggestFishes.vue";
import CupWinners from "@/components/records/CupWinners.vue";
import MostWins from "@/components/records/MostWins.vue";
import SkeletonPanel from "@/components/skeleton/SkeletonPanel.vue";
import PageHead from "@/components/ui/PageHead.vue";
import PillTabs from "@/components/ui/PillTabs.vue";
import ShareLinkButton from "@/components/ui/ShareLinkButton.vue";

// this tab brings chart.js with it: loaded when opened
const RaceRecords = defineAsyncComponent({
  loader: () => import("@/components/records/RaceRecords.vue"),
  loadingComponent: { render: () => h(SkeletonPanel, { rows: 10 }) },
  delay: 0,
});

defineOptions({ name: "PublicRecords" });
const { t } = useI18n();
// NameLink: the names open their results
provide("linkNames", true);

const records = ref(null);
const failed = ref(false);
const loading = computed(() => !records.value && !failed.value);

const lead = computed(
  () =>
    records.value?.competitions
      ? t("records-page.lead", {
          n: records.value.competitions,
          year: new Date(records.value.since).getFullYear(),
        })
      : "\u00a0", // keeps the line's place while loading
);

const tab = ref("cups");
const { xs, mdAndDown } = useDisplay();
const tabs = computed(() =>
  [
    { value: "cups", icon: "mdi-trophy" },
    { value: "fishes", icon: "mdi-fish" },
    { value: "catches", icon: "mdi-scale" },
    { value: "people", icon: "mdi-medal" },
    { value: "competitions", icon: "mdi-flag-checkered" },
  ].map(({ value, icon }) => ({
    value,
    // tablets and phones: all on one row
    label: t(`records-page.${value}${xs.value ? "-short" : ""}`),
    icon: mdAndDown.value ? undefined : icon,
  })),
);
useQueryTab(tab, {
  allowed: () => tabs.value.map(({ value }) => value),
  fallback: "cups",
});

onMounted(async () => {
  try {
    records.value = await RecordsService.get();
  } catch (err) {
    failed.value = true;
    console.error(err.message);
  }
});
</script>

<style scoped>
.records {
  max-width: 1120px;
  margin: 0 auto;
}
</style>
