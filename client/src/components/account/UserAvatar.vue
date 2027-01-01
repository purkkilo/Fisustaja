<template>
  <!-- The user's initials; the name is always next to it or in a label -->
  <v-avatar
    color="signing"
    :size="size"
    class="font-weight-bold"
    :style="{ fontSize: `${Math.round(size * 0.4)}px` }"
    aria-hidden="true"
    >{{ initials }}</v-avatar
  >
</template>

<script setup>
import { computed } from "vue";

const props = defineProps({
  name: { type: String, default: "" },
  size: { type: Number, default: 38 },
});

const initials = computed(() =>
  (props.name.trim() || "?")
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase(),
);
</script>
