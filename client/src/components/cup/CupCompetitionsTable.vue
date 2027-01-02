<template>
  <!-- Competitions of a cup. Finished/public are changed in the
       competition's publish menu, which the chips open. -->
  <v-data-table
    :headers="columns"
    :items="competitions"
    :search="search"
    :loading="loading"
    density="comfortable"
    class="cup-comps"
  >
    <template v-if="!competitions.length" #loading>
      <SkeletonRows :rows="skeletonRows" :row-height="narrow ? 78 : 54" />
    </template>
    <template #[`item.start_date`]="{ item }">
      <span class="fs-num">{{ formatDate(item.start_date) }}</span>
    </template>
    <template #[`item.name`]="{ item }">
      <span class="d-flex flex-column py-2">
        <router-link
          :to="competitionPath(item._id)"
          class="cup-comps__link fs-tap"
          >{{ item.name }}</router-link
        >
        <span class="fs-muted text-body-small">{{ item.locality }}</span>
        <!-- phones: the columns that don't fit -->
        <span v-if="narrow" class="fs-muted text-body-small fs-num"
          >{{ formatDate(item.start_date) }} · ×
          {{ formatNumber(item.cup_points_multiplier) }}</span
        >
      </span>
    </template>
    <template #[`item.status`]="{ item }">
      <span class="cup-comps__chips">
        <v-chip
          size="small"
          variant="tonal"
          :color="item.status === 'final' ? 'results' : undefined"
          :prepend-icon="
            item.status === 'final' ? 'mdi-trophy' : 'mdi-timer-sand'
          "
          :to="publishLink(item)"
          :title="publishLink(item) && $t('publish-menu.change')"
          >{{ finishedText(item) }}</v-chip
        >
        <PublicChip v-if="narrow" :item="item" :to="publishLink(item)" />
      </span>
    </template>
    <template #[`item.isPublic`]="{ item }">
      <PublicChip :item="item" :to="publishLink(item)" />
    </template>
    <template #[`item.cup_points_multiplier`]="{ item }">
      <span class="fs-num font-weight-bold"
        >× {{ formatNumber(item.cup_points_multiplier) }}</span
      >
    </template>
    <template #[`item.choose`]="{ item }">
      <v-btn
        variant="text"
        color="weighing"
        icon="mdi-arrow-right"
        density="comfortable"
        :disabled="loading"
        :to="competitionPath(item._id)"
        :title="$t('dashboard.open')"
        :aria-label="`${$t('dashboard.open')}: ${item.name}`"
      />
    </template>
  </v-data-table>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useDisplay } from "vuetify";
import PublicChip from "./PublicChip.vue";
import SkeletonRows from "../skeleton/SkeletonRows.vue";
import { formatDate, formatNumber } from "@/utils/format";
import { competitionPath } from "@/utils/routes";
import { isOrganizer } from "@/utils/roles";

defineProps({
  competitions: { type: Array, required: true },
  search: { type: String, default: "" },
  loading: { type: Boolean, default: false },
  skeletonRows: { type: Number, default: 5 },
});

const publishLink = (item) =>
  isOrganizer(item)
    ? competitionPath(item._id, "overview", { publish: 1 })
    : undefined;

const { t } = useI18n();
const { smAndDown: narrow } = useDisplay();

// "yes" under the heading "Finished"; on phones the heading is "Status"
const finishedText = (item) => {
  const finished = item.status === "final";
  if (narrow.value) return t(finished ? "ended" : "cup-page.unfinished");
  return t(finished ? "yes" : "no");
};

const columns = computed(() => {
  const open = { key: "choose", title: "", sortable: false, align: "end" };
  if (narrow.value) {
    return [
      { key: "name", title: t("name") },
      { key: "status", title: t("dashboard.col-status") },
      open,
    ];
  }
  return [
    { key: "start_date", title: t("dashboard.col-date") },
    { key: "name", title: t("name") },
    { key: "status", title: t("ended") },
    { key: "isPublic", title: t("public") },
    { key: "cup_points_multiplier", title: t("cup-page.multiplier") },
    open,
  ];
});
</script>

<style scoped>
/* six columns fit next to the side panel */
.cup-comps :deep(th),
.cup-comps :deep(td) {
  padding-inline: 12px;
}
.cup-comps :deep(th:first-child),
.cup-comps :deep(td:first-child) {
  padding-left: 24px;
}
.cup-comps__link {
  color: inherit;
  font-weight: 700;
  text-decoration: none;
}
.cup-comps__link:hover {
  text-decoration: underline;
}
.cup-comps__link:focus-visible {
  outline: 3px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
  border-radius: 4px;
}
.cup-comps__chips {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}
</style>
