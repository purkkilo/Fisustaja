<template>
  <!-- /public-cups: standings and statistics of public cups -->
  <div class="fs-page public">
    <router-link
      v-if="cupId"
      :to="{ name: 'PublicCups' }"
      class="public__back fs-tap"
    >
      <v-icon icon="mdi-arrow-left" size="18" />
      {{ $t("public-page.all-cups") }}
    </router-link>
    <PageHead
      v-else
      class="public__browse-head"
      :title="$t('shell.public-cups')"
      :eyebrow="$t('shell.public')"
      tone="results"
    >
      <template #actions>
        <PublicSearch
          :items="searchItems"
          :label="$t('dashboard.search-cups')"
          :loading="loadingList"
          :empty-text="$t('dashboard.no-cup-match')"
          @open="open"
        />
      </template>
    </PageHead>

    <v-alert
      v-if="cupId && notPublic"
      type="info"
      variant="tonal"
      icon="mdi-lock-outline"
    >
      {{ $t("public-page.cup-not-found") }}
    </v-alert>
    <template v-else-if="cupId && (cup || loading)">
      <PageHead
        :loading="waiting"
        :title="cup ? `${cup.name} ${cup.year}` : ''"
        :subtitle="
          $t('dashboard.cup-progress', {
            done: allCompetitions.filter((c) => c.status === 'final').length,
            total: allCompetitions.length,
          })
        "
        tone="results"
      >
        <template #actions>
          <ShareLinkButton
            v-if="cup"
            :to="{ name: 'PublicCups', params: { id: cupId } }"
            :title="`${cup.name} ${cup.year}`"
          />
          <SkeletonBar v-else width="110px" height="36px" />
        </template>
      </PageHead>
      <SourceLine v-if="cup" :item="cup" />
      <PillTabs v-model="tab" :items="tabs" :label="$t('cup-page.views')" />
      <CupPoints
        v-if="tab === 'points'"
        :key="cupId"
        :competitions="competitions"
        :all-competitions="allCompetitions"
        :headers="headers"
        :cup="cup"
        :is-results="isResults"
        :loading="loading"
        :results="standings"
        :select-numbers="selectNumbers"
        :counted="selectedCompetitions"
        @change="setHeaderLabel"
        @refresh="() => load(cupId)"
        @calculate="recalculate"
        @save="(options) => savePdf('Tulokset', options)"
        @sort="setShowUnfinished"
      />
      <RacesTable
        v-else-if="tab === 'competitions'"
        :races="races"
        :loading="loading"
        :no-data="$t('cup-page.no-public')"
        count-key="public-cup-races"
        in-cup
      />
      <CupStats
        v-else-if="tab === 'stats'"
        :competitions="competitions"
        :cup="cup"
        :counted="selectedCompetitions"
        :all_signees="allResults"
        :biggest_fishes="biggestFishes"
        :biggest_amounts="biggestAmounts"
        :loading="loading"
      />
    </template>

    <!-- no cup chosen: all of them, newest year first -->
    <BrowseGroup v-else-if="loadingList && !cupId" loading aria-busy="true">
      <SkeletonBar
        v-for="n in expectedCups"
        :key="n"
        height="150px"
        radius="16px"
      />
    </BrowseGroup>
    <v-alert v-else-if="listFailed && !cupId" type="error" variant="tonal">{{
      $t("errors.load-failed")
    }}</v-alert>
    <template v-else-if="!cupId">
      <BrowseGroup
        v-for="group in years"
        :key="group.year"
        :title="group.year"
        :count="group.cups.length"
      >
        <PublicCupCard
          v-for="c in group.cups"
          :key="c._id"
          :cup="c"
          :progress="progress?.[c._id]"
        />
      </BrowseGroup>
      <p v-if="!years.length" class="fs-panel pa-8 fs-muted">
        {{ $t("public-page.no-cups") }}
      </p>
    </template>
  </div>
</template>

<script setup>
import {
  computed,
  defineAsyncComponent,
  onMounted,
  provide,
  ref,
  watch,
} from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import CompetitionService from "../services/CompetitionService";
import CupService from "../services/CupService";
import { cupRaces } from "@/utils/cupResults";
import { cupProgress, cupsByYear } from "@/utils/publicBrowse";
import { useQueryTab } from "@/composables/useQueryTab";
import { useSkeletonCount } from "@/composables/useSkeletonCount";
import BrowseGroup from "../components/public/BrowseGroup.vue";
import PublicCupCard from "../components/public/PublicCupCard.vue";
import PublicSearch from "../components/public/PublicSearch.vue";
import RacesTable from "../components/public/RacesTable.vue";
import SourceLine from "../components/public/SourceLine.vue";
import { useCupStandings } from "@/composables/useCupStandings";
import CupPoints from "../components/CupPoints.vue";
import PillTabs from "../components/ui/PillTabs.vue";
import PageHead from "../components/ui/PageHead.vue";
import SkeletonBar from "../components/skeleton/SkeletonBar.vue";
import StatsSkeleton from "../components/skeleton/StatsSkeleton.vue";
import ShareLinkButton from "../components/ui/ShareLinkButton.vue";
import { usePageTitle } from "@/composables/usePageTitle";

