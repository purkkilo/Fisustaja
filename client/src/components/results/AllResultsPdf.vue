<template>
  <!-- Everything as one PDF, and the settings of the page's PDFs -->
  <div class="all-pdf">
    <v-btn
      color="results"
      prepend-icon="mdi-file-pdf-box"
      :disabled="disabled"
      :loading="loading"
      :title="$t('results-page.pdf-all-help')"
      @click="emit('download')"
      >{{ $t("download-all-results") }}</v-btn
    >
    <PdfSettingsMenu
      v-model:landscape="landscape"
      v-model:ink-saver="inkSaver"
      :help="$t('results-page.pdf-settings-help')"
    />
  </div>
</template>

<script setup>
import PdfSettingsMenu from "@/components/PdfSettingsMenu.vue";

defineProps({ disabled: Boolean, loading: Boolean });
const emit = defineEmits(["download"]);
const landscape = defineModel("landscape", { type: Boolean, default: false });
const inkSaver = defineModel("inkSaver", { type: Boolean, default: false });
</script>

<style scoped>
.all-pdf {
  display: flex;
  align-items: center;
  gap: 4px;
}
</style>
