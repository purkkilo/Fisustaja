<template>
  <!-- Header of a dashboard list: its name, how many, and an action -->
  <div class="list-head">
    <h2 :id="titleId">
      {{ title }}
      <span v-if="count" class="list-head__count fs-muted fs-num">{{
        count
      }}</span>
    </h2>
    <slot />
  </div>
</template>

<script setup>
defineProps({
  title: { type: String, required: true },
  // for the section's aria-labelledby
  titleId: { type: String, required: true },
  count: { type: Number, default: 0 },
});
</script>

<style scoped>
.list-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 24px;
  /* as tall with a button as with a search field */
  min-height: 48px;
}
.list-head h2 {
  margin: 0;
  font-size: 22px;
}
.list-head__count {
  margin-left: 6px;
  font-size: 16px;
  font-weight: 500;
}
</style>
