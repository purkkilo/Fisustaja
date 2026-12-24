<template>
  <!-- Placeholder of a competition page (/c/:id/...) while the competition
       itself loads. The blocks sit where the page's own panels will. -->
  <div class="fs-page skel-page" :class="`skel-page--${page}`">
    <ResultsSkeleton
      v-if="page === 'Results'"
      bar
      :view="$route.query.tab || undefined"
      :banner="!!expected.banner"
      :podium="!!expected.podium"
    />
    <template v-else>
      <div v-if="page === 'Overview'" class="skel-page__tiles">
        <SkeletonBar v-for="n in 3" :key="n" height="100%" radius="14px" />
      </div>
      <div class="skel-page__grid">
        <SkeletonPanel
          v-for="(panel, i) in PANELS[page] || PANELS.Overview"
          :key="i"
          v-bind="panel"
        />
      </div>
    </template>
  </div>
</template>

<script setup>
import { skeletonCount } from "@/utils/skeletonCounts";
import ResultsSkeleton from "./ResultsSkeleton.vue";
import SkeletonBar from "./SkeletonBar.vue";
import SkeletonPanel from "./SkeletonPanel.vue";

defineProps({
  // route name: Overview, Signing, Weighting, Results or CompSettings
  page: { type: String, required: true },
});

// same widths (flex) as in the views
const PANELS = {
  Overview: [
    { rows: 4, rowHeight: 56, style: { flex: "2 1 520px" } },
    { rows: 7, rowHeight: 54, style: { flex: "1 1 300px" } },
  ],
  Signing: [
    { rows: 14, class: "skel-page__list", style: { flex: "2 1 560px" } },
    { rows: 8, rowHeight: 76, class: "skel-page__form" },
  ],
  Weighting: [
    { rows: 10, rowHeight: 54, style: { flex: "1 1 250px" } },
    { rows: 3, rowHeight: 60, style: { flex: "2.4 1 520px" } },
    { rows: 10, rowHeight: 60, style: { flex: "1 1 260px" } },
  ],
  CompSettings: [
    { rows: 9, rowHeight: 50, style: { flex: "2 1 520px" } },
    { rows: 2, rowHeight: 60, style: { flex: "1 1 300px" } },
  ],
};

const expected = {
  banner: skeletonCount("results-banner", { fallback: 0, min: 0 }),
  podium: skeletonCount("results-podium", { fallback: 1, min: 0 }),
};
</script>

<style scoped>
.skel-page {
  container: skel-page / inline-size;
}
.skel-page--Overview {
  max-width: 1320px;
}
.skel-page--CompSettings {
  max-width: 1240px;
}
.skel-page__tiles {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-auto-rows: 137px;
  gap: 16px;
}
@media (max-width: 800px) {
  .skel-page__tiles {
    grid-template-columns: minmax(0, 1fr);
    grid-auto-rows: 123px;
  }
}
.skel-page__grid {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  align-items: flex-start;
}
.skel-page__form {
  flex: 1 1 360px;
}
/* the form comes first when there is no room side by side (Signing.vue) */
@container skel-page (max-width: 943px) {
  .skel-page__form {
    order: -1;
    flex-basis: 100%;
  }
}
</style>
