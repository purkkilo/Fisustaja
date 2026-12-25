<template>
  <!-- "This is a test cup" in the cup's forms -->
  <v-checkbox
    v-model="value"
    :label="$t('test-mark.cup')"
    :messages="$t('test-mark.cup-help')"
    density="compact"
    color="signing"
  />
</template>

<script setup>
const value = defineModel({ type: Boolean, default: false });
</script>

<style scoped>
:deep(.v-messages) {
  font-size: 14px;
  line-height: 1.4;
}
:deep(.v-messages__message) {
  line-height: inherit;
}
</style>
