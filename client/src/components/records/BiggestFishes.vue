<template>
  <!-- The heaviest recorded fishes of each species -->
  <p class="fs-muted">{{ $t("records-page.fishes-help") }}</p>
  <SpeciesGrid v-if="species.length" :species="species" />
  <p v-else class="fs-panel pa-8 fs-muted">
    {{ $t("records-page.no-fishes") }}
  </p>
</template>

<script setup>
import SpeciesGrid from "./SpeciesGrid.vue";

defineProps({
  // [{ name, count, fishes: [{ weight, captain_name, competition }] }]
  species: { type: Array, default: () => [] },
});
</script>
