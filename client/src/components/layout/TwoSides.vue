<template>
  <!-- What this laptop and the other one have of a boat, side by side; what
       differs is highlighted. The slots are for choosing one of them. -->
  <div class="sides">
    <section
      v-for="(side, index) in ['mine', 'theirs']"
      :key="side"
      class="sides__card"
    >
      <h3 class="fs-eyebrow">{{ $t(`unsent.${side}`) }}</h3>
      <dl>
        <div v-for="row in rows" :key="row.title" class="sides__row">
          <dt>{{ row.title }}</dt>
          <dd :class="{ sides__changed: row.values[0] !== row.values[1] }">
            {{ row.values[index] }}
          </dd>
        </div>
      </dl>
      <slot :name="side" />
    </section>
  </div>
</template>

<script setup>
defineProps({
  // [{ title, values: [on this laptop, on the other one] }] as texts
  rows: { type: Array, required: true },
});
</script>

<style scoped>
.sides {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr));
  gap: 12px;
  width: 100%;
  max-width: 760px;
}
.sides__card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 12px;
  background: rgb(var(--v-theme-surface));
}
.sides__card h3 {
  margin: 0;
}
.sides__card dl {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
  width: 100%;
  margin: 0;
}
.sides__row {
  display: grid;
  grid-template-columns: 116px minmax(0, 1fr);
  align-items: baseline;
  gap: 10px;
}
.sides__row dt {
  font-size: 14px;
  color: rgb(var(--v-theme-muted));
}
.sides__row dd {
  justify-self: start;
  max-width: 100%;
  margin: 0;
  font-weight: 700;
  overflow-wrap: anywhere;
}
.sides__changed {
  padding: 2px 10px;
  border-radius: 8px;
  background: rgb(var(--v-theme-results-soft));
  box-shadow: inset 0 0 0 1px rgba(var(--v-theme-warning), 0.6);
}
</style>
