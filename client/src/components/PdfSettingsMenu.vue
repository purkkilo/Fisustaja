<template>
  <!-- Cog next to a PDF button: orientation and ink mode -->
  <v-menu :close-on-content-click="false" location="bottom end">
    <template #activator="{ props: menu }">
      <v-btn
        v-bind="menu"
        icon="mdi-cog-outline"
        variant="text"
        density="comfortable"
        :aria-label="$t('pdf-settings')"
        :title="$t('pdf-settings')"
      />
    </template>
    <v-card max-width="380" :title="$t('pdf-settings')">
      <v-card-text class="pt-0">
        <v-switch
          v-model="landscape"
          :label="$t('pdf-landscape')"
          color="results"
          hide-details
        />
        <v-switch
          v-model="inkSaver"
          :label="$t('pdf-ink-saver')"
          color="results"
          hide-details
        />
        <slot />
        <p v-if="help" class="fs-muted text-body-small mt-2">{{ help }}</p>
      </v-card-text>
    </v-card>
  </v-menu>
</template>

<script setup>
defineOptions({ name: "PdfSettingsMenu" });
defineProps({ help: { type: String, default: "" } });
const landscape = defineModel("landscape", { type: Boolean, default: false });
const inkSaver = defineModel("inkSaver", { type: Boolean, default: false });
</script>
