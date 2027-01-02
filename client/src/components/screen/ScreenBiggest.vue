<template>
  <!-- Big screen: the three biggest fish of each species -->
  <section class="screen__full" aria-labelledby="screen-biggest-all">
    <h2 id="screen-biggest-all">{{ $t("screen.biggest") }}</h2>
    <p v-if="!species.length" class="screen__none">
      {{ $t("screen.no-fish") }}
    </p>
    <div class="screen__cards">
      <div
        v-for="(s, n) in species"
        :key="s.name"
        class="screen__card"
        :style="{ '--i': n, '--species': s.color }"
      >
        <h3>{{ s.name }}</h3>
        <ol class="screen__list">
          <li v-for="(f, i) in s.fishes" :key="f._id ?? i">
            <ScreenPlace :placement="i + 1" />
            <span class="screen__name screen__name--stacked">
              <strong>{{ f.captain_name }}</strong>
              <span>{{ $t("results-page.boat", { n: f.boat_number }) }}</span>
            </span>
            <span class="fs-num screen__item-points"
              >{{ formatNumber(f.weight) }} g</span
            >
          </li>
        </ol>
      </div>
    </div>
  </section>
</template>

<script setup>
import { formatNumber } from "@/utils/format";
import ScreenPlace from "./ScreenPlace.vue";

defineOptions({ name: "ScreenBiggest" });
defineProps({
  // from topFishesBySpecies()
  species: { type: Array, required: true },
});
</script>
