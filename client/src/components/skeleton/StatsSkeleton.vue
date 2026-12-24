<template>
  <!-- Placeholder of a statistics view: key numbers and charts -->
  <div class="skel-stats">
    <div v-if="tiles" class="skel-stats__tiles">
      <SkeletonBar v-for="n in tiles" :key="n" height="112px" radius="14px" />
    </div>
    <SkeletonBar v-else width="320px" height="48px" radius="12px" />
    <div class="skel-stats__charts">
      <SkeletonPanel
        v-for="n in charts"
        :key="n"
        :rows="0"
        height="460px"
        class="skel-stats__chart"
      />
    </div>
  </div>
</template>

<script setup>
import SkeletonBar from "./SkeletonBar.vue";
import SkeletonPanel from "./SkeletonPanel.vue";

defineProps({
  tiles: { type: Number, default: 0 },
  charts: { type: Number, default: 1 },
});
</script>

<style scoped>
.skel-stats {
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.skel-stats__tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 16px;
}
.skel-stats__charts {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
}
.skel-stats__chart {
  flex: 1 1 420px;
}
</style>
