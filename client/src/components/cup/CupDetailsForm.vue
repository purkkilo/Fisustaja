<template>
  <!-- The cup's name, year and how many of a boat's best results count -->
  <form class="d-flex flex-column ga-3" @submit.prevent="submit">
    <v-text-field
      v-model="form.name"
      :label="$t('name')"
      maxlength="40"
      hide-details="auto"
    />
    <v-text-field
      v-model="form.year"
      :label="$t('year')"
      type="number"
      maxlength="4"
      hide-details="auto"
    />
    <v-checkbox
      v-model="form.limited"
      :label="$t('cup-page.limit')"
      density="compact"
      hide-details
      color="signing"
    />
    <NumberStepper
      v-if="form.limited"
      v-model="form.limit"
      :label="$t('cup-page.counted')"
      :min="1"
      :maxlength="3"
    />
    <TestCupField v-model="form.isTest" />
    <v-btn
      type="submit"
      color="signing"
      variant="tonal"
      prepend-icon="mdi-check"
      :loading="saving"
      >{{ $t("save") }}</v-btn
    >
  </form>
</template>

<script setup>
import { reactive, watch } from "vue";
import NumberStepper from "@/components/competition-form/NumberStepper.vue";
import TestCupField from "./TestCupField.vue";

const props = defineProps({
  cup: { type: Object, default: null },
  saving: Boolean,
});
const emit = defineEmits(["save"]);

const form = reactive({
  name: "",
  year: "",
  limited: false,
  limit: 4,
  isTest: false,
});

watch(
  () => props.cup,
  (cup) => {
    const limit = Number(cup?.meaningful_competitions);
    form.name = cup?.name ?? "";
    form.year = cup?.year ?? "";
    form.limited = limit > 0;
    form.limit = limit > 0 ? limit : 4;
    form.isTest = !!cup?.isTest;
  },
  { immediate: true },
);

function submit() {
  emit("save", {
    name: form.name,
    year: form.year,
    limit: form.limited ? Number(form.limit) : null,
    isTest: form.isTest,
  });
}
</script>
