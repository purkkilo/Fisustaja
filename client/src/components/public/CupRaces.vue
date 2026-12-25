<template>
  <!-- The public cup's competitions in race order: each opens its results -->
  <FsSection
    tone="results"
    icon="mdi-calendar-multiple"
    :title="$t('comp.plural')"
    flush
  >
    <v-data-table
      :headers="columns"
      :items="races"
      item-value="_id"
      :items-per-page="-1"
      :loading="loading"
      hide-default-footer
      density="comfortable"
      class="races"
    >
      <template v-if="!races.length" #loading>
        <SkeletonRows :rows="expected" :row-height="narrow ? 98 : 58" />
      </template>
      <template #no-data>{{ $t("cup-page.no-public") }}</template>
      <template #[`item.start_date`]="{ item }">
        <span class="fs-num">{{ formatDate(item.start_date) }}</span>
      </template>
      <template #[`item.name`]="{ item }">
        <span class="d-flex flex-column py-2">
          <router-link :to="resultsOf(item)" class="races__link fs-tap">{{
            item.name
          }}</router-link>
          <span class="fs-muted text-body-small">{{ item.locality }}</span>
          <!-- phones: the columns that don't fit -->
          <span v-if="narrow" class="fs-muted text-body-small fs-num"
            >{{ formatDate(item.start_date) }} · {{ item.boats }}
            {{ $t("dashboard.boats") }}</span
          >
        </span>
      </template>
      <template #[`item.winner`]="{ item }">
        <StatusChip v-if="!item.final" :status="competitionStatus(item)" />
        <span v-else-if="item.winners.length" class="d-flex flex-column">
          <NameLink
            v-for="w in item.winners"
            :key="w.boat_number"
            :name="w.captain_name"
          />
        </span>
        <span v-else class="fs-muted">–</span>
      </template>
      <template #[`item.boats`]="{ item }">
        <span class="fs-num">{{ item.boats }}</span>
      </template>
      <template #[`item.open`]="{ item }">
        <v-btn
          variant="text"
          color="results"
          icon="mdi-arrow-right"
          density="comfortable"
          :to="resultsOf(item)"
          :title="$t('public-page.open-results')"
          :aria-label="`${$t('public-page.open-results')}: ${item.name}`"
        />
      </template>
    </v-data-table>
  </FsSection>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useDisplay } from "vuetify";
import { useSkeletonCount } from "@/composables/useSkeletonCount";
import { competitionStatus } from "@/utils/competitionStatus";
import { cupRaces } from "@/utils/cupResults";
import { formatDate } from "@/utils/format";
import NameLink from "../results/NameLink.vue";
import SkeletonRows from "../skeleton/SkeletonRows.vue";
import StatusChip from "../StatusChip.vue";
import FsSection from "../ui/FsSection.vue";

const props = defineProps({
  competitions: { type: Array, default: () => [] },
  results: { type: Array, default: () => [] },
  loading: Boolean,
});

const { t } = useI18n();
const { smAndDown: narrow } = useDisplay();

const races = computed(() => cupRaces(props.competitions, props.results));
const expected = useSkeletonCount(
  "public-cup-races",
  () => (props.loading ? null : props.competitions.length),
  { fallback: 6, max: 12 },
);

// the competition's page then leads back to this cup
const resultsOf = (race) => ({
  name: "PublicResults",
  params: { id: race._id },
  query: { cup: race.cup_id },
});

const columns = computed(() => {
  const name = { key: "name", title: t("comp.normal") };
  // sorted by the name; an unfinished competition has none
  const winner = {
    key: "winner",
    title: t("cup-page.winner"),
    value: (race) => race.winners.map((w) => w.captain_name).join(" "),
  };
  const open = { key: "open", title: "", sortable: false, align: "end" };
  if (narrow.value) return [name, winner];
  return [
    { key: "start_date", title: t("dashboard.col-date") },
    name,
    winner,
    { key: "boats", title: t("cup-page.boat-count"), align: "end" },
    open,
  ];
});
</script>

<style scoped>
.races__link {
  color: inherit;
  font-weight: 700;
  text-decoration: underline;
  text-decoration-color: rgba(128, 150, 165, 0.6);
  text-underline-offset: 3px;
}
.races__link:hover,
.races__link:focus-visible {
  text-decoration-color: currentColor;
}
</style>
