<template>
  <!-- The heaviest of each species next to each other -->
  <div class="species">
    <HeaviestList
      v-for="s in species"
      :key="s.name"
      :title="s.name"
      :fishes="s.fishes"
    />
  </div>
</template>

<script setup>
import HeaviestList from "./HeaviestList.vue";

defineProps({
  // [{ name, fishes }]
  species: { type: Array, default: () => [] },
});
</script>

<style scoped>
.species {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(420px, 100%), 1fr));
  gap: 20px;
  align-items: start;
}
</style>
