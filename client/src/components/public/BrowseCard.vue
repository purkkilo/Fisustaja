<template>
  <!-- A card that opens a public competition or cup -->
  <router-link :to="to" class="pcard" :class="{ 'pcard--live': live }">
    <span v-if="$slots.top" class="pcard__top"><slot name="top" /></span>
    <span class="pcard__name">{{ name }}</span>
    <span class="fs-muted pcard__meta">{{ meta }}</span>
    <slot />
    <span class="pcard__open">
      {{ open }}
      <v-icon icon="mdi-arrow-right" size="18" />
    </span>
  </router-link>
</template>

<script setup>
defineOptions({ name: "BrowseCard" });
defineProps({
  to: { type: Object, required: true },
  name: { type: String, default: "" },
  // the line under the name
  meta: { type: String, default: "" },
  // what opens: "Avaa tulokset"
  open: { type: String, required: true },
  live: Boolean,
});
</script>

<style scoped>
.pcard {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 18px;
  border-radius: 16px;
  background: rgb(var(--v-theme-surface));
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  color: inherit;
  text-decoration: none;
  min-height: 150px;
}
.pcard:hover,
.pcard:focus-visible {
  border-color: rgb(var(--v-theme-results));
}
.pcard--live {
  border: 2px solid rgb(var(--v-theme-weighing));
}
.pcard__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.pcard__name {
  font-size: 20px;
  font-weight: 700;
  line-height: 1.2;
}
.pcard__meta {
  font-size: 14px;
}
.pcard__open {
  margin-top: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-weight: 700;
  color: rgb(var(--v-theme-results));
}
</style>
