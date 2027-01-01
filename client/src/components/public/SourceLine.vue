<template>
  <!-- Where the results are from, and what the source lacks -->
  <div v-if="link || note" class="source">
    <v-icon icon="mdi-file-document-outline" size="20" />
    <div class="source__text">
      <span v-if="link">
        {{ $t("source.title") }}:
        <a :href="link.href" target="_blank" rel="noopener noreferrer"
          >{{ link.site }}{{ kind
          }}<v-icon
            icon="mdi-open-in-new"
            size="16"
            class="ml-1"
            :aria-label="$t('source.new-tab')"
            role="img"
        /></a>
      </span>
      <span v-if="note" class="source__note">{{ note }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { sourceLink } from "@/utils/source";

const props = defineProps({
  // the competition or cup
  item: { type: Object, required: true },
});
const { t } = useI18n();

const link = computed(() => sourceLink(props.item.source_url));
const note = computed(() => props.item.source_note);
const kind = computed(() => {
  const { kind } = link.value;
  if (!kind) return "";
  return ` (${kind === "PDF" ? kind : t(`source.${kind}`)})`;
});
</script>

<style scoped>
.source {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  color: rgba(var(--v-theme-on-surface), 0.75);
}
.source__text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  max-width: 80ch;
  overflow-wrap: anywhere;
}
.source a {
  font-weight: 700;
  color: rgb(var(--v-theme-results));
}
</style>
