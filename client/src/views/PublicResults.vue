<template>
  <!-- /public-results and /public-results/<id>: results of public
       competitions. The id in the address is what organizers share. -->
  <div class="fs-page public">
    <router-link
      v-if="competitionId"
      :to="fromCup || allOfYear"
      class="public__back fs-tap"
    >
      <v-icon icon="mdi-arrow-left" size="18" />
      {{
        fromCup ? shown?.cup_name || $t("cup.normal") : $t("public-page.all")
      }}
    </router-link>
    <PageHead
      v-else
      class="public__browse-head"
      :title="$t('shell.public-comps')"
      :eyebrow="$t('shell.public')"
      tone="results"
    >
      <template #actions>
        <PublicSearch
          :items="searchItems"
          :label="$t('public-page.search')"
          :loading="loadingList"
          :empty-text="$t('dashboard.no-competition-match')"
          @open="open"
        />
      </template>
    </PageHead>

    <v-alert
      v-if="competitionId && notPublic"
      type="info"
      variant="tonal"
      icon="mdi-lock-outline"
    >
      {{ $t("public-page.not-found") }}
    </v-alert>

    <template v-else-if="competitionId">
      <PageHead
        v-if="shown || results?.loading !== false"
        :title="shown?.name"
        :subtitle="shown ? meta(shown) : ''"
        :loading="!shown"
        tone="results"
      >
        <template #actions>
          <template v-if="changing">
            <LiveStatus
              v-if="results?.updatedAt"
              :updated-at="results.updatedAt"
              :active="results.liveActive"
              class="public__live"
            />
            <SkeletonBar
              v-else-if="results?.loading !== false"
              width="172px"
              height="49px"
              radius="12px"
              class="public__live"
            />
          </template>
          <v-btn
            v-if="shown && store.canManage(shown)"
            color="results"
            variant="outlined"
            append-icon="mdi-arrow-right"
            :to="competitionPath(competitionId)"
            >{{ $t("public-page.manage") }}</v-btn
          >
          <ShareLinkButton
            v-if="shown"
            :to="{ name: 'PublicResults', params: { id: competitionId } }"
            :title="shown.name"
          />
          <SkeletonBar v-else width="110px" height="36px" />
        </template>
      </PageHead>
      <SourceLine v-if="shown && !phone" :item="shown" />
      <CompetitionResults
        ref="results"
        :competition-id="competitionId"
        public-only
        live
        @loaded="(c) => (loaded = c)"
        @missing="(id) => (missing = id)"
      />
      <!-- phones: the results first -->
      <SourceLine v-if="shown && phone" :item="shown" />
    </template>

    <!-- no competition chosen: what is on now, then all of a year -->
    <template v-else>
      <template v-if="loadingList && !competitions.length">
        <BrowseGroup
          v-for="(cards, i) in expectedCards"
          :key="i"
          loading
          aria-busy="true"
        >
          <SkeletonBar
            v-for="n in cards"
            :key="n"
            height="158px"
            radius="16px"
          />
        </BrowseGroup>
      </template>
      <v-alert v-if="listFailed" type="error" variant="tonal">{{
        $t("errors.load-failed")
      }}</v-alert>
      <template v-else>
        <BrowseGroup
          v-for="group in visibleGroups"
          :key="group.key"
          :title="$t(group.title)"
          :count="group.items.length"
        >
          <PublicCompetitionCard
            v-for="c in group.items"
            :key="c._id"
            :competition="c"
            :live="group.key === 'live'"
          />
        </BrowseGroup>
        <RacesTable
          :races="races"
          :loading="loadingList && !competitions.length"
          :no-data="$t('public-page.no-public')"
          count-key="public-races"
        >
          <template v-if="years.length" #actions>
            <v-select
              v-model="year"
              :items="years"
              :aria-label="$t('year')"
              prepend-inner-icon="mdi-calendar"
              density="compact"
              hide-details
              bg-color="surface"
              class="public__year"
            />
          </template>
        </RacesTable>
      </template>
    </template>
  </div>
</template>

<script setup>
import { computed, provide, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useDisplay } from "vuetify";
import CompetitionService from "../services/CompetitionService";
import CompetitionResults from "../components/results/CompetitionResults.vue";
import LiveStatus from "../components/results/LiveStatus.vue";
import PageHead from "@/components/ui/PageHead.vue";
import ShareLinkButton from "@/components/ui/ShareLinkButton.vue";
import { useMainStore } from "@/store";
import { usePageTitle } from "@/composables/usePageTitle";
import { formatDate } from "@/utils/format";
import { competitionPath } from "@/utils/routes";
import {
  browseGroups,
  competitionYears,
  listRefreshMs,
  racesOfYear,
} from "@/utils/publicBrowse";
import { useLivePolling } from "@/composables/useLivePolling";
import { useSkeletonCount } from "@/composables/useSkeletonCount";
import SkeletonBar from "@/components/skeleton/SkeletonBar.vue";
import BrowseGroup from "@/components/public/BrowseGroup.vue";
import PublicCompetitionCard from "@/components/public/PublicCompetitionCard.vue";
import PublicSearch from "@/components/public/PublicSearch.vue";
import RacesTable from "@/components/public/RacesTable.vue";
import SourceLine from "@/components/public/SourceLine.vue";
import { competitionStatus } from "@/utils/competitionStatus";

defineOptions({ name: "PublicResults" });
const route = useRoute();
const router = useRouter();
const store = useMainStore();

