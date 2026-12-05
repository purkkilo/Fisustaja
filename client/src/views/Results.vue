<template>
  <!-- /c/:id/results: results of the competition being run. Publishing is
       in the header's publish menu. -->
  <div class="fs-page">
    <Teleport defer :to="HEADER_ACTIONS">
      <v-switch
        v-model="autoRefresh"
        :label="$t('results-page.auto-refresh')"
        color="results"
        density="compact"
        hide-details
        inset
        class="results__auto"
      />
      <v-btn
        variant="text"
        icon="mdi-refresh"
        :loading="resultsView?.loading"
        :aria-label="$t('button.update')"
        @click="resultsView.refresh()"
      />
    </Teleport>

    <CompetitionResults
      ref="resultsView"
      :competition-id="competitionId"
      :live="autoRefresh"
      :live-interval-ms="AUTO_REFRESH_MS"
    />
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import CompetitionResults from "../components/results/CompetitionResults.vue";
import { HEADER_ACTIONS } from "@/components/layout/headerActions";
import { showToast as notify } from "@/composables/useToast";

defineOptions({ name: "Results" });

const AUTO_REFRESH_MS = 30000;

const route = useRoute();
const resultsView = ref(null);
const autoRefresh = ref(false);
const competitionId = computed(() => String(route.params.id));

// CompetitionResults does the refreshing (quietly, paused in hidden tabs)
watch(autoRefresh, (enabled) =>
  notify(
    enabled
      ? "notification.auto-update-enabled"
      : "notification.auto-update-disabled",
  ),
);
</script>

<style scoped>
.results__auto {
  flex: 0 0 auto;
  color: #ffffff;
}
</style>
