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
      <KeptCopyBar v-if="competition.kept_at" :at="competition.kept_at" />
      <LockedBar v-if="isFinal(competition) && route.meta.changes" />
      <UnsentSaves :competition="competition" />
      <!-- old settings could replace newer ones -->
      <div v-if="competition.kept_at && onSettings" class="fs-page">
        <v-alert type="info" variant="tonal">{{
          $t("offline.settings")
        }}</v-alert>
      </div>
      <router-view v-else :key="id" />
    </template>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, toRaw, watch } from "vue";
import { useRoute } from "vue-router";
import { useMainStore } from "@/store";
import { noAnswer } from "@/services/http";
import CompetitionService from "@/services/CompetitionService";
import ResultService from "@/services/ResultService";
import CompetitionHeader from "@/components/layout/CompetitionHeader.vue";
import UnsentSaves from "@/components/layout/UnsentSaves.vue";
import CompetitionPageSkeleton from "@/components/skeleton/CompetitionPageSkeleton.vue";
import { useReconnect } from "@/composables/useReconnect";
import { usePageTitle } from "@/composables/usePageTitle";
import KeptCopyBar from "@/components/layout/KeptCopyBar.vue";
import LockedBar from "@/components/layout/LockedBar.vue";
import { isFinal } from "@/utils/competitionStatus";
import { rememberCompetition } from "@/utils/routes";
import { rememberLoaded } from "@/utils/loadedCompetition";
import { freshOrKept, keepCompetition, readCompetition } from "@/utils/copies";

defineOptions({ name: "CompetitionLayout" });

// several changes at once are kept together
const KEEP_AFTER_MS = 300;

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

async function fetchCompetition(competitionId) {
  const found = await CompetitionService.getById(competitionId);
  found.signees = await ResultService.list({ competition_id: found._id });
  return found;
}

async function load(competitionId) {
  error.value = "";
  try {
    const found = await freshOrKept(
      () => fetchCompetition(competitionId),
      () => readCompetition(competitionId),
    );
    if (competitionId !== id.value) return; // the address changed meanwhile
    // a copy kept on this device isn't what the server has now
    rememberLoaded(found.kept_at ? null : found);
    store.refreshCompetition(found);
    rememberCompetition(found);
    loadedId.value = competitionId;
  } catch (err) {
    console.error(err.response?.data?.error || err.message);
    if (competitionId !== id.value) return;
    error.value =
      err.response?.status === 404 || err.response?.status === 400
        ? "competition-page.not-found"
        : noAnswer(err)
          ? "offline.not-kept"
          : "overview-page.load-failed";
  }
}

// for the page that opens now, not for the ones after it
watch(
  () => route.name,
  () => rememberLoaded(null),
  { flush: "sync" },
);

// ---- without a connection ----
// Everything on the page is kept on this device as it changes: the boats
// signed in and weighed here too, and what the other laptops have done.
let keeping = null;
function keep() {
  clearTimeout(keeping);
  keeping = null;
  if (competition.value) keepCompetition(toRaw(competition.value));
}
watch(
  competition,
  (now, before) => {
    if (now !== before)
      keep(); // just loaded
    else keeping ??= setTimeout(keep, KEEP_AFTER_MS);
  },
  { deep: true },
);
onBeforeUnmount(() => keeping && keep());

// Signing, weighing and results ask for the newest themselves
const onSettings = computed(() => route.name === "CompSettings");
const waiting = computed(
  () =>
    !!competition.value?.kept_at &&
    (onSettings.value || route.name === "Overview"),
);
useReconnect(async () => {
  const competitionId = id.value;
  try {
    const found = await fetchCompetition(competitionId);
    if (competitionId === id.value && waiting.value) {
      store.refreshCompetition(found);
    }
  } catch (err) {
    console.error(err.response?.data?.error || err.message);
  }
}, waiting);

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
