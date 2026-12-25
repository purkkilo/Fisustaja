<template>
  <!-- Big screen: a boat's catch, a column per species; without a result
       the column labels. The columns are sized by their longest number. -->
  <span class="catch" :class="{ 'catch--head': !result }">
    <template v-if="!result">
      <span
        v-for="s in species"
        :key="s.id"
        class="catch__cell"
        :style="{ '--width': s.width, '--species': s.color }"
        ><span class="catch__name">{{ s.name }}</span
        >&nbsp;({{ s.unit }})</span
      >
    </template>
    <template v-else>
      <span
        v-for="(weight, i) in weights"
        :key="species[i].id"
        class="fs-num catch__cell"
        :class="{ 'catch__cell--none': !weight }"
        :style="{ '--width': species[i].width }"
        >{{ weight ? formatNumber(weight) : "–" }}</span
      >
    </template>
  </span>
</template>

<script setup>
import { formatNumber } from "@/utils/format";
import { computed } from "vue";
import { catchBySpecies } from "@/utils/bigScreen";

defineOptions({ name: "CatchCells" });
const props = defineProps({
  // from catchColumns: { id, name, color, unit, width }
  species: { type: Array, required: true },
  result: { type: Object, default: null },
});
const weights = computed(() => catchBySpecies(props.result, props.species));
</script>

<style scoped>
.catch {
  display: flex;
  flex: 0 0 auto;
  align-self: stretch;
}
.catch__cell {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  width: calc(var(--width) * 1em);
  white-space: nowrap;
}
/* the labels are smaller (0.75em), the columns as wide */
.catch--head .catch__cell {
  position: relative;
  box-sizing: border-box;
  width: calc(var(--width) * 1em / 0.75);
  padding-left: 0.8em;
}
.catch--head .catch__cell::after {
  content: "";
  position: absolute;
  inset: auto 0 0 0.8em;
  height: 0.2em;
  background: var(--species, currentColor);
}
.catch__name {
  overflow: hidden;
  text-overflow: ellipsis;
}
.catch__cell--none {
  color: var(--soft);
  opacity: 0.6;
}
</style>
