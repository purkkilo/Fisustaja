<template>
  <!-- How the competitions have changed, the closest wins, and the
       competitions with the most boats and fish -->
  <YearCharts v-if="years.length > 1" :years="years" />
  <p class="fs-muted">{{ $t("records-page.competitions-help") }}</p>
  <RankedList
    v-if="closest.length"
    tone="results"
    icon="mdi-podium"
    :title="$t('records-page.closest')"
    :rows="closest"
  >
    <template #main="{ row }">
      <RaceName :competition="row.competition" title />
    </template>
    <template #details="{ row }">
      <ol class="duel">
        <li
          v-for="(boat, i) in row.best"
          :key="i"
          class="duel__boat"
          :class="{ 'duel__boat--first': boat.placement === 1 }"
        >
          <PlacementBadge :placement="boat.placement" class="duel__place" />
          <span class="duel__name"><NameLink :name="boat.captain_name" /></span>
          <span class="fs-num fs-muted duel__points">{{
            points(boat.points)
          }}</span>
        </li>
      </ol>
    </template>
    <template #value="{ row }">{{
      row.gap ? points(row.gap) : $t("records-page.tie")
    }}</template>
  </RankedList>
  <div class="race-records">
    <RankedList
      v-if="boats.length"
      icon="mdi-sail-boat"
      :title="$t('records-page.most-boats')"
      :rows="boats"
    >
      <template #main="{ row }">
        <RaceName :competition="row.competition" title />
      </template>
      <template #value="{ row }"
        >{{ row.boats }} {{ $t("dashboard.boats") }}</template
      >
    </RankedList>
    <RankedList
      v-if="weight.length"
      icon="mdi-scale"
      :title="$t('records-page.most-fish')"
      :rows="weight"
    >
      <template #main="{ row }">
        <RaceName :competition="row.competition" title />
      </template>
      <template #value="{ row }">{{ kilos(row.weight) }} kg</template>
    </RankedList>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { formatNumber } from "@/utils/format";
import { rankBy } from "@/utils/results";
import NameLink from "../results/NameLink.vue";
import PlacementBadge from "../results/PlacementBadge.vue";
import RaceName from "./RaceName.vue";
import RankedList from "./RankedList.vue";
import YearCharts from "./YearCharts.vue";

const props = defineProps({
  // { closest: [{ competition, gap, best }], boats: [{ competition, boats }],
  //   weight: [{ competition, weight }] }
  races: { type: Object, required: true },
  // the averages of each year, see YearCharts
  years: { type: Array, default: () => [] },
});
const { t } = useI18n();

// the smallest difference first
const closest = computed(() =>
  rankBy(
    props.races.closest.map((race) => ({ ...race, closeness: -race.gap })),
    "closeness",
  ),
);
const boats = computed(() => rankBy(props.races.boats, "boats"));
const weight = computed(() => rankBy(props.races.weight, "weight"));

const points = (n) => t("results-page.points-value", { n: formatNumber(n) });
const kilos = (grams) => formatNumber(Math.round(grams / 100) / 10);
</script>

<style scoped>
.race-records {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(420px, 100%), 1fr));
  gap: 20px;
  align-items: start;
}
/* the winner and the second, one under the other */
.duel {
  list-style: none;
  margin: 0;
  padding: 4px 0 0;
  display: grid;
  /* the points are in line on every row */
  grid-template-columns: auto minmax(0, 170px) auto 1fr;
  gap: 2px 10px;
}
.duel__boat {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: center;
  min-height: 28px;
}
.duel__place {
  width: 22px;
  height: 22px;
  font-size: 12px;
}
.duel__boat--first .duel__name {
  font-weight: 700;
}
.duel__points {
  font-size: 13px;
  text-align: end;
  white-space: nowrap;
}
</style>
