<template>
  <!-- Competitions of a cup. Finished/public are changed in the
       competition's publish menu, which the chips open. -->
  <v-data-table
    :headers="columns"
    :items="competitions"
    :search="search"
    :loading="loading"
    density="comfortable"
  >
    <template v-if="!competitions.length" #loading>
      <SkeletonRows :rows="skeletonRows" :row-height="phone ? 96 : 54" />
    </template>
    <template #[`item.start_date`]="{ item }">
      <span class="fs-num">{{
        formatDateToLocaleDateString(item.start_date)
      }}</span>
    </template>
    <template #[`item.name`]="{ item }">
      <span class="d-flex flex-column py-2">
        <strong>{{ item.name }}</strong>
        <span class="fs-muted text-body-small">{{ item.locality }}</span>
      </span>
    </template>
    <template #[`item.status`]="{ item }">
      <v-chip
        size="small"
        variant="tonal"
        :color="item.status === 'final' ? 'results' : undefined"
        :prepend-icon="
          item.status === 'final' ? 'mdi-trophy' : 'mdi-timer-sand'
        "
        :to="publishLink(item)"
        :title="$t('publish-menu.change')"
        >{{ item.status === "final" ? $t("yes") : $t("no") }}</v-chip
      >
    </template>
    <template #[`item.isPublic`]="{ item }">
      <v-chip
        size="small"
        variant="tonal"
        :color="item.isPublic ? 'signing' : undefined"
        :prepend-icon="item.isPublic ? 'mdi-earth' : 'mdi-lock-outline'"
        :to="publishLink(item)"
        :title="$t('publish-menu.change')"
        >{{
          item.isPublic ? $t("dashboard.public") : $t("dashboard.private")
        }}</v-chip
      >
    </template>
    <template #[`item.cup_points_multiplier`]="{ item }">
      <span class="fs-num font-weight-bold"
        >× {{ item.cup_points_multiplier }}</span
      >
    </template>
    <template #[`item.choose`]="{ item }">
      <v-btn
        variant="text"
        color="weighing"
        append-icon="mdi-arrow-right"
        :disabled="loading"
        :to="competitionPath(item._id)"
        >{{ $t("dashboard.open") }}</v-btn
      >
    </template>
  </v-data-table>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useDisplay } from "vuetify";
import SkeletonRows from "../skeleton/SkeletonRows.vue";
import { formatDateToLocaleDateString } from "@/utils/format";
import { competitionPath } from "@/utils/routes";

defineProps({
  competitions: { type: Array, required: true },
  search: { type: String, default: "" },
  loading: { type: Boolean, default: false },
  skeletonRows: { type: Number, default: 5 },
});

const publishLink = (item) =>
  competitionPath(item._id, "overview", { publish: 1 });

const { t } = useI18n();
const { smAndDown: phone } = useDisplay();

const columns = computed(() => [
  { key: "start_date", title: t("date") },
  { key: "name", title: t("name") },
  { key: "status", title: t("ended"), width: 110 },
  { key: "isPublic", title: t("public"), width: 110 },
  { key: "cup_points_multiplier", title: t("overview-page.cup-multiplier") },
  { key: "choose", title: "", sortable: false, align: "end" },
]);
</script>
