<template>
  <!-- The competition's cup: a link when the cup is public too -->
  <router-link
    v-if="competition.cup_public"
    :to="{ name: 'PublicCups', params: { id: competition.cup_id } }"
    class="cup-link"
    >{{ competition.cup_name }}</router-link
  >
  <template v-else>{{ competition.cup_name }}</template>
</template>

<script setup>
defineProps({
  // from CompetitionService.list({ winners: true })
  competition: { type: Object, required: true },
});
</script>

<style scoped>
.cup-link {
  color: inherit;
  text-decoration: underline;
  text-decoration-color: rgba(128, 150, 165, 0.6);
  text-underline-offset: 3px;
}
.cup-link:hover,
.cup-link:focus-visible {
  text-decoration-color: currentColor;
}
</style>
