<template>
  <!-- What each species weighed in each picked competition, with totals -->
  <ul v-if="narrow" class="fweights">
    <li v-for="row in listed" :key="row._id" class="fweights__row">
      <span class="fweights__what">
        <router-link :to="resultsOf(row)" class="fweights__link">{{
          row.competition.name
        }}</router-link>
        <span class="fs-muted text-body-small">{{ about(row) }}</span>
        <span class="text-body-small">{{ speciesText(row) }}</span>
      </span>
      <span class="fs-num font-weight-bold fweights__total">{{
        grams(totalOf(row), " g")
      }}</span>
    </li>
    <li v-if="listed.length < rows.length" class="fweights__row">
      <v-btn
        variant="text"
        prepend-icon="mdi-chevron-down"
        @click="showAll = true"
        >{{ $t("dashboard.show-all", { n: rows.length }) }}</v-btn
      >
    </li>
    <li v-if="rows.length > 1" class="fweights__row">
      <span class="font-weight-bold fweights__what">{{ $t("total-big") }}</span>
      <span class="fs-num font-weight-bold fweights__total">{{
        grams(total, " g")
      }}</span>
    </li>
  </ul>
  <v-data-table
    v-else
    :headers="headers"
    :items="rows"
    item-value="_id"
    :items-per-page="25"
    :hide-default-footer="rows.length <= 25"
    density="comfortable"
    class="fweights__table"
  >
    <template #[`item.competition`]="{ item }">
      <div class="py-2">
        <router-link :to="resultsOf(item)" class="fweights__link">{{
          item.competition.name
        }}</router-link>
        <div class="fs-muted text-body-small">{{ about(item) }}</div>
      </div>
    </template>
    <template v-for="s in species" :key="s.name" #[`item.${s.key}`]="{ value }">
      <span class="fs-num">{{ grams(value) }}</span>
    </template>
    <template #[`item.total`]="{ value }">
      <span class="fs-num font-weight-bold">{{ grams(value) }}</span>
    </template>
    <template v-if="rows.length > 1" #[`body.append`]>
      <tr class="fweights__totals">
        <th scope="row">{{ $t("total-big") }}</th>
        <td v-for="s in species" :key="s.key" class="fs-num">
          {{ grams(s.grams) }}
        </td>
        <td class="fs-num">{{ grams(total) }}</td>
      </tr>
    </template>
  </v-data-table>
</template>

<script setup>
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useDisplay } from "vuetify";
import {
  catchBySpecies,
  gramsOf,
  keyNumbers,
  sharedName,
} from "@/utils/nameStats";

defineOptions({ name: "FishWeights" });
const props = defineProps({
  /** rows of ResultService.byName() */
  rows: { type: Array, default: () => [] },
  /** the name searched for */
  name: { type: String, default: "" },
});
const { t, locale } = useI18n();
const { smAndDown: narrow } = useDisplay();

// phones: a long list starts short
const SHORT = 10;
const showAll = ref(false);
const listed = computed(() =>
  showAll.value || props.rows.length <= SHORT + 2
    ? props.rows
    : props.rows.slice(0, SHORT),
);

const lang = computed(() => (locale.value === "fi" ? "fi-FI" : "en-GB"));
const grams = (n, unit = "") =>
  n ? Number(n).toLocaleString(lang.value) + unit : "–";

const species = computed(() =>
  catchBySpecies(props.rows).map((s, i) => ({ ...s, key: `species-${i}` })),
);
const totalOf = (row) => keyNumbers([row]).grams;
const total = computed(() => keyNumbers(props.rows).grams);

const headers = computed(() => [
  {
    key: "competition",
    title: t("names-page.competition"),
    value: (r) => r.competition.name,
  },
  ...species.value.map((s) => ({
    key: s.key,
    title: `${s.name} (g)`,
    value: (r) => gramsOf(r, s.name),
    align: "end",
  })),
  {
    key: "total",
    title: `${t("total-big")} (g)`,
    value: totalOf,
    align: "end",
  },
]);

const resultsOf = (row) => ({
  name: "PublicResults",
  params: { id: row.competition._id },
});
// the captain only when the results are of different people
const person = computed(() => sharedName(props.rows, props.name));
const about = (row) =>
  [
    new Date(row.competition.start_date).toLocaleDateString(lang.value),
    !person.value && row.captain_name,
  ]
    .filter(Boolean)
    .join(" · ");
const speciesText = (row) =>
  species.value
    .map((s) => ({ name: s.name, grams: gramsOf(row, s.name) }))
    .filter((s) => s.grams)
    .map((s) => `${s.name} ${grams(s.grams)}\u00a0g`)
    .join(" · ");
</script>

<style scoped>
/* many species: narrow gaps and titles on two lines, so that all fit */
.fweights__table :deep(th),
.fweights__table :deep(td) {
  padding-inline: 7px;
}
.fweights__table :deep(th:first-child),
.fweights__table :deep(td:first-child) {
  padding-left: 24px;
}
.fweights__table :deep(th:last-child),
.fweights__table :deep(td:last-child) {
  padding-right: 24px;
}
.fweights__table :deep(.v-data-table-header__content) {
  white-space: normal;
}
/* the sort arrow shows in the gap, not in room of its own */
.fweights__table :deep(.v-data-table-header__sort-icon) {
  width: 14px;
  margin-inline-end: -14px;
  font-size: 14px;
}
/* numbers: the arrow is before the title */
.fweights__table
  :deep(.v-data-table-column--align-end .v-data-table-header__sort-icon) {
  margin-inline: -14px 0;
}
.fweights__totals > * {
  font-weight: 700;
  text-align: end;
}
.fweights__totals > th {
  text-align: start;
}
.fweights__link {
  color: inherit;
  font-weight: 700;
  text-underline-offset: 3px;
  overflow-wrap: anywhere;
}
.fweights {
  list-style: none;
  margin: 0;
  padding: 0 24px;
}
.fweights__row {
  display: flex;
  align-items: baseline;
  gap: 12px;
  padding: 12px 0;
}
.fweights__row + .fweights__row {
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.fweights__what {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
}
.fweights__total {
  white-space: nowrap;
}
</style>
