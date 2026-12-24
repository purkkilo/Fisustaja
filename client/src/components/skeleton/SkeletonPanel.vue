<template>
  <!-- Placeholder of a whole panel: a heading and rows -->
  <div class="fs-panel skel-panel" :style="{ minHeight: height }">
    <div class="skel-panel__head"><SkeletonBar width="180px" /></div>
    <SkeletonRows :rows="rows" :row-height="rowHeight" />
  </div>
</template>

<script setup>
import SkeletonBar from "./SkeletonBar.vue";
import SkeletonRows from "./SkeletonRows.vue";

defineProps({
  rows: { type: Number, default: 5 },
  rowHeight: { type: Number, default: 48 },
  height: { type: String, default: undefined },
});
</script>

<style scoped>
.skel-panel {
  box-sizing: border-box;
  min-width: 0;
  padding: 0 24px 16px;
}
.skel-panel__head {
  display: flex;
  align-items: center;
  height: 60px;
  font-size: 20px;
}
</style>