// NameLink: the winners' names open their other results
provide("linkNames", true);

const competitions = ref([]);
const loadingList = ref(true); // until the list has been opened
const listFailed = ref(false);
const results = ref(null); // CompetitionResults: when it was updated
const loaded = ref(null); // the competition as CompetitionResults loaded it

const competitionId = computed(() => route.params.id || null);
const listed = computed(() =>
  competitions.value.find((c) => c._id === competitionId.value),
);
const missing = ref(null); // the id of one that isn't public
const notPublic = computed(
  () => !!missing.value && missing.value === competitionId.value,
);
const shown = computed(() =>
  loaded.value?._id === competitionId.value ? loaded.value : listed.value,
);
usePageTitle(() => shown.value?.name);
const { smAndDown: phone } = useDisplay();

// do the results still change by themselves? Before the race there are none
const changesNow = (c, now) =>
  !["finished", "upcoming"].includes(competitionStatus(c, now).key);
const expectedChanging = useSkeletonCount(
  "public-changing",
  () => (loaded.value ? Number(changesNow(loaded.value)) : null),
  { fallback: 0, min: 0 },
);
const changing = computed(() =>
  shown.value
    ? changesNow(shown.value, results.value?.lastUpdated ?? undefined)
    : !!expectedChanging,
);

// opened from a cup's list of competitions: the way back is to the list
const fromCup = computed(
  () =>
    route.query.cup && {
      name: "PublicCups",
      params: { id: route.query.cup },
      query: { tab: "competitions" },
    },
);

const meta = (c) =>
  [c.locality, formatDate(c.start_date), c.cup_name]
    .filter(Boolean)
    .join(" · ");

// choosing from the list changes the address, so it can be shared as is
function open(id) {
  router.replace({ name: "PublicResults", params: { id: id || undefined } });
}

const searchItems = computed(() =>
  competitions.value.map((c) => {
    const lines = [formatDate(c.start_date), c.locality, c.cup_name];
    const final = c.status === "final";
    return {
      id: c._id,
      title: c.name,
      meta: lines.filter(Boolean).join(" · "),
      text: [c.name, ...lines].join(" "),
      icon: final ? "mdi-trophy" : "mdi-timer-sand",
      status: final ? null : competitionStatus(c),
    };
  }),
);

watch(competitionId, () => {
  loaded.value = null;
  missing.value = null;
});

const groups = computed(() => browseGroups(competitions.value));
const visibleGroups = computed(() =>
  [
    { key: "live", title: "public-page.live-now", items: groups.value.live },
    {
      key: "upcoming",
      title: "public-page.upcoming",
      items: groups.value.upcoming,
    },
  ].filter((g) => g.items.length),
);

// the year in the address (?year=2019) can be linked to
const listedYears = computed(() => competitionYears(competitions.value));
const years = computed(() => listedYears.value.years);
const latestYear = computed(() => listedYears.value.latest);
const year = computed({
  get: () => {
    const wanted = Number(route.query.year);
    return years.value.includes(wanted) ? wanted : latestYear.value;
  },
  set: (value) =>
    router.replace({
      query: value === latestYear.value ? {} : { year: value },
    }),
});
const races = computed(() => racesOfYear(competitions.value, year.value));
// back to the list with the competition in it
const allOfYear = computed(() => {
  const from = shown.value && new Date(shown.value.start_date).getFullYear();
  return {
    name: "PublicResults",
    query: from && from !== latestYear.value ? { year: from } : {},
  };
});

// placeholders: as many cards per group as last time
const expectedCards = [
  ["live", 0],
  ["upcoming", 0],
]
  .map(([key, fallback]) =>
    useSkeletonCount(
      `public-${key}`,
      () =>
        loadingList.value || listFailed.value ? null : groups.value[key].length,
      { fallback, min: 0, max: 12 },
    ),
  )
  .filter(Boolean);

let listedAt = 0;
async function loadList({ quiet = false } = {}) {
  if (!quiet) loadingList.value = true;
  try {
    const list = await CompetitionService.list({
      isPublic: true,
      winners: true,
      brief: true,
    });
    listedAt = Date.now();
    for (const c of list) {
      c.start_date = new Date(c.start_date);
      c.end_date = new Date(c.end_date);
    }
    competitions.value = list.sort((a, b) => b.start_date - a.start_date);
    listFailed.value = false;
  } catch (error) {
    if (!quiet) listFailed.value = true;
    console.error(error.message);
  } finally {
    loadingList.value = false;
  }
}

// a shared link opens one competition, without the list of them all
const refreshMs = computed(() => listRefreshMs(groups.value));
watch(
  competitionId,
  (id) => {
    if (id || Date.now() - listedAt < refreshMs.value) return;
    loadList({ quiet: !!competitions.value.length });
  },
  { immediate: true },
);
// the browse page keeps "live now" fresh
useLivePolling(() => loadList({ quiet: true }), {
  active: () => !competitionId.value,
  intervalMs: refreshMs,
});
</script>

<style scoped>
.public {
  max-width: 1320px;
  margin: 0 auto;
}
/* the search takes the whole row on phones */
.public__browse-head :deep(.page-head__actions) {
  flex: 1 1 280px;
  justify-content: flex-end;
}
.public__year {
  flex: 0 0 130px;
}
/* phones: the card on a row of its own, the buttons under it */
@media (max-width: 599px) {
  .public__live {
    flex: 1 0 100%;
  }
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
