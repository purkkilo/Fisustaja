<template>
  <!-- Big screen: the competition in figures, and the catch by species -->
  <section class="screen__full" aria-labelledby="screen-catch">
    <h2 id="screen-catch">{{ $t("screen.view-catch") }}</h2>
    <div class="screen__tiles">
      <div class="screen__tile">
        <span class="fs-num">{{ counts.boats }}</span>
        <span>{{ $t("screen.boats") }}</span>
      </div>
      <div class="screen__tile screen__tile--water">
        <span class="fs-num">{{ counts.onWater }}</span>
        <span>{{ $t("screen.on-water") }}</span>
      </div>
      <div class="screen__tile screen__tile--weighed">
        <span class="fs-num">{{ counts.weighed }}</span>
        <span>{{ $t("screen.weighed") }}</span>
      </div>
      <div class="screen__tile">
        <span class="fs-num">{{ summary.withFishPct }} %</span>
        <span>{{
          $t("screen.with-fish", {
            n: summary.withFish,
            total: summary.boats,
          })
        }}</span>
      </div>
      <div class="screen__tile">
        <span class="fs-num">{{ formatKg(summary.totalWeight, lang) }}</span>
        <span>{{ $t("screen.total-kg") }}</span>
      </div>
      <div v-if="heaviest" class="screen__tile">
        <span class="fs-num">{{ formatNumber(heaviest.weight) }} g</span>
        <span>{{
          $t("screen.heaviest", {
            fish: heaviest.name,
            boat: heaviest.boat_number,
          })
        }}</span>
      </div>
    </div>
    <h2>{{ $t("screen.catch") }}</h2>
    <p v-if="!summary.totalWeight" class="screen__none">
      {{ $t("screen.no-fish") }}
    </p>
    <ul v-else class="screen__bars">
      <li
        v-for="(fish, i) in summary.species"
        :key="fish.name"
        :style="{ '--i': i }"
      >
        <span class="screen__bar-name">{{ fish.name }}</span>
        <span aria-hidden="true" class="screen__bar">
          <span
            :style="{
              width: fish.share + '%',
              background: fish.color || '#7cc4ee',
            }"
          ></span>
        </span>
        <span class="fs-num screen__item-points"
          >{{ formatKg(fish.weight, lang) }} kg</span
        >
      </li>
    </ul>
  </section>
</template>

<script setup>
import { computed } from "vue";
import { formatNumber } from "@/utils/format";
import { language } from "@/utils/language";
import { competitionSummary, formatKg } from "@/utils/overview";

defineOptions({ name: "ScreenCatch" });
const props = defineProps({
  competition: { type: Object, required: true },
  results: { type: Array, required: true },
  // from screenCounts()
  counts: { type: Object, required: true },
  // the biggest fish of each species
  biggest: { type: Array, required: true },
});

const lang = language;
const summary = computed(() =>
  competitionSummary(props.competition, props.results),
);
// the heaviest single fish of the competition
const heaviest = computed(
  () => [...props.biggest].sort((a, b) => b.weight - a.weight)[0] ?? null,
);
</script>
