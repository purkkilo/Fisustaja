<template>
  <!-- Add a cup signee, or edit one (pass `signee`) -->
  <v-dialog v-model="open" persistent max-width="560px" :aria-label="title">
    <v-card>
      <form @submit.prevent="submit">
        <v-card-title class="signee-dialog__title">
          {{ title }}
        </v-card-title>
        <v-card-text class="d-flex flex-column ga-3">
          <v-alert v-if="error" type="error" variant="tonal">{{
            $t(error)
          }}</v-alert>
          <NumberStepper
            v-if="!signee"
            v-model="form.boat_number"
            :label="$t('boat-number')"
            :min="1"
            :maxlength="6"
          />
          <v-text-field
            v-model="form.captain_name"
            :label="$t('captain-name') + ' *'"
            maxlength="40"
            hide-details="auto"
            autofocus
          />
          <v-text-field
            v-model="form.temp_captain_name"
            :label="$t('temp-captain-name')"
            maxlength="40"
            hide-details="auto"
          />
          <CrewField v-model="form.crew" :label="$t('crew')" />
          <v-text-field
            v-model="form.locality"
            :label="$t('locality-team') + (signee ? ' *' : '')"
            maxlength="40"
            hide-details="auto"
          />
          <small class="fs-muted">* {{ $t("must-fields") }}</small>
        </v-card-text>
        <v-card-actions class="pa-4">
          <v-spacer />
          <v-btn variant="text" :disabled="saving" @click="open = false">{{
            $t("cancel")
          }}</v-btn>
          <v-btn
            type="submit"
            @mousedown.prevent
            color="signing"
            variant="flat"
            :loading="saving"
            >{{ signee ? $t("save") : $t("add") }}</v-btn
          >
        </v-card-actions>
      </form>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { computed, reactive, watch } from "vue";
import { useI18n } from "vue-i18n";
import { finishTyping } from "@/utils/finishTyping";
import NumberStepper from "../competition-form/NumberStepper.vue";
import CrewField from "../signing/CrewField.vue";

const open = defineModel({ type: Boolean, default: false });
const props = defineProps({
  // the signee being edited; null = adding a new one
  signee: { type: Object, default: null },
  // number suggested for a new signee
  nextNumber: { type: Number, default: 1 },
  error: { type: String, default: "" },
  saving: { type: Boolean, default: false },
});
const emit = defineEmits(["save"]);

const { t } = useI18n();
const title = computed(() =>
  props.signee
    ? `${t("modify")} · ${t("boat-number-short")} ${props.signee.boat_number}`
    : `${t("add")} ${t("signee")}`,
);

const form = reactive({
  boat_number: 1,
  captain_name: "",
  temp_captain_name: "",
  crew: [],
  locality: "",
});

// the button takes no focus when pressed, as in SigneeForm
async function submit() {
  await finishTyping();
  emit("save", { ...form });
}

// Fill the form each time the dialog opens
watch(open, (isOpen) => {
  if (!isOpen) return;
  const s = props.signee;
  form.boat_number = s ? s.boat_number : props.nextNumber;
  form.captain_name = s?.captain_name ?? "";
  form.temp_captain_name =
    s && s.temp_captain_name !== "-" ? s.temp_captain_name : "";
  form.crew = [...(s?.crew ?? [])];
  form.locality = s && s.locality !== "-" ? s.locality : "";
});
</script>

<style scoped>
.signee-dialog__title {
  padding: 20px 24px 8px;
  font-family: var(--fs-display);
  font-weight: 700;
}
</style>
