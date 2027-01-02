<template>
  <!-- Fishes or catches, the heaviest first, with who and where -->
  <RankedList :tone="tone" icon="mdi-fish" :title="title" :rows="ranked">
    <template #main="{ row }">
      <strong class="heaviest__who"
        ><NameLink :name="row.captain_name"
      /></strong>
    </template>
    <template #details="{ row }">
      <RaceName :competition="row.competition" />
    </template>
    <template #value="{ row }">{{ formatNumber(row.weight) }} g</template>
  </RankedList>
</template>

<script setup>
import { computed } from "vue";
import { formatNumber } from "@/utils/format";
import { rankBy } from "@/utils/results";
import NameLink from "../results/NameLink.vue";
import RaceName from "./RaceName.vue";
import RankedList from "./RankedList.vue";

const props = defineProps({
  title: { type: String, required: true },
  tone: { type: String, default: "plain" },
  // [{ weight, captain_name, competition }]
  fishes: { type: Array, default: () => [] },
});
const ranked = computed(() => rankBy(props.fishes, "weight"));
</script>

<style scoped>
/* high enough to tap next to the competition's link */
.heaviest__who :deep(.name-link) {
  display: inline-block;
  padding-block: 2px;
}
</style>
