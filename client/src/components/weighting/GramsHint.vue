<template>
  <!-- Under a weight field with "1,5" in it: weights are whole grams -->
  <div v-if="isDecimal(value)" role="status" class="grams-hint">
    <span>{{ $t("weighing-page.not-grams") }}</span>
    <v-btn
      v-if="grams"
      size="small"
      variant="tonal"
      @click="emit('use', grams)"
      >{{
        $t("weighing-page.use-grams", { grams: formatNumber(grams) })
      }}</v-btn
    >
  </div>
</template>

<script setup>
import { computed } from "vue";
import { formatNumber } from "@/utils/format";
import { isDecimal, kilosAsGrams } from "@/utils/weighing";

const props = defineProps({
  value: { type: [Number, String], default: null },
});
const emit = defineEmits(["use"]);

const grams = computed(() => kilosAsGrams(props.value));
</script>

<style scoped>
.grams-hint {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  color: rgb(var(--v-theme-error));
  font-size: 14px;
  font-weight: 600;
}
</style>
