<template>
  <!-- Names of the crew, besides the captain and replacement captain: Enter
       or a comma after each name -->
  <v-combobox
    v-model="crew"
    :label="label"
    :hint="$t('crew-help')"
    persistent-hint
    :delimiters="[',', ';']"
    multiple
    chips
    closable-chips
    autocomplete="off"
    menu-icon=""
    hide-details="auto"
  />
</template>

<script setup>
const crew = defineModel({ type: Array, default: () => [] });
defineProps({ label: { type: String, required: true } });
</script>
