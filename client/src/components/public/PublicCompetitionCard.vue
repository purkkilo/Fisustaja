<template>
  <!-- One public competition on the browse page: opens its results -->
  <router-link
    :to="{ name: 'PublicResults', params: { id: competition._id } }"
    class="pcard"
    :class="{ 'pcard--live': live }"
  >
    <span class="pcard__top">
      <StatusChip :status="status" />
      <span v-if="live" class="pcard__live">
        <span aria-hidden="true" class="pcard__dot"></span>
        {{ $t("public-page.live") }}
      </span>
    </span>
    <span class="pcard__name">{{ competition.name }}</span>
    <span class="fs-muted pcard__meta">{{ meta }}</span>
    <span class="pcard__open">
      {{ $t("public-page.open-results") }}
      <v-icon icon="mdi-arrow-right" size="18" />
    </span>
  </router-link>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import StatusChip from "@/components/StatusChip.vue";
import { competitionStatus } from "@/utils/competitionStatus";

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
.pcard {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 18px;
  border-radius: 16px;
  background: rgb(var(--v-theme-surface));
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  color: inherit;
  text-decoration: none;
  min-height: 150px;
}
.pcard:hover,
.pcard:focus-visible {
  border-color: rgb(var(--v-theme-results));
}
.pcard--live {
  border: 2px solid rgb(var(--v-theme-weighing));
}
.pcard__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.pcard__live {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
  color: rgb(var(--v-theme-weighing));
}
.pcard__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
  animation: pcard-pulse 1.6s ease-in-out infinite;
}
@keyframes pcard-pulse {
  50% {
    opacity: 0.3;
  }
}
@media (prefers-reduced-motion: reduce) {
  .pcard__dot {
    animation: none;
  }
}
.pcard__name {
  font-size: 20px;
  font-weight: 700;
  line-height: 1.2;
}
.pcard__meta {
  font-size: 14px;
}
.pcard__open {
  margin-top: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-weight: 700;
  color: rgb(var(--v-theme-results));
}
</style>
