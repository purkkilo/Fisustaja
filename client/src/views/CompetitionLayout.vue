<template>
  <!-- /c/:id/...: loads the competition and its boats once, shows the
       competition header and the page (overview, signing, ...) under it -->
  <div>
    <CompetitionHeader
      v-if="competition || !error"
      :id="id"
      :competition="competition"
    />
    <CompetitionPageSkeleton
      v-if="!competition && !error"
      :page="String(route.name)"
    />
    <div v-else-if="!competition" class="fs-page">
      <v-alert type="error" variant="tonal">
        {{ $t(error) }}
        <template #append>
          <v-btn to="/dashboard" variant="text">{{ $t("shell.home") }}</v-btn>
        </template>
      </v-alert>
    </div>
    <template v-else>
      <LockedBar v-if="isFinal(competition) && route.meta.changes" />
      <UnsentSaves :competition="competition" />
      <router-view :key="id" />
    </template>
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useMainStore } from "@/store";
import CompetitionService from "@/services/CompetitionService";
import ResultService from "@/services/ResultService";
import CompetitionHeader from "@/components/layout/CompetitionHeader.vue";
import UnsentSaves from "@/components/layout/UnsentSaves.vue";
import CompetitionPageSkeleton from "@/components/skeleton/CompetitionPageSkeleton.vue";
import { usePageTitle } from "@/composables/usePageTitle";
import LockedBar from "@/components/layout/LockedBar.vue";
import { isFinal } from "@/utils/competitionStatus";
import { rememberCompetition } from "@/utils/routes";

defineOptions({ name: "CompetitionLayout" });

const route = useRoute();
const store = useMainStore();

const id = computed(() => String(route.params.id));
const loadedId = ref(null);
const error = ref("");

// the pages work on the store's copy (store.competition, with .signees)
const competition = computed(() =>
  loadedId.value === id.value && store.competition?._id === id.value
    ? store.competition
    : null,
);

usePageTitle(() => competition.value?.name);

async function load(competitionId) {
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
  }
}

/**
 * The race day's pages are fetched beforehand: they open also when the
 * connection has been lost meanwhile.
 */
function fetchPages() {
  for (const page of [import("./Signing.vue"), import("./Weighting.vue")]) {
    page.catch((err) => console.error(err)); // tried again when it is opened
  }
}

watch(id, load, { immediate: true });
watch(competition, fetchPages, { once: true });
</script>
