<template>
  <!-- One public cup on the browse page: opens its standings -->
  <BrowseCard
    :to="{ name: 'PublicCups', params: { id: cup._id } }"
    :name="cup.name"
    :meta="meta"
    :open="$t('public-page.open-standings')"
  >
    <span v-if="progress" aria-hidden="true" class="cup-bar"
      ><span
        :style="{ width: `${(progress.done / progress.total) * 100}%` }"
      ></span
    ></span>
  </BrowseCard>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import BrowseCard from "./BrowseCard.vue";

defineOptions({ name: "PublicCupCard" });
const props = defineProps({
  cup: { type: Object, required: true },
  // finished and all public competitions: { done, total }
  progress: { type: Object, default: null },
});
const { t } = useI18n();
const meta = computed(() =>
  props.progress
    ? t("dashboard.cup-progress", props.progress)
    : t("public-page.no-competitions"),
);
</script>

<style scoped>
.cup-bar {
  display: block;
  height: 6px;
  margin: 4px 0;
  border-radius: 999px;
  background: rgba(var(--v-border-color), 0.12);
  overflow: hidden;
}
.cup-bar > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: rgb(var(--v-theme-results));
}
</style>
