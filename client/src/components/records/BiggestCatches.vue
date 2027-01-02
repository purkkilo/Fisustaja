<template>
  <!-- What one boat caught in one competition: everything together, and one
       species at a time -->
  <p class="fs-muted">{{ $t("records-page.catches-help") }}</p>
  <template v-if="catches.total.length">
    <HeaviestList
      tone="results"
      :title="$t('records-page.whole-catch')"
      :fishes="catches.total"
    />
    <SpeciesGrid :species="catches.species" />
  </template>
  <p v-else class="fs-panel pa-8 fs-muted">
    {{ $t("records-page.no-catches") }}
  </p>
</template>

<script setup>
import HeaviestList from "./HeaviestList.vue";
import SpeciesGrid from "./SpeciesGrid.vue";

defineProps({
  // { total: [{ weight, captain_name, competition }], species: [{ name, fishes }] }
  catches: { type: Object, required: true },
});
</script>
