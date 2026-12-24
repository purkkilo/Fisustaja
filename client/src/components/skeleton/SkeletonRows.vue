<template>
  <!-- Placeholder rows of a table or list, as tall as the real ones. In a
       v-data-table they go into the "loading" slot. -->
  <div class="skel-rows" aria-busy="true">
    <span class="d-sr-only">{{ $t("loading") }}</span>
    <div
      v-for="n in rows"
      :key="n"
      aria-hidden="true"
      class="skel-rows__row"
      :style="{ height: `${rowHeight}px` }"
    >
      <SkeletonBar
        v-if="avatar"
        width="38px"
        height="38px"
        radius="50%"
        class="skel-rows__avatar"
      />
      <!-- uneven widths, so it reads as text -->
      <SkeletonBar :width="`${30 + ((n * 7) % 15)}%`" />
      <SkeletonBar class="skel-rows__end" :width="`${12 + ((n * 5) % 9)}%`" />
    </div>
  </div>
</template>

<script setup>
import SkeletonBar from "./SkeletonBar.vue";

defineProps({
  rows: { type: Number, default: 8 },
  rowHeight: { type: Number, default: 44 },
  // a round picture first, like in the user list
  avatar: Boolean,
});
</script>

<style scoped>
.skel-rows {
  width: 100%;
}
.skel-rows__row {
  display: flex;
  align-items: center;
  gap: 16px;
  box-sizing: border-box;
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.skel-rows__row:last-child {
  border-bottom: 0;
}
.skel-rows__avatar {
  flex: none;
}
.skel-rows__end {
  margin-left: auto;
}
</style>
