<template>
  <!-- Big screen: a placement, the first three as medals -->
  <span class="fs-num screen__place"
    ><span :class="medal">{{ placement }}</span></span
  >
</template>

<script setup>
import { computed } from "vue";

defineOptions({ name: "ScreenPlace" });
const props = defineProps({ placement: { type: Number, default: null } });
const medal = computed(() =>
  props.placement >= 1 && props.placement <= 3
    ? `screen__medal screen__medal--${props.placement}`
    : undefined,
);
</script>
