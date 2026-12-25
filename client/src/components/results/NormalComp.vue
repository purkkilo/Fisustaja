<template>
  <!-- Normal competition: by species, by points (with cup points) or signees -->
  <v-data-table
    :headers="columns"
    :items="results"
    :search="search"
    :loading="loading"
    :items-per-page="25"
    density="comfortable"
    class="normal-comp"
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
      <span class="fs-num">{{
        value > 0 ? Number(value).toLocaleString("fi-FI") : value
      }}</span>
    </template>
    <template #[`item.total_points`]="{ item }">
      <span class="font-weight-bold fs-num">{{
        Number(item.total_points).toLocaleString("fi-FI")
      }}</span>
    </template>
    <template #[`item.points_behind`]="{ item }">
      <span v-if="item.points_behind == null" class="fs-muted">–</span>
      <span v-else-if="item.points_behind === 0" class="fs-muted">{{
        $t("results-page.tie")
      }}</span>
      <span v-else class="fs-num fs-muted"
        >−{{ Number(item.points_behind).toLocaleString("fi-FI") }}</span
      >
    </template>
    <template #[`item.cup_points_total`]="{ item }">
      <v-tooltip location="bottom">
        <template #activator="{ props }">
          <span v-bind="props" class="cup-points fs-num">{{
            item.cup_points_total
          }}</span>
        </template>
        <span
          >{{ $t("placement-points") }} + {{ $t("participation-points") }}:
          {{ item.cup_placement_points }} +
          {{ item.cup_participation_points }} =
          {{ item.cup_points_total }}</span
        >
      </v-tooltip>
    </template>
    <template #no-data>
      <span class="fs-muted">{{ $t("no-results") }}</span>
    </template>
  </v-data-table>
</template>

<script setup>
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

// a column per species, in grams
const weightColumns = computed(() =>
  props.headers.filter((h) => h.unit === "g"),
);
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
/* many species: narrow gaps, so that all of them and the points fit */
.normal-comp :deep(th),
.normal-comp :deep(td) {
  padding-inline: 7px;
}
/* the sort arrow shows in the gap, not in room of its own */
.normal-comp :deep(.v-data-table-header__sort-icon) {
  width: 14px;
  margin-inline-end: -14px;
  font-size: 14px;
}
.normal-comp :deep(th:last-child .v-data-table-header__sort-icon) {
  margin-inline-end: -7px;
}
/* numbers: the arrow is before the title */
.normal-comp
  :deep(th.v-data-table-column--align-end .v-data-table-header__sort-icon) {
  margin-inline: -14px 0;
}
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
