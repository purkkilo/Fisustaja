<template>
  <!-- Placeholder of one text line: as tall as the text around it. With
       `height` a solid block instead, for a button, card or panel. -->
  <span
    class="fs-skel"
    :class="{ 'fs-skel--solid': height, 'fs-skel--on-dark': onDark }"
    :style="{ width, height, borderRadius: radius }"
    aria-hidden="true"
    >&nbsp;</span
  >
</template>

<script setup>
defineProps({
  width: { type: String, default: "100%" },
  height: { type: String, default: undefined },
  radius: { type: String, default: "8px" },
  // on the navy header
  onDark: Boolean,
});
</script>
