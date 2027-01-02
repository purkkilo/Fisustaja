<template>
  <!-- Captains by wins; the other columns can be sorted by too -->
  <FsSection
    tone="results"
    icon="mdi-medal"
    :title="$t('records-page.people')"
    flush
  >
    <v-data-table
      v-model:sort-by="sortBy"
      :headers="headers"
      :items="people"
      item-value="name"
      :items-per-page="25"
      :hide-default-footer="people.length <= 25"
      must-sort
      initial-sort-order="desc"
      density="comfortable"
      class="fs-tight fs-tight--edge"
    >
      <template #[`item.name`]="{ item }">
        <strong class="people__name"><NameLink :name="item.name" /></strong>
      </template>
      <template v-for="key in NUMBERS" :key="key" #[`item.${key}`]="{ value }">
        <span class="fs-num" :class="{ 'fs-muted': !value }">{{ value }}</span>
      </template>
    </v-data-table>
  </FsSection>
  <p class="fs-muted text-body-medium">{{ $t("records-page.people-help") }}</p>
</template>

<script setup>
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useDisplay } from "vuetify";
import NameLink from "../results/NameLink.vue";
import FsSection from "../ui/FsSection.vue";

defineProps({
  // [{ name, wins, topThree, competitions, cupWins }], most wins first
  people: { type: Array, default: () => [] },
});
const { t } = useI18n();
const { smAndDown: narrow } = useDisplay();

const NUMBERS = ["wins", "topThree", "competitions", "cupWins"];
const sortBy = ref([{ key: "wins", order: "desc" }]);

const headers = computed(() => [
  { key: "name", title: t("captain-name") },
  // phones have room for three
  ...NUMBERS.filter((key) => !narrow.value || key !== "topThree").map(
    (key) => ({
      key,
      title: t(`records-page.col-${key}${narrow.value ? "-short" : ""}`),
      align: "end",
    }),
  ),
]);
</script>

<style scoped>
.people__name {
  overflow-wrap: anywhere;
}
</style>
