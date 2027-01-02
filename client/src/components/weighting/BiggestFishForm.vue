<template>
  <!-- The boat's biggest single fish; flags a new leader of the species -->
  <div class="biggest">
    <v-select
      v-model="fishName"
      :items="fishes"
      item-title="name"
      item-value="name"
      :label="$t('biggest-fish')"
      clearable
      hide-details
      :disabled="disabled"
      class="biggest__species"
    />
    <v-text-field
      :model-value="weight"
      :label="$t('weighing-page.weight')"
      inputmode="numeric"
      hide-details
      :error="isDecimal(weight)"
      :aria-invalid="isDecimal(weight) || undefined"
      :disabled="disabled || !fishName"
      class="biggest__weight"
      @update:model-value="(text) => (weight = weightText(text))"
    />
    <div class="biggest__note">
      <GramsHint :value="weight" @use="(grams) => (weight = String(grams))" />
      <span v-if="isNew" class="biggest__badge">{{
        $t("weighing-page.new-leader")
      }}</span>
      <span v-if="best" class="text-body-small font-weight-bold">{{
        $t("weighing-page.best-so-far", {
          fish: fishName,
          weight: formatNumber(best.weight),
          boat: best.boat_number,
        })
      }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { formatNumber } from "@/utils/format";
import { isDecimal, weightText } from "@/utils/weighing";
import GramsHint from "./GramsHint.vue";

const props = defineProps({
  fishes: { type: Array, required: true },
  // name -> { weight, boat_number } of the heaviest fish saved so far
  bestByName: { type: Object, default: () => ({}) },
  isNew: Boolean,
  disabled: Boolean,
});
const fishName = defineModel("fishName", { type: String, default: null });
const weight = defineModel("weight", { type: [Number, String], default: null });

const best = computed(() =>
  fishName.value ? props.bestByName[fishName.value] : null,
);
</script>

<style scoped>
.biggest {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 16px;
  border-radius: 14px;
  background: rgb(var(--v-theme-results-soft));
}
.biggest__species {
  flex: 1 1 160px;
}
.biggest__weight {
  flex: 1 1 130px;
}
.biggest__note {
  flex: 1 1 180px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}
.biggest__badge {
  padding: 3px 10px;
  border-radius: 999px;
  background: rgb(var(--v-theme-results));
  color: rgb(var(--v-theme-on-results));
  font-size: 13px;
  font-weight: 700;
}
</style>
