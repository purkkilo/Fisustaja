<template>
  <!-- A titled group of cards on the public browse pages -->
  <section :aria-labelledby="titleId" class="browse">
    <h2 :id="titleId" class="browse__title">
      <SkeletonBar v-if="loading" width="180px" />
      <template v-else>
        {{ title }}
        <span class="fs-num browse__count">{{ count }}</span>
      </template>
    </h2>
    <div class="browse__grid"><slot /></div>
  </section>
</template>

<script setup>
import { useId } from "vue";
import SkeletonBar from "../skeleton/SkeletonBar.vue";

defineOptions({ name: "BrowseGroup" });
defineProps({
  title: { type: String, default: "" },
  count: { type: Number, default: 0 },
  // placeholder cards are shown
  loading: Boolean,
});
const titleId = useId();
</script>

<style scoped>
.browse {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.browse__title {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  font-size: 20px;
}
.browse__count {
  padding: 1px 10px;
  border-radius: 999px;
  background: rgb(var(--v-theme-results-soft));
  font-size: 14px;
}
/* phones first: one column, more as the screen grows */
.browse__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}
@media (min-width: 640px) {
  .browse__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (min-width: 1040px) {
  .browse__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
