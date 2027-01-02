<template>
  <!-- Big screen: which views are shown, and for how long -->
  <v-menu
    v-model="open"
    :close-on-content-click="false"
    location="top end"
    :attach="attach"
  >
    <template #activator="{ props: activator }">
      <button
        v-bind="activator"
        type="button"
        class="screen__btn"
        :title="$t('screen.settings')"
        :aria-label="$t('screen.settings')"
      >
        <v-icon icon="mdi-cog-outline" size="1em" />
      </button>
    </template>
    <v-card class="screen__settings" :title="$t('screen.settings')">
      <v-card-text class="d-flex flex-column ga-2">
        <span class="font-weight-bold">{{ $t("screen.views") }}</span>
        <v-checkbox
          v-for="v in available"
          :key="v"
          :model-value="settings.views.includes(v)"
          :label="$t(`screen.view-${v}`)"
          :disabled="settings.views.length === 1 && settings.views.includes(v)"
          density="compact"
          hide-details
          @update:model-value="(on) => toggle(v, on)"
        />
        <v-switch
          :model-value="settings.cycle"
          :label="$t('screen.cycle')"
          :disabled="settings.views.length < 2"
          color="results"
          inset
          hide-details
          @update:model-value="(on) => emit('update', { cycle: on })"
        />
        <v-select
          :model-value="settings.seconds"
          :items="intervals"
          :label="$t('screen.every')"
          :disabled="!settings.cycle || settings.views.length < 2"
          density="comfortable"
          hide-details
          @update:model-value="(s) => emit('update', { seconds: s })"
        />
        <span class="fs-muted text-body-small">{{
          $t("screen.keys-help")
        }}</span>
      </v-card-text>
    </v-card>
  </v-menu>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { SCREEN_INTERVALS } from "@/utils/bigScreen";

defineOptions({ name: "ScreenSettings" });
const open = defineModel("open", { type: Boolean, default: false });
const props = defineProps({
  // from screenSettings(): { views, seconds, cycle }
  settings: { type: Object, required: true },
  // the views this competition has
  available: { type: Array, required: true },
  // in fullscreen only what is inside the screen shows
  attach: { type: Object, default: null },
});
const emit = defineEmits(["update"]); // the changed settings
const { t } = useI18n();

const intervals = computed(() =>
  SCREEN_INTERVALS.map((s) => ({
    value: s,
    title: t("screen.seconds", { n: s }),
  })),
);

function toggle(view, on) {
  const { views } = props.settings;
  emit("update", {
    views: on ? [...views, view] : views.filter((v) => v !== view),
  });
}
</script>
