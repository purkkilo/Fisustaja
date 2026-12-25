<template>
  <!-- Biggest fish or catches: of a competition or of a whole cup -->
  <v-data-table
    :headers="columns"
    :items="rows"
    :search="search"
    :loading="loading"
    :items-per-page="25"
    density="comfortable"
    class="fs-tight"
    :class="{ 'fs-tight--edge': edge }"
  >
    <template #[`item.placement`]="{ item }">
      <PlacementBadge :placement="item.placement" />
    </template>
    <template #[`item.captain_name`]="{ item }">
      <span class="font-weight-bold"
        ><NameLink :name="item.captain_name"
      /></span>
      <!-- phones: the columns that don't fit -->
      <div v-if="narrow" class="fs-muted text-body-small">
        {{ about(item).join(" · ") }}
      </div>
    </template>
    <template #[`item.weight`]="{ item }">
      <span class="font-weight-bold fs-num text-no-wrap"
        >{{ formatNumber(item.weight) }} g</span
      >
    </template>
    <template #no-data>
      <span class="fs-muted">{{ $t("no-results") }}</span>
    </template>
  </v-data-table>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useDisplay } from "vuetify";
import { formatNumber } from "@/utils/format";
import NameLink from "./NameLink.vue";
import PlacementBadge from "./PlacementBadge.vue";

defineOptions({ name: "CatchTable" });
const props = defineProps({
  loading: Boolean,
  // [{ key, title }], the titles are translation keys
  headers: { type: Array, default: () => [] },
  search: { type: String, default: "" },
  rows: { type: Array, default: () => [] },
  // the table runs to the edges of its panel
  edge: Boolean,
});
const { t } = useI18n();
const { smAndDown: narrow } = useDisplay();

const has = (key) => props.headers.some((h) => h.key === key);
/** What the other columns would tell: "vene 5 · Hauki". */
const about = (item) =>
  [
    t("results-page.boat", { n: item.boat_number }),
    has("name") && item.name,
    has("competition_name") && item.competition_name,
  ].filter(Boolean);

const columns = computed(() => {
  const all = props.headers.map((h) => ({ ...h, title: t(h.title) }));
  if (!narrow.value) return all;
  return all
    .filter((h) => ["placement", "captain_name", "weight"].includes(h.key))
    .map((h) =>
      h.key === "captain_name"
        ? {
            ...h,
            // the search finds everything in the cell
            value: (item) => [item.captain_name, ...about(item)].join(" "),
          }
        : h,
    );
});
</script>
