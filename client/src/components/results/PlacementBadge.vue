<template>
  <!-- Placement: gold, silver and bronze for the first three, others plain -->
  <span class="place fs-num" :class="look">{{ placement ?? "–" }}</span>
</template>

<script setup>
import { computed } from "vue";

const props = defineProps({
  // null: not placed yet (still on the water)
  placement: { type: [Number, String], default: null },
});
const look = computed(() => {
  if (props.placement == null) return "place--none";
  const p = Number(props.placement);
  return { 1: "place--gold", 2: "place--silver", 3: "place--bronze" }[p] ?? "";
});
</script>

<style scoped>
.place {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  box-sizing: border-box;
  font-weight: 700;
}
/* medals look the same in the light and dark theme */
.place--gold {
  background: #f2c46d;
  border: 1px solid #d9a441;
  color: #3b2604;
}
.place--silver {
  background: #d5dde2;
  border: 1px solid #a9b7c0;
  color: #1f2d36;
}
.place--bronze {
  background: #e3b58f;
  border: 1px solid #c48a5b;
  color: #43230b;
}
</style>
