<template>
  <!-- Every competition in the database -->
  <v-data-table
    :headers="headers"
    :items="competitions"
    :search="search"
    :loading="loading"
    density="comfortable"
    class="fs-tight fs-tight--edge"
  >
    <template v-if="!competitions.length" #loading>
      <SkeletonRows :rows="skeletonRows" />
    </template>
    <template #[`item.start_date`]="{ item }">
      <span class="fs-num">{{ formatDate(item.start_date) }}</span>
    </template>
    <template #[`item.name`]="{ item }">
      <strong>{{ item.name }}</strong>
      <!-- phones: the columns that don't fit -->
      <div v-if="narrow" class="fs-muted text-body-small">
        {{ about(item).join(" · ") }}
      </div>
    </template>
    <template #[`item.cup_points_multiplier`]="{ item }">
      <span v-if="item.isCupCompetition" class="fs-num font-weight-bold"
        >× {{ formatNumber(item.cup_points_multiplier) }}</span
      >
    </template>
    <template #[`item.actions`]="{ item }">
      <div class="d-flex ga-1 justify-end">
        <v-btn
          icon="mdi-arrow-right"
          variant="text"
          size="small"
          color="weighing"
          :aria-label="`${$t('go-to-competition')}: ${item.name}`"
          :title="$t('go-to-competition')"
          :to="competitionPath(item._id)"
        />
        <v-btn
          icon="mdi-delete-outline"
          variant="text"
          size="small"
          color="error"
          :aria-label="`${$t('button.delete-comp')}: ${item.name}`"
          :title="$t('button.delete-comp')"
          :loading="deleting"
          @click="emit('delete', item)"
        />
      </div>
    </template>
  </v-data-table>
</template>

<script setup>
import { computed } from "vue";
import { useDisplay } from "vuetify";
import { t } from "@/i18n";
import { formatDate, formatNumber } from "@/utils/format";
import { competitionPath } from "@/utils/routes";
import SkeletonRows from "../skeleton/SkeletonRows.vue";

defineProps({
  competitions: { type: Array, default: () => [] },
  search: { type: String, default: "" },
  loading: Boolean,
  skeletonRows: { type: Number, default: 10 },
  deleting: Boolean,
});
const emit = defineEmits(["delete"]);

const { smAndDown: narrow } = useDisplay();
const about = (item) =>
  [formatDate(item.start_date), item.username, item.cup_name].filter(Boolean);

const headers = computed(() => {
  const actions = { key: "actions", title: "", sortable: false, align: "end" };
  if (narrow.value) {
    return [
      {
        key: "name",
        title: t("name"),
        // the search finds everything in the cell
        value: (item) => [item.name, ...about(item)].join(" "),
      },
      actions,
    ];
  }
  return [
    { key: "start_date", title: t("date") },
    { key: "name", title: t("name") },
    { key: "username", title: t("user") },
    { key: "cup_name", title: t("cup.normal") },
    { key: "cup_points_multiplier", title: t("overview-page.cup-multiplier") },
    actions,
  ];
});
</script>
