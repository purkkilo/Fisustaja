<template>
  <!-- The app's one toast; shown with toast.success/error from useToast. On
       phones it is at the top: the save buttons are at the bottom. -->
  <v-snackbar
    v-model="state.open"
    class="fs-toast"
    :class="[
      isError ? 'fs-toast--error' : 'fs-toast--ok',
      { 'fs-toast--dark': isDark },
    ]"
    :location="xs ? 'top' : 'bottom'"
    :timeout="state.timeout"
    rounded="lg"
    min-height="68"
    :role="isError ? 'alert' : 'status'"
  >
    <div class="fs-toast__body">
      <v-icon :icon="icon" size="20" />
      <span>{{ message }}</span>
    </div>
    <template #actions>
      <v-btn
        v-if="state.action"
        variant="text"
        class="fs-toast__action"
        @click="runAction"
        >{{ $t(state.action.text) }}</v-btn
      >
      <v-btn
        variant="text"
        icon="mdi-close"
        size="small"
        :aria-label="$t('close')"
        @click="hideToast"
      />
    </template>
  </v-snackbar>
</template>

<script setup>
import { computed } from "vue";
import { useDisplay, useTheme } from "vuetify";
import { useI18n } from "vue-i18n";
import { useToast } from "@/composables/useToast";

defineOptions({ name: "AppToast" });
const { state, hideToast } = useToast();
const theme = useTheme();
const { xs } = useDisplay();
const { t } = useI18n();

const isDark = computed(() => theme.global.current.value.dark);
const isError = computed(() => state.type === "error");
const message = computed(() =>
  state.text ? t(state.text, state.params ?? {}) : "",
);
const icon = computed(() =>
  isError.value ? "mdi-alert-circle-outline" : "mdi-check-circle-outline",
);

function runAction() {
  const action = state.action;
  hideToast();
  action?.onClick?.();
}
</script>

<style scoped>
.fs-toast :deep(.v-snackbar__wrapper) {
  min-width: 0;
  max-width: min(460px, calc(100vw - 32px));
  padding: 4px 4px 4px 8px;
  border: 1px solid transparent;
  box-shadow: 0 12px 32px rgba(19, 52, 74, 0.22);
}
.fs-toast--ok :deep(.v-snackbar__wrapper) {
  background: #13344a;
  color: #fff;
}
.fs-toast--error :deep(.v-snackbar__wrapper) {
  background: #b3261e;
  color: #fff;
}
.fs-toast--dark.fs-toast--ok :deep(.v-snackbar__wrapper) {
  background: #d7e6ef;
  color: #13344a;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
}
.fs-toast--dark.fs-toast--error :deep(.v-snackbar__wrapper) {
  background: #f2b8b5;
  color: #4a1410;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
}
.fs-toast__body {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  font-weight: 600;
  line-height: 1.35;
  padding: 6px 0;
}
.fs-toast__action {
  font-weight: 700;
  text-transform: uppercase;
}
.fs-toast :deep(.v-btn) {
  color: inherit;
}
</style>
