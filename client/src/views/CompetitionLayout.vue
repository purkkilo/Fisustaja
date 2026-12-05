<template>
  <!-- /c/:id/...: loads the competition and its boats once, shows the
       competition header and the page (overview, signing, ...) under it -->
  <div>
    <CompetitionHeader v-if="competition" :competition="competition" />
    <div v-if="!competition" class="fs-page">
      <v-skeleton-loader
        v-if="loading || !error"
        type="heading, table"
        class="fs-panel"
      />
      <v-alert v-else type="error" variant="tonal">
        {{ $t(error) }}
        <template #append>
          <v-btn to="/dashboard" variant="text">{{ $t("shell.home") }}</v-btn>
        </template>
      </v-alert>
    </div>
    <router-view v-else :key="id" />
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useMainStore } from "@/store";
import CompetitionService from "@/services/CompetitionService";
import ResultService from "@/services/ResultService";
import CompetitionHeader from "@/components/layout/CompetitionHeader.vue";
import { rememberCompetition } from "@/utils/routes";

defineOptions({ name: "CompetitionLayout" });

const route = useRoute();
const store = useMainStore();

const id = computed(() => String(route.params.id));
const loadedId = ref(null);
const loading = ref(false);
const error = ref("");

// the pages work on the store's copy (store.competition, with .signees)
const competition = computed(() =>
  loadedId.value === id.value && store.competition?._id === id.value
    ? store.competition
    : null,
);

async function load(competitionId) {
  loading.value = true;
  error.value = "";
  try {
    const found = await CompetitionService.getById(competitionId);
    found.signees = await ResultService.list({ competition_id: found._id });
    if (competitionId !== id.value) return; // the address changed meanwhile
    store.refreshCompetition(found);
    rememberCompetition(found);
    loadedId.value = competitionId;
  } catch (err) {
    console.error(err.response?.data?.error || err.message);
    error.value =
      err.response?.status === 404 || err.response?.status === 400
        ? "competition-page.not-found"
        : "overview-page.load-failed";
  } finally {
    loading.value = false;
  }
}

watch(id, load, { immediate: true });
</script>
