<template>
  <!-- The leaderboard as a list for phones. It follows the panel's view
       switch (fishes / points / signees) and search like the full table. -->
  <ol
    v-if="list.length"
    class="pboard"
    :aria-label="$t('results-page.leaderboard')"
  >
    <li v-for="row in list" :key="row.key" class="pboard__row">
      <PlacementBadge :placement="row.placement" />
      <span class="pboard__who">
        <span class="font-weight-bold"><NameLink :name="row.captain" /></span>
        <span class="fs-muted text-body-small">{{ detailText(row) }}</span>
      </span>
      <span v-if="started" class="fs-num pboard__points">{{
        $t("results-page.points-value", { n: formatNumber(row.points) })
      }}</span>
    </li>
  </ol>
  <p v-else class="fs-muted">
    {{ search ? $t("phone-board.no-match") : $t("public-page.no-boats") }}
  </p>
</template>

<script setup>
import { formatNumber } from "@/utils/format";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import NameLink from "./NameLink.vue";
import PlacementBadge from "./PlacementBadge.vue";
import { phoneLeaderboardRows } from "@/utils/phoneLeaderboard";

defineOptions({ name: "PhoneLeaderboard" });
const props = defineProps({
  // normal_points rows (placement, boat_number, captain_name, points...)
  rows: { type: Array, default: () => [] },
  // normal_weights rows: a column per fish id
  weights: { type: Array, default: () => [] },
  fishes: { type: Array, default: () => [] },
  view: { type: String, default: "fishes" },
  search: { type: String, default: "" },
  showCup: Boolean,
  // before the race: only who is coming
  started: { type: Boolean, default: true },
});
const { t } = useI18n();

const list = computed(() =>
  phoneLeaderboardRows(props.rows, {
    view: props.view,
    weights: props.weights,
    fishes: props.fishes,
    search: props.search,
    showCup: props.showCup,
    started: props.started,
  }),
);

function detailText(row) {
  return [
    t("results-page.boat", { n: row.boat }),
    ...row.details.map((d) => d.text ?? t(d.key, d.params ?? {})),
  ].join(" · ");
}
</script>

<style scoped>
.pboard {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}
.pboard__row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.pboard__row:last-child {
  border-bottom: 0;
}
.pboard__who {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
}
.pboard__points {
  font-size: 18px;
  font-weight: 700;
  white-space: nowrap;
}
</style>
