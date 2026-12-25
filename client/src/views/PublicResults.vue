<template>
  <!-- /public-results and /public-results/<id>: results of public
       competitions. The id in the address is what organizers share. -->
  <div class="fs-page public">
    <router-link
      v-if="competitionId"
      :to="{ name: 'PublicResults' }"
      class="public__back"
    >
      <v-icon icon="mdi-arrow-left" size="18" />
      {{ $t("public-page.all") }}
    </router-link>
    <PageHead
      v-else
      class="public__browse-head"
      :title="$t('shell.public-comps')"
      :eyebrow="$t('shell.public')"
      tone="results"
    >
      <template #actions>
        <v-autocomplete
          :model-value="listed ? competitionId : null"
          :items="competitions"
          item-title="select"
          item-value="_id"
          :label="$t('choose-comp')"
          :loading="loadingList"
          :no-data-text="$t('no') + ' ' + $t('comp.plural')"
          hide-details
          clearable
          prepend-inner-icon="mdi-magnify"
          class="public__select"
          @update:model-value="open"
        >
          <template #item="{ item, props }">
            <v-list-item v-bind="props">
              <template #prepend>
                <v-icon
                  :color="item.status === 'final' ? 'results' : 'weighing'"
                  :icon="
                    item.status === 'final' ? 'mdi-trophy' : 'mdi-timer-sand'
                  "
                />
              </template>
            </v-list-item>
          </template>
        </v-autocomplete>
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
        v-if="shown || loadingList"
        :title="shown?.name"
        :subtitle="shown ? meta(shown) : ''"
        :loading="!shown"
        tone="results"
      >
        <template #actions>
          <LiveStatus
            v-if="results?.updatedAt"
            :updated-at="results.updatedAt"
            :active="results.liveActive"
            class="public__live"
          />
          <SkeletonBar
            v-else-if="results?.loading"
            width="172px"
            height="49px"
            radius="12px"
            class="public__live"
          />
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
      <CompetitionResults
        ref="results"
        :competition-id="competitionId"
        public-only
        live
        @loaded="(c) => (loaded = c)"
      />
    </template>

    <!-- no competition chosen: what is on now and what just ended -->
    <template v-else>
      <template v-if="loadingList && !competitions.length">
        <div
          v-for="(cards, i) in expectedCards"
          :key="i"
          class="browse"
          aria-busy="true"
        >
          <h2 class="browse__title"><SkeletonBar width="180px" /></h2>
          <div class="browse__grid">
            <SkeletonBar
              v-for="n in cards"
              :key="n"
              height="158px"
              radius="16px"
            />
          </div>
        </div>
      </template>
      <v-alert v-else-if="listFailed" type="error" variant="tonal">{{
        $t("errors.load-failed")
      }}</v-alert>
      <template v-else>
        <section
          v-for="group in visibleGroups"
          :key="group.key"
          :aria-labelledby="`browse-${group.key}`"
          class="browse"
        >
          <h2 :id="`browse-${group.key}`" class="browse__title">
            {{ $t(group.title) }}
            <span class="fs-num browse__count">{{ group.items.length }}</span>
          </h2>
          <div class="browse__grid">
            <PublicCompetitionCard
              v-for="c in group.items"
              :key="c._id"
              :competition="c"
              :live="group.key === 'live'"
            />
          </div>
        </section>
        <p v-if="!visibleGroups.length" class="fs-panel pa-8 fs-muted">
          {{ $t("public-page.nothing-now") }}
        </p>
        <p class="fs-muted text-body-medium">
          {{ $t("public-page.search-older") }}
        </p>
      </template>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import CompetitionService from "../services/CompetitionService";
import CompetitionResults from "../components/results/CompetitionResults.vue";
import LiveStatus from "../components/results/LiveStatus.vue";
import PageHead from "@/components/ui/PageHead.vue";
import ShareLinkButton from "@/components/ui/ShareLinkButton.vue";
import { useMainStore } from "@/store";
import { usePageTitle } from "@/composables/usePageTitle";
import { formatDateToLocaleDateString } from "@/utils/format";
import { competitionPath } from "@/utils/routes";
import { browseGroups } from "@/utils/publicBrowse";
import { useLivePolling } from "@/composables/useLivePolling";
import { useSkeletonCount } from "@/composables/useSkeletonCount";
import SkeletonBar from "@/components/skeleton/SkeletonBar.vue";
import PublicCompetitionCard from "@/components/public/PublicCompetitionCard.vue";

defineOptions({ name: "PublicResults" });
const route = useRoute();
const router = useRouter();
const store = useMainStore();

const competitions = ref([]);
const loadingList = ref(true); // the first load starts on mount
const listFailed = ref(false);
const results = ref(null); // CompetitionResults: when it was updated
const loaded = ref(null); // the competition as CompetitionResults loaded it

const competitionId = computed(() => route.params.id || null);
const listed = computed(() =>
  competitions.value.find((c) => c._id === competitionId.value),
);
// the list holds every public competition: an id missing from it is not public
const notPublic = computed(
  () =>
    !loadingList.value &&
    !listFailed.value &&
    !!competitionId.value &&
    !listed.value,
);
const shown = computed(() =>
  loaded.value?._id === competitionId.value ? loaded.value : listed.value,
);
usePageTitle(() => shown.value?.name);

const meta = (c) =>
  [c.locality, formatDateToLocaleDateString(c.start_date), c.cup_name]
    .filter(Boolean)
    .join(" · ");

// choosing from the list changes the address, so it can be shared as is
function open(id) {
  router.replace({ name: "PublicResults", params: { id: id || undefined } });
}

watch(competitionId, () => (loaded.value = null));

const groups = computed(() => browseGroups(competitions.value));
const visibleGroups = computed(() =>
  [
    { key: "live", title: "public-page.live-now", items: groups.value.live },
    {
      key: "recent",
      title: "public-page.recent",
      items: groups.value.recent,
    },
    {
      key: "upcoming",
      title: "public-page.upcoming",
      items: groups.value.upcoming,
    },
  ].filter((g) => g.items.length),
);

// placeholders: as many cards per group as last time
const expectedCards = [
  ["live", 0],
  ["recent", 3],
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

async function loadList({ quiet = false } = {}) {
  if (!quiet) loadingList.value = true;
  try {
    const list = await CompetitionService.list({ isPublic: true });
    for (const c of list) {
      c.start_date = new Date(c.start_date);
      c.end_date = new Date(c.end_date);
      c.select = [
        c.name,
        formatDateToLocaleDateString(c.start_date),
        c.cup_name,
      ]
        .filter(Boolean)
        .join(" · ");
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

onMounted(() => loadList());
// the browse page keeps "live now" fresh
useLivePolling(() => loadList({ quiet: true }), {
  active: () => !competitionId.value,
  intervalMs: 60000,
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
.public__select {
  flex: 1 1 auto;
  min-width: 0;
  max-width: 460px;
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
.browse {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.browse__title {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  font-size: 20px;
}
.browse__count {
  padding: 1px 10px;
  border-radius: 999px;
  background: rgb(var(--v-theme-results-soft));
  font-size: 14px;
}
/* phones first: one column, more as the screen grows */
.browse__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}
@media (min-width: 640px) {
  .browse__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (min-width: 1040px) {
  .browse__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
