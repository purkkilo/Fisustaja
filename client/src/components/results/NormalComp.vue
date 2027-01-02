<template>
  <!-- Normal competition: by species, by points (with cup points) or signees -->
  <v-data-table
    :headers="columns"
    :items="results"
    :search="search"
    :loading="loading"
    :items-per-page="25"
    density="comfortable"
    class="fs-tight"
  >
    <template #[`item.placement`]="{ item }">
      <PlacementBadge :placement="item.placement" />
    </template>
    <template #[`item.boat_number`]="{ item }">
      <span class="fs-num fs-muted">{{ item.boat_number }}</span>
    </template>
    <template #[`item.captain_name`]="{ item }">
      <span class="font-weight-bold"
        ><NameLink :name="item.captain_name"
      /></span>
    </template>
    <template
      v-for="column in weightColumns"
      :key="column.key"
      #[`item.${column.key}`]="{ value }"
    >
      <span class="fs-num">{{ value > 0 ? formatNumber(value) : value }}</span>
    </template>
    <template #[`item.total_points`]="{ item }">
      <span class="font-weight-bold fs-num">{{
        formatNumber(item.total_points)
      }}</span>
    </template>
    <template #[`item.points_behind`]="{ item }">
      <span v-if="item.points_behind == null" class="fs-muted">–</span>
      <span v-else-if="item.points_behind === 0" class="fs-muted">{{
        $t("results-page.tie")
      }}</span>
      <span v-else class="fs-num fs-muted"
        >−{{ formatNumber(item.points_behind) }}</span
      >
    </template>
    <template #[`item.cup_points_total`]="{ item }">
      <v-tooltip location="bottom">
        <template #activator="{ props }">
          <span v-bind="props" class="cup-points fs-num">{{
            formatNumber(item.cup_points_total)
          }}</span>
        </template>
        <span
          >{{ $t("placement-points") }} + {{ $t("participation-points") }}:
          {{ formatNumber(item.cup_placement_points) }} +
          {{ formatNumber(item.cup_participation_points) }} =
          {{ formatNumber(item.cup_points_total) }}</span
        >
      </v-tooltip>
    </template>
    <template #no-data>
      <span class="fs-muted">{{ $t("no-results") }}</span>
    </template>
  </v-data-table>
</template>

<script setup>
import { formatNumber } from "@/utils/format";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import NameLink from "./NameLink.vue";
import PlacementBadge from "./PlacementBadge.vue";

defineOptions({ name: "NormalComp" });
const props = defineProps({
  loading: Boolean,
  headers: { type: Array, default: () => [] },
  search: { type: String, default: "" },
  results: { type: Array, default: () => [] },
  // species names are column titles as they are, not translation keys
  fish_names: { type: Array, default: () => [] },
});
const { t } = useI18n();

// a column per species, in grams (or points in the oldest results)
const weightColumns = computed(() => props.headers.filter((h) => h.unit));
const columns = computed(() =>
  props.headers.map(({ unit, ...h }) => {
    // room for the species: "Nro." instead of "Veneen numero"
    const key = h.key === "boat_number" ? "boat-number-short" : h.title;
    const title = props.fish_names.includes(h.title) ? h.title : t(key);
    return {
      ...h,
      title: unit ? `${title} (${unit})` : title,
      align: h.key === "placement" ? "start" : h.align,
    };
  }),
);
</script>

<style scoped>
.cup-points {
  display: inline-block;
  min-width: 32px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgb(var(--v-theme-signing-soft));
  font-weight: 700;
  text-align: center;
}
</style>
