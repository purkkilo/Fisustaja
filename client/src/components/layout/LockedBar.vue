<template>
  <!-- Under the competition's header on the pages that would change it:
       a finished competition is locked until it is opened again -->
  <div class="locked" role="status">
    <v-icon icon="mdi-lock-outline" />
    <div class="locked__text">
      <strong>{{ $t("lock.title") }}</strong>
      <span>{{ $t(mayOpen ? "lock.text" : "lock.ask-organizer") }}</span>
    </div>
    <v-btn
      v-if="mayOpen"
      variant="outlined"
      prepend-icon="mdi-lock-open-variant-outline"
      :loading="updating"
      @click="setFinished(false)"
      >{{ $t("lock.open") }}</v-btn
    >
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useMainStore } from "@/store";
import { useCompetitionPublishing } from "@/composables/useCompetitionPublishing";
import { isOrganizer } from "@/utils/roles";

const store = useMainStore();
const mayOpen = computed(() => isOrganizer(store.competition));

const { updating, setFinished } = useCompetitionPublishing();
</script>

<style scoped>
.locked {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 16px;
  padding: 14px 40px;
  background: rgb(var(--v-theme-results-soft));
}
.locked__text {
  display: flex;
  flex-direction: column;
  flex: 1 1 260px;
}
@media (max-width: 959px) {
  .locked {
    padding: 14px 16px;
  }
}
</style>
