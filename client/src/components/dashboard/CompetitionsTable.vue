<template>
  <!-- The user's competitions; a row opens that competition -->
  <section aria-labelledby="comps-title" class="fs-panel comps">
    <ListHead
      :title="$t('dashboard.competitions')"
      title-id="comps-title"
      :count="competitions.length"
    >
      <v-text-field
        v-model="search"
        :label="$t('dashboard.search')"
        prepend-inner-icon="mdi-magnify"
        density="comfortable"
        hide-details
        clearable
        class="comps__search"
      />
    </ListHead>
    <v-data-table
      :headers="headers"
      :items="competitions"
      :search="search || ''"
      :loading="loading"
      :items-per-page="8"
      item-value="_id"
      hover
      density="comfortable"
      :class="{ 'comps__table--narrow': narrow }"
      @click:row="(event, { item }) => emit('open', item)"
    >
      <template v-if="!competitions.length" #loading>
        <SkeletonRows :rows="skeletonRows" :row-height="narrow ? 78 : 54" />
      </template>
      <template #[`item.name`]="{ item }">
        <div class="py-2">
          <!-- a real link: keyboard, new tab; the rest of the row is for the mouse -->
          <div class="d-flex flex-wrap align-center comps__name">
            <router-link
              :to="competitionPath(item._id)"
              class="comps__link"
              @click.stop
              >{{ item.name }}</router-link
            >
            <TestChip v-if="item.isTest" />
            <SharedChip v-if="isShared(item)" :item="item" />
          </div>
          <div class="fs-muted text-body-small">{{ item.locality }}</div>
          <!-- phones: the columns that don't fit -->
          <div v-if="narrow" class="fs-muted text-body-small fs-num">
            {{ dateAndCup(item) }}
          </div>
        </div>
      </template>
      <template #[`item.start_date`]="{ item }">
        <span class="fs-num">{{ formatDate(item.start_date) }}</span>
      </template>
      <template #[`item.cup_name`]="{ item }">
        <router-link
          v-if="item.isCupCompetition && item.cup_id"
          :to="cupPath(item.cup_id)"
          class="comps__cup"
          @click.stop
          >{{ item.cup_name }}</router-link
        >
        <span v-else class="fs-muted">–</span>
      </template>
      <template #[`item.status`]="{ item }">
        <StatusChip :status="competitionStatus(item)" />
      </template>
      <template #no-data>
        <span class="fs-muted">{{
          competitions.length
            ? $t("dashboard.no-competition-match")
            : $t("dashboard.no-competitions")
        }}</span>
      </template>
    </v-data-table>
  </section>
</template>

<script setup>
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useDisplay } from "vuetify";
import SkeletonRows from "../skeleton/SkeletonRows.vue";
import ListHead from "./ListHead.vue";
import StatusChip from "../StatusChip.vue";
import TestChip from "../ui/TestChip.vue";
import SharedChip from "../ui/SharedChip.vue";
import { competitionStatus } from "@/utils/competitionStatus";
import { competitionPath, cupPath } from "@/utils/routes";
import { isShared } from "@/utils/roles";

defineProps({
  competitions: { type: Array, default: () => [] },
  loading: Boolean,
  skeletonRows: { type: Number, default: 8 },
});
const emit = defineEmits(["open"]);
const { t, locale } = useI18n();
const { smAndDown: narrow } = useDisplay();
const search = ref("");

const formatDate = (d) =>
  new Date(d).toLocaleDateString(locale.value === "fi" ? "fi-FI" : "en-GB");
const dateAndCup = (item) =>
  [formatDate(item.start_date), item.isCupCompetition && item.cup_name]
    .filter(Boolean)
    .join(" · ");

const headers = computed(() => {
  const name = { key: "name", title: t("dashboard.col-competition") };
  const status = {
    key: "status",
    title: t("dashboard.col-status"),
    sortable: false,
  };
  if (narrow.value) {
    // the search finds everything in the cell
    const value = (item) =>
      [item.name, item.locality, dateAndCup(item)].join(" ");
    return [{ ...name, value }, status];
  }
  return [
    name,
    { key: "start_date", title: t("dashboard.col-date") },
    { key: "cup_name", title: t("dashboard.col-cup") },
    status,
  ];
});
</script>

<style scoped>
.comps {
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.comps__search {
  flex: 0 1 300px;
  min-width: 220px;
}
@media (max-width: 600px) {
  .comps__search {
    flex-basis: 100%;
  }
}
/* phones: the box has its own padding, so the cells need none at the edges */
.comps__table--narrow :deep(:is(th, td):first-child) {
  padding-left: 0;
}
.comps__table--narrow :deep(:is(th, td):last-child) {
  padding-right: 0;
}
.comps__table--narrow :deep(:is(th, td)) {
  padding-inline: 8px;
}
.comps :deep(tbody tr) {
  cursor: pointer;
}
.comps__name {
  gap: 4px 8px;
}
.comps__link {
  color: inherit;
  font-weight: 700;
  text-decoration: none;
}
.comps__link:hover {
  text-decoration: underline;
}
.comps__cup {
  color: inherit;
  text-decoration-color: rgba(128, 150, 165, 0.6);
  text-underline-offset: 3px;
}
.comps__cup:hover {
  text-decoration-color: currentColor;
}
.comps__link:focus-visible,
.comps__cup:focus-visible {
  outline: 3px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
  border-radius: 4px;
}
</style>
