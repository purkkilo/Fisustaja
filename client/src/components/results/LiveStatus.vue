<template>
  <!-- Small card: when the results were updated, and whether they keep
       updating by themselves -->
  <div class="live" :class="{ 'live--on': active }" role="status">
    <span aria-hidden="true" class="live__dot"></span>
    <div>
      <div v-if="active" class="font-weight-bold">
        {{ $t("results-page.live") }}
      </div>
      <div class="fs-muted fs-num">
        {{ $t("results-page.updated-at", { time: updatedAt }) }}
      </div>
    </div>
  </div>
</template>

<script setup>
defineProps({
  // the time as shown, "14.05"
  updatedAt: { type: String, required: true },
  active: Boolean,
});
</script>

<style scoped>
.live {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  padding: 6px 16px 6px 14px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 12px;
  background: rgb(var(--v-theme-surface));
  font-size: 13px;
  line-height: 1.35;
}
/* the first letter as in a sentence: the time stands on its own line */
.live .fs-muted::first-letter {
  text-transform: uppercase;
}
.live__dot {
  flex: 0 0 auto;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: rgba(var(--v-border-color), 0.35);
}
.live--on .live__dot {
  background: rgb(var(--v-theme-signing));
  animation: live-pulse 2s ease-out infinite;
}
@keyframes live-pulse {
  0% {
    box-shadow: 0 0 0 0 rgba(var(--v-theme-signing), 0.55);
  }
  100% {
    box-shadow: 0 0 0 8px rgba(var(--v-theme-signing), 0);
  }
}
@media (prefers-reduced-motion: reduce) {
  .live--on .live__dot {
    animation: none;
  }
}
</style>
