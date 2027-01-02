<template>
  <!-- The best first, each with its placement. A wide list has the details in
       a column of their own, a narrow one under the title. -->
  <FsSection :tone="tone" :icon="icon" :title="title" flush>
    <ol class="ranked">
      <li
        v-for="(row, i) in rows"
        :key="i"
        class="ranked__row"
        :class="{ 'ranked__row--details': $slots.details }"
      >
        <PlacementBadge :placement="row.placement" />
        <div class="ranked__main"><slot name="main" :row="row" /></div>
        <div v-if="$slots.details" class="ranked__details">
          <slot name="details" :row="row" />
        </div>
        <strong class="fs-num ranked__value"
          ><slot name="value" :row="row"
        /></strong>
      </li>
    </ol>
  </FsSection>
</template>

<script setup>
import PlacementBadge from "../results/PlacementBadge.vue";
import FsSection from "../ui/FsSection.vue";

defineProps({
  title: { type: String, required: true },
  icon: { type: String, default: "" },
  tone: { type: String, default: "plain" },
  // [{ placement, ... }], from rankBy
  rows: { type: Array, default: () => [] },
});
</script>

<style scoped>
.ranked {
  container-type: inline-size;
  list-style: none;
  margin: 0;
  padding: 0;
}
.ranked__row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  column-gap: 12px;
  padding: 10px 24px;
}
.ranked__row + .ranked__row {
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.ranked__main,
.ranked__details {
  min-width: 0;
  overflow-wrap: anywhere;
}
/* under the title and the value */
.ranked__row--details > :first-child {
  grid-row: 1 / span 2;
}
.ranked__details {
  grid-column: 2 / -1;
  grid-row: 2;
}
.ranked__value {
  grid-column: 3;
  white-space: nowrap;
  text-align: end;
}
@container (min-width: 700px) {
  .ranked__row--details {
    /* the value's column is as wide on every row */
    grid-template-columns: auto minmax(0, 1fr) minmax(0, 1fr) 120px;
    column-gap: 16px;
  }
  .ranked__row--details > :first-child,
  .ranked__details {
    grid-row: 1;
  }
  .ranked__details {
    grid-column: 3;
  }
  .ranked__row--details > .ranked__value {
    grid-column: 4;
  }
}
@media (max-width: 599px) {
  .ranked__row {
    padding-inline: 16px;
  }
}
</style>
