<template>
  <!-- How the competitions have changed: two charts of the years' averages,
       next to each other when there is room -->
  <div class="years">
    <FsSection
      v-for="chart in charts"
      :key="chart.id"
      :icon="chart.icon"
      :title="chart.name"
    >
      <p class="fs-muted">{{ chart.lead }}</p>
      <FsChart
        :chart-id="chart.id"
        :config="chart.config"
        :label="chart.label"
        :height="240"
      />
      <p v-if="chart.note" class="fs-muted text-body-medium">
        {{ chart.note }}
      </p>
    </FsSection>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useChartPalette } from "@/composables/useChartPalette";
import { yearlyChart } from "@/utils/chartConfigs";
import { formatNumber } from "@/utils/format";
import { language } from "@/utils/language";
import FsChart from "../charts/FsChart.vue";
import FsSection from "../ui/FsSection.vue";

defineOptions({ name: "YearCharts" });
const props = defineProps({
  // [{ year, competitions, boats, inGrams, catch }], the oldest first:
  // yearlyAverages() in server/utils/records.js
  years: { type: Array, required: true },
});
const { t } = useI18n();
const palette = useChartPalette();

function chartOf({ id, icon, name, unit, years, ...texts }) {
  const known = years.filter(({ value }) => value !== null);
  return {
    id,
    icon,
    name,
    ...texts,
    config: yearlyChart(
      years,
      { name, unit },
      { palette: palette.value, lang: language.value },
    ),
    // a screen reader gets the same numbers as the bars show
    label: `${name}. ${known
      .map(({ year, value }) => `${year}: ${formatNumber(value)} ${unit}`)
      .join(", ")}`,
  };
}

const boats = computed(() =>
  chartOf({
    id: "records_boats_chart",
    icon: "mdi-sail-boat",
    name: t("records-page.boats-by-year"),
    lead: t("records-page.boats-by-year-lead"),
    unit: t("dashboard.boats"),
    years: props.years.map(({ year, boats, competitions }) => ({
      year,
      value: boats,
      details: t("records-page.races-in-year", competitions),
    })),
  }),
);

const missing = computed(() =>
  props.years.reduce((sum, y) => sum + y.competitions - y.inGrams, 0),
);
const catches = computed(() =>
  chartOf({
    id: "records_catch_chart",
    icon: "mdi-scale",
    name: t("records-page.catch-by-year"),
    lead: t("records-page.catch-by-year-lead"),
    note: missing.value
      ? t("records-page.missing-grams", missing.value)
      : undefined,
    unit: "kg",
    years: props.years.map((y) => ({
      year: y.year,
      value: y.catch === null ? null : Math.round(y.catch / 100) / 10,
      details:
        y.inGrams < y.competitions
          ? t("records-page.races-included", {
              n: y.inGrams,
              all: y.competitions,
            })
          : t("records-page.races-in-year", y.competitions),
    })),
  }),
);
const charts = computed(() =>
  props.years.some((y) => y.catch !== null)
    ? [boats.value, catches.value]
    : [boats.value],
);
</script>

<style scoped>
.years {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(420px, 100%), 1fr));
  gap: 20px;
}
.years p {
  margin: 0;
}
</style>
