<template>
  <!-- One public competition on the browse page: opens its results -->
  <BrowseCard
    :to="{ name: 'PublicResults', params: { id: competition._id } }"
    :name="competition.name"
    :meta="meta"
    :open="$t(openingText(competition))"
    :live="live"
  >
    <template #top>
      <StatusChip :status="status" />
      <span v-if="live" class="live">
        <span aria-hidden="true" class="live__dot"></span>
        {{ $t("public-page.live") }}
      </span>
    </template>
  </BrowseCard>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import BrowseCard from "./BrowseCard.vue";
import StatusChip from "@/components/StatusChip.vue";
import { competitionStatus } from "@/utils/competitionStatus";
import { openingText } from "@/utils/publicBrowse";

defineOptions({ name: "PublicCompetitionCard" });
const props = defineProps({
  competition: { type: Object, required: true },
  live: Boolean,
});
const { locale } = useI18n();

const status = computed(() => competitionStatus(props.competition));
const meta = computed(() => {
  const c = props.competition;
  const lang = locale.value === "fi" ? "fi-FI" : "en-GB";
  const date = new Date(c.start_date).toLocaleDateString(lang, {
    weekday: "short",
    day: "numeric",
    month: "numeric",
  });
  return [date, c.locality, c.cup_name].filter(Boolean).join(" · ");
});
</script>

<style scoped>
.live {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
  color: rgb(var(--v-theme-weighing));
}
.live__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
  animation: live-pulse 1.6s ease-in-out infinite;
}
@keyframes live-pulse {
  50% {
    opacity: 0.3;
  }
}
@media (prefers-reduced-motion: reduce) {
  .live__dot {
    animation: none;
  }
}
</style>
