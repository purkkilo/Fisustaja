<template>
  <!-- Placeholder of the dashboard's first card: today's competition, or the
       lower "nothing today" card. Sizes follow TodayCard. -->
  <section v-if="today" class="fs-panel skel-today" aria-busy="true">
    <span class="d-sr-only">{{ $t("loading") }}</span>
    <div class="skel-today__top">
      <div class="skel-today__title">
        <SkeletonBar class="skel-today__status" width="150px" />
        <SkeletonBar class="skel-today__name" width="min(420px, 100%)" />
        <SkeletonBar width="260px" />
      </div>
      <SkeletonBar width="150px" height="70px" />
    </div>
    <div class="skel-today__steps">
      <SkeletonBar v-for="n in 3" :key="n" height="100%" radius="14px" />
    </div>
    <div class="d-flex flex-wrap ga-3">
      <SkeletonBar width="200px" height="44px" />
      <SkeletonBar width="140px" height="44px" />
      <SkeletonBar width="190px" height="44px" />
    </div>
  </section>
  <section v-else class="fs-panel skel-today skel-today--none" aria-busy="true">
    <span class="d-sr-only">{{ $t("loading") }}</span>
    <SkeletonBar width="90px" />
    <SkeletonBar class="skel-today__none" width="min(320px, 100%)" />
    <SkeletonBar width="240px" />
  </section>
</template>

<script setup>
import SkeletonBar from "./SkeletonBar.vue";

defineProps({
  // expect a competition today
  today: Boolean,
});
</script>

<style scoped>
.skel-today {
  padding: 30px;
  display: flex;
  flex-direction: column;
  gap: 24px;
  border-radius: 20px;
}
.skel-today--none {
  padding: 28px;
  gap: 4px;
}
.skel-today__top {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 16px;
}
.skel-today__title {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1 1 360px;
}
.skel-today__status {
  line-height: 26px;
}
.skel-today__name {
  font-size: 38px;
  line-height: 1.1;
}
.skel-today__none {
  font-size: 28px;
}
.skel-today__steps {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-auto-rows: 135px;
  gap: 14px;
}
@media (max-width: 800px) {
  .skel-today__steps {
    grid-template-columns: minmax(0, 1fr);
    grid-auto-rows: 110px;
  }
}
</style>
