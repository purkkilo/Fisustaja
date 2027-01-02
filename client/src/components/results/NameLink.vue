<template>
  <!-- A captain's name. On the public pages it opens everything with that
       name; elsewhere (and for names too short to search) it is just text.
       nofollow: search engines needn't open every name there is. -->
  <router-link
    v-if="linked && searchable(name)"
    :to="nameRoute(name)"
    rel="nofollow"
    class="name-link"
    :title="$t('names-page.open', { name })"
    >{{ name }}</router-link
  >
  <template v-else>{{ name }}</template>
</template>

<script setup>
import { inject } from "vue";
import { nameRoute, searchable } from "@/utils/nameSearch";

defineProps({ name: { type: String, default: "" } });
// CompetitionResults provides it
const linked = inject("linkNames", false);
</script>

<style scoped>
.name-link {
  color: inherit;
  text-decoration: underline;
  text-decoration-color: rgba(128, 150, 165, 0.6);
  text-underline-offset: 3px;
}
.name-link:hover,
.name-link:focus-visible {
  text-decoration-color: currentColor;
}
</style>
