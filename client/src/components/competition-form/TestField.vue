<template>
  <!-- "This is a test": always on in a test cup -->
  <div class="d-flex flex-column">
    <YesNoField
      :model-value="value || inTestCup"
      :label="$t('test-mark.competition')"
      :disabled="disabled || inTestCup"
      @update:model-value="value = $event"
    />
    <span class="fs-muted text-body-medium">{{
      inTestCup ? $t("test-mark.in-test-cup") : $t("test-mark.competition-help")
    }}</span>
  </div>
</template>

<script setup>
import YesNoField from "./YesNoField.vue";

const value = defineModel({ type: Boolean, default: false });
defineProps({
  inTestCup: Boolean,
  disabled: Boolean,
});
</script>