defineOptions({ name: "PublicCups" });

// Statistics bring chart.js with them: load them when the tab is opened
const CupStats = defineAsyncComponent({
  loader: () => import("../components/CupStats.vue"),
  loadingComponent: StatsSkeleton,
  delay: 0,
});
const { t } = useI18n();
const route = useRoute();
const router = useRouter();

const {
  loading,
  cup,
  allCompetitions,
  competitions,
  allResults,
  biggestFishes,
  biggestAmounts,
  standings,
  headers,
  isResults,
  selectNumbers,
  selectedCompetitions,
  load,
  recalculate,
  setHeaderLabel,
  setShowUnfinished,
  savePdf,
  clear,
} = useCupStandings({ publicOnly: true });

// in race order
const races = computed(() => cupRaces(allCompetitions.value, allResults.value));
const cups = ref([]);
const loadingList = ref(true); // the first load starts on mount
const listFailed = ref(false);
const progress = ref(null); // competitions of each cup
const tab = ref("points");
// NameLink: the names open their other results
provide("linkNames", true);

// /public-cups/<id>: the id in the address is the shareable link
const cupId = computed(() => route.params.id || null);
const listed = computed(() => cups.value.find((c) => c._id === cupId.value));
// the list holds every public cup: an id missing from it is not public
const notPublic = computed(
  () =>
    !loadingList.value && !listFailed.value && !!cupId.value && !listed.value,
);
usePageTitle(() => (cupId.value && cup.value ? cup.value.name : ""));

const years = computed(() => cupsByYear(cups.value));
const searchItems = computed(() =>
  cups.value.map((c) => ({
    id: c._id,
    title: c.name,
    meta: String(c.year),
    text: `${c.name} ${c.year}`,
    icon: "mdi-trophy",
  })),
);
const expectedCups = useSkeletonCount(
  "public-cups",
  () => (loadingList.value || listFailed.value ? null : cups.value.length),
  { fallback: 3, max: 12 },
);

function open(id) {
  router.push({ name: "PublicCups", params: { id: id || undefined } });
}

// the cup arrives before its competitions and results
const waiting = computed(() => loading.value && !allCompetitions.value.length);

const tabs = computed(() => [
  { value: "points", label: t("point-status"), icon: "mdi-podium" },
  {
    value: "competitions",
    label: t("comp.plural"),
    icon: "mdi-calendar-multiple",
  },
  {
    value: "stats",
    label: t("general-statistics"),
    icon: "mdi-chart-bar",
    disabled: !competitions.value.length,
  },
]);

// the open view is in the address: ?tab=stats
useQueryTab(tab, {
  allowed: () => tabs.value.filter((t) => !t.disabled).map((t) => t.value),
  fallback: "points",
});

watch(cupId, (id) => (id ? load(id) : clear()), { immediate: true });

/** For the list's cards; one cup's page does without it. */
async function loadProgress() {
  if (cupId.value || progress.value) return;
  try {
    progress.value = cupProgress(
      await CompetitionService.list({ isPublic: true, brief: true }),
    );
  } catch (err) {
    console.error(err.message); // the cards do without the counts
  }
}
watch(cupId, loadProgress);

onMounted(async () => {
  loadingList.value = true;
  try {
    const [list] = await Promise.all([
      CupService.list({ isPublic: true }),
      loadProgress(),
    ]);
    // newest first
    cups.value = list.sort((a, b) => Number(b.year) - Number(a.year));
  } catch (err) {
    listFailed.value = true;
    console.error(err.message);
  } finally {
    loadingList.value = false;
  }
});
</script>

<style scoped>
.public {
  max-width: 1400px;
  margin: 0 auto;
}
/* the search takes the whole row on phones */
.public__browse-head :deep(.page-head__actions) {
  flex: 1 1 280px;
  justify-content: flex-end;
}
.public__back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 700;
  color: rgb(var(--v-theme-results));
  text-decoration: none;
}
</style>
