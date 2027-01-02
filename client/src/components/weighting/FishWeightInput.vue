<template>
  <!-- One species of the boat's catch. "+" adds a part weighing for catches
       too heavy for the scale in one go; the parts are summed. -->
  <div class="fish-row">
    <div class="fish-row__name">
      <span class="font-weight-bold">{{ name }}</span>
      <span
        v-if="minsize && minsize !== '0'"
        class="fs-muted text-body-small"
        >{{ $t("weighing-page.min-size", { size: minsize }) }}</span
      >
    </div>
    <span class="fish-row__mult fs-num">× {{ multiplierText }}</span>
    <div class="fish-row__weight">
      <div class="d-flex align-center ga-2">
        <span class="fish-row__field">
          <input
            :id="inputId"
            :value="modelValue ?? ''"
            :aria-label="$t('weighing-page.weight-of', { fish: name })"
            :aria-invalid="isDecimal(modelValue) || undefined"
            inputmode="numeric"
            autocomplete="off"
            class="fish-row__input fs-num"
            :disabled="disabled"
            @input="onType(cleaned($event))"
          />
          <span aria-hidden="true" class="fish-row__unit">g</span>
        </span>
        <v-btn
          icon="mdi-plus"
          variant="tonal"
          color="weighing"
          :disabled="disabled"
          :aria-label="$t('weighing-page.add-part', { fish: name })"
          :title="$t('weighing-page.add-part', { fish: name })"
          @click="adding = !adding"
        />
      </div>
      <div v-if="adding" class="fish-row__part">
        <input
          :value="part"
          :aria-label="$t('weighing-page.part-weight')"
          :aria-invalid="isDecimal(part) || undefined"
          :placeholder="$t('weighing-page.part-weight')"
          inputmode="numeric"
          class="fish-row__input fish-row__input--small fs-num"
          @input="part = cleaned($event)"
          @keydown.enter.prevent="addPart"
        />
        <v-btn
          size="small"
          color="weighing"
          :disabled="!gramsOf(part)"
          @click="addPart"
          >{{ $t("weighing-page.add") }}</v-btn
        >
        <v-btn size="small" variant="text" @click="cancelPart">{{
          $t("cancel")
        }}</v-btn>
      </div>
      <GramsHint :value="modelValue" @use="onType" />
      <GramsHint :value="part" @use="(grams) => (part = String(grams))" />
      <span v-if="parts.length > 1" class="fish-row__parts fs-num">{{
        $t("weighing-page.parts", {
          n: parts.length,
          list: parts.map(format).join(" + "),
        })
      }}</span>
    </div>
    <span class="fish-row__points fs-num">{{ formatNumber(points) }}</span>
  </div>
</template>

<script setup>
import { computed, ref } from "vue";
import { formatNumber } from "@/utils/format";
import { language } from "@/utils/language";
import { gramsOf, isDecimal, weightText } from "@/utils/weighing";
import GramsHint from "./GramsHint.vue";

const props = defineProps({
  modelValue: { type: [Number, String], default: null },
  name: { type: String, required: true },
  multiplier: { type: Number, default: 1 },
  minsize: { type: [Number, String], default: null },
  inputId: { type: String, default: undefined },
  disabled: Boolean,
});
const emit = defineEmits(["update:modelValue"]);
// part weighings of the boat on the scale (only their sum is saved)
const parts = defineModel("parts", { type: Array, default: () => [] });

const adding = ref(false);
const part = ref("");

const grams = computed(() => gramsOf(props.modelValue));
const points = computed(() => Math.round(grams.value * props.multiplier));
const multiplierText = computed(() =>
  props.multiplier.toLocaleString(language.value, { minimumFractionDigits: 1 }),
);

/** The field's text without letters and spaces, also in the field itself. */
function cleaned({ target }) {
  const text = weightText(target.value);
  if (text !== target.value) target.value = text;
  return text;
}

// "1,5" stays as it was typed: GramsHint asks what it means
function onType(value) {
  parts.value = []; // typed by hand: the parts no longer add up
  const typed = isDecimal(value) ? value : gramsOf(value);
  emit("update:modelValue", value === "" ? null : typed);
}

function addPart() {
  const addition = gramsOf(part.value);
  if (!addition) return;
  const list = parts.value.length
    ? parts.value
    : grams.value
      ? [grams.value]
      : [];
  const added = [...list, addition];
  parts.value = added;
  emit(
    "update:modelValue",
    added.reduce((sum, g) => sum + g, 0),
  );
  cancelPart();
}

function cancelPart() {
  part.value = "";
  adding.value = false;
}
</script>

<style scoped>
.fish-row {
  display: grid;
  /* set in Weighting.vue, shared with the column labels */
  grid-template-columns: var(--weight-columns);
  align-items: start;
  gap: 12px;
  padding: 14px 0;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
@container weights (max-width: 469px) {
  .fish-row {
    grid-template-columns: 1fr auto;
  }
}
.fish-row__name {
  display: flex;
  flex-direction: column;
  padding-top: 10px;
  font-size: 16px;
}
.fish-row__mult {
  align-self: start;
  margin-top: 10px;
  justify-self: start;
  padding: 2px 10px;
  border-radius: 999px;
  background: rgb(var(--v-theme-weighing-soft));
  font-weight: 700;
  font-size: 14px;
}
.fish-row__weight {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.fish-row__field {
  position: relative;
}
.fish-row__unit {
  position: absolute;
  top: 0;
  right: 14px;
  line-height: 48px;
  color: rgb(var(--v-theme-muted));
  font-weight: 600;
  pointer-events: none;
}
.fish-row__input {
  width: 150px;
  height: 48px;
  box-sizing: border-box;
  padding: 0 32px 0 14px;
  border: 2px solid rgba(var(--v-border-color), 0.3);
  border-radius: 10px;
  background: rgb(var(--v-theme-surface));
  color: inherit;
  font: inherit;
  font-size: 19px;
  font-weight: 700;
  text-align: right;
}
.fish-row__input:focus {
  outline: 3px solid rgba(var(--v-theme-weighing), 0.35);
  border-color: rgb(var(--v-theme-weighing));
}
.fish-row__input[aria-invalid] {
  border-color: rgb(var(--v-theme-error));
}
.fish-row__input--small {
  width: 130px;
  height: 40px;
  padding-right: 14px;
  font-size: 16px;
}
.fish-row__part {
  display: flex;
  align-items: center;
  gap: 6px;
}
.fish-row__parts {
  font-size: 13px;
  color: rgb(var(--v-theme-muted));
}
.fish-row__points {
  padding-top: 10px;
  text-align: right;
  font-weight: 700;
  font-size: 17px;
}
</style>
