<template>
  <!-- The leaderboard as a list for phones: placement, boat, points -->
  <ol class="pboard" :aria-label="$t('results-page.leaderboard')">
    <li v-for="row in rows" :key="row.boat_number" class="pboard__row">
      <PlacementBadge :placement="row.placement" />
      <span class="pboard__who">
        <span class="font-weight-bold">{{ row.captain_name }}</span>
        <span class="fs-muted text-body-small">
          {{ $t("results-page.boat", { n: row.boat_number }) }}
          <template v-if="row.placement == null">
            · {{ $t("public-page.on-water") }}</template
          >
          <template v-else-if="showCup">
            · {{ $t("cup.normal") }} {{ row.cup_points_total }} p</template
          >
        </span>
      </span>
      <span class="fs-num pboard__points">{{ format(row.total_points) }}</span>
    </li>
  </ol>
  <p v-if="!rows.length" class="fs-muted">{{ $t("public-page.no-boats") }}</p>
</template>

<script setup>
import PlacementBadge from "./PlacementBadge.vue";

defineOptions({ name: "PhoneLeaderboard" });
defineProps({
  // normal_points rows (placement, boat_number, captain_name, points...)
  rows: { type: Array, default: () => [] },
  showCup: Boolean,
});
const format = (n) => Number(n || 0).toLocaleString("fi-FI");
</script>

<style scoped>
.pboard {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}
.pboard__row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.pboard__row:last-child {
  border-bottom: 0;
}
.pboard__who {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
}
.pboard__points {
  font-size: 18px;
  font-weight: 700;
}
</style>
