<template>
  <!-- /cups/:id: manage a cup, its competitions and signees -->
  <div class="fs-page cup">
    <PageHead
      :title="cup ? `${cup.name} ${cup.year}` : $t('cup.normal')"
      :loading="waiting"
      :eyebrow="$t('cup.normal')"
      :subtitle="subtitle"
      tone="results"
    >
      <template v-if="cup && !waiting" #badges>
        <SharedChip v-if="isShared(cup)" :item="cup" />
        <TestChip v-if="cup.isTest" />
        <v-chip
          v-else
          size="small"
          variant="tonal"
          :color="cup.isPublic ? 'signing' : undefined"
          :prepend-icon="cup.isPublic ? 'mdi-earth' : 'mdi-lock-outline'"
          >{{
            cup.isPublic ? $t("dashboard.public") : $t("dashboard.private")
          }}</v-chip
        >
      </template>
      <template v-if="waiting" #actions>
        <SkeletonBar width="164px" height="36px" />
        <SkeletonBar width="188px" height="36px" />
        <SkeletonBar width="146px" height="36px" />
      </template>
      <template v-else-if="cup" #actions>
        <ShareLinkButton
          v-if="!cup.isTest"
          :to="{ name: 'PublicCups', params: { id: cup._id } }"
          :title="`${cup.name} ${cup.year}`"
          :text="$t('share.public-link')"
          :disabled="!cup.isPublic"
          :disabled-hint="$t('share.cup-publish-first')"
        />
        <v-btn
          v-if="!cup.isTest && organizer"
          variant="outlined"
          :prepend-icon="cup.isPublic ? 'mdi-lock-outline' : 'mdi-earth'"
          :loading="saving"
          @click="toggleCupPublic"
          >{{
            cup.isPublic ? $t("button.set-private") : $t("button.set-public")
          }}</v-btn
        >
        <v-btn
          v-if="organizer"
          color="signing"
          prepend-icon="mdi-plus"
          @click="
            router.push({ path: '/register-comp', query: { cup: cup._id } })
          "
          >{{ $t("dashboard.new-competition") }}</v-btn
        >
      </template>
    </PageHead>

    <v-alert v-if="!cup && !loading" type="error" variant="tonal">
      {{ $t(notShared ? "people.cup-not-shared" : "errors.no-cup-selected") }}
    </v-alert>

    <template v-else>
      <PillTabs v-model="tab" :items="tabs" :label="$t('cup-page.views')" />

      <p
        v-if="missingBoats.length && !loading && tab !== 'stats'"
        class="cup__notice"
      >
        <v-icon icon="mdi-alert-outline" />
        <span>{{
          $t("cup-page.missing-signees", { boats: missingBoats.join(", ") })
        }}</span>
      </p>

      <!-- Overview: competitions, signee list and the cup's details -->
      <div v-if="tab === 'overview'" class="cup__grid">
        <div class="cup__main">
          <FsSection
            icon="mdi-calendar-multiple"
            :title="$t('comp.plural')"
            flush
          >
            <template #actions>
              <v-text-field
                v-model="compSearch"
                :label="$t('search')"
                prepend-inner-icon="mdi-magnify"
                density="compact"
                hide-details
                clearable
                class="cup__search"
              />
            </template>
            <CupCompetitionsTable
              :competitions="newestFirst"
              :search="compSearch || ''"
              :loading="loading"
              :skeleton-rows="expected.competitions"
            />
          </FsSection>

          <FsSection
            icon="mdi-account-group-outline"
            tone="signing"
            :title="$t('cup-page.boats')"
            flush
          >
            <template #badges>
              <span v-if="!waiting" class="fs-muted font-weight-bold"
                >({{ signees.length }})</span
              >
            </template>
            <template #actions>
              <v-text-field
                v-model="signeeSearch"
                :label="$t('search-signee')"
                prepend-inner-icon="mdi-magnify"
                density="compact"
                hide-details
                clearable
                bg-color="surface"
                class="cup__search"
              />
              <v-btn
                variant="outlined"
                prepend-icon="mdi-file-pdf-box"
                :disabled="!signees.length"
                @click="savePdf('Ilmoittautuneet', { isLandscape })"
                >PDF</v-btn
              >
              <PdfSettingsMenu
                v-model:landscape="isLandscape"
                v-model:ink-saver="inkSaver"
              />
              <v-btn
                v-if="organizer"
                color="signing"
                prepend-icon="mdi-plus"
                :loading="saving"
                @click="openSigneeDialog(null)"
                >{{ $t("add") }}</v-btn
              >
            </template>
            <v-data-table
              :headers="signeeColumns"
              :items="signees"
              :search="signeeSearch || ''"
              :loading="saving || loading"
              density="comfortable"
              class="cup__boats"
            >
              <template v-if="!signees.length" #loading>
                <SkeletonRows
                  :rows="expected.boats"
                  :row-height="narrow ? 77 : 54"
                />
              </template>
              <template #[`item.boat_number`]="{ item }">
                <span class="cup__boat fs-num">{{ item.boat_number }}</span>
              </template>
              <template v-if="narrow" #[`item.captain_name`]="{ item }">
                <BoatCell :boat="item" />
              </template>
              <template #[`item.temp_captain_name`]="{ item }">
                <MatesCell :boat="item" />
              </template>
              <template #[`item.actions`]="{ item }">
                <div class="d-flex justify-end ga-1">
                  <v-btn
                    icon="mdi-pencil-outline"
                    variant="text"
                    size="small"
                    :aria-label="`${$t('edit')} ${item.captain_name}`"
                    :disabled="saving"
                    @click.stop="openSigneeDialog(item)"
                  />
                  <v-btn
                    icon="mdi-delete-outline"
                    variant="text"
                    size="small"
                    color="error"
                    :aria-label="`${$t('delete')} ${item.captain_name}`"
                    :disabled="saving"
                    @click.stop="askDeleteSignee(item)"
                  />
                </div>
              </template>
            </v-data-table>
          </FsSection>
        </div>

        <div class="cup__side">
          <div class="cup__tiles">
            <StatTile
              tone="results"
              icon="mdi-flag-checkered"
              :label="$t('cup-page.finished')"
              :value="`${finishedCount} / ${allCompetitions.length}`"
              :progress="
                allCompetitions.length
                  ? (finishedCount / allCompetitions.length) * 100
                  : 0
              "
              :note="countedText"
              :loading="waiting"
            />
            <StatTile
              tone="signing"
              icon="mdi-sail-boat"
              :label="$t('cup-page.boats')"
              :value="signees.length"
              :loading="waiting"
            />
          </div>

          <template v-if="!cup || organizer">
            <FsSection
              icon="mdi-pencil-outline"
              :title="$t('cup-page.details')"
            >
              <CupDetailsForm
                :cup="cup"
                :saving="saving"
                @save="saveCupDetails"
              />
            </FsSection>
            <SourcePanel
              v-if="cup"
              kind="cups"
              :item="cup"
              @saved="(source) => Object.assign(cup, source)"
            />
            <PeoplePanel v-if="cup" kind="cups" :item="cup" />
          </template>
        </div>
      </div>

      <CupPoints
        v-else-if="tab === 'points'"
        :competitions="competitions"
        :all-competitions="allCompetitions"
        :results="standings"
        :is-results="isResults"
        :loading="loading"
        :select-numbers="selectNumbers"
        :counted="selectedCompetitions"
        :headers="headers"
        :cup="cup"
        @change="setHeaderLabel"
        @refresh="() => load(cup._id)"
        @calculate="recalculate"
        @save="(options) => savePdf('Tulokset', options)"
        @sort="setShowUnfinished"
      />

      <CupStats
        v-else-if="tab === 'stats' && !waiting"
        :competitions="competitions"
        :cup="cup"
        :counted="selectedCompetitions"
        :all_signees="allResults"
        :biggest_fishes="biggestFishes"
        :biggest_amounts="biggestAmounts"
        :loading="loading"
      />
      <StatsSkeleton v-else-if="tab === 'stats'" />
    </template>

    <SigneeDialog
      v-model="signeeDialog"
      :signee="editedSignee"
      :next-number="nextBoatNumber()"
      :error="signeeError"
      :saving="saving"
      @save="saveSignee"
    />
  </div>
</template>

<script setup>
import { computed, defineAsyncComponent, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { useDisplay } from "vuetify";
import { useQueryTab } from "@/composables/useQueryTab";
import { rememberCup } from "@/utils/routes";
import { confirm } from "@/plugins/alerts";
import { useCupOverview } from "@/composables/useCupOverview";
import { usePageTitle } from "@/composables/usePageTitle";
import { usePdfSettings } from "@/composables/usePdfSettings";
import PdfSettingsMenu from "../components/PdfSettingsMenu.vue";
import CupPoints from "../components/CupPoints.vue";
import BoatCell from "../components/cup/BoatCell.vue";
import CupCompetitionsTable from "../components/cup/CupCompetitionsTable.vue";
import CupDetailsForm from "../components/cup/CupDetailsForm.vue";
import MatesCell from "../components/signing/MatesCell.vue";
import { matesText } from "@/utils/signees";
import { isOrganizer, isShared } from "@/utils/roles";
import SigneeDialog from "../components/cup/SigneeDialog.vue";
import { useSkeletonCount } from "@/composables/useSkeletonCount";
import SkeletonBar from "../components/skeleton/SkeletonBar.vue";
import SkeletonRows from "../components/skeleton/SkeletonRows.vue";
import StatsSkeleton from "../components/skeleton/StatsSkeleton.vue";
import PageHead from "../components/ui/PageHead.vue";
import FsSection from "../components/ui/FsSection.vue";
import PeoplePanel from "../components/ui/PeoplePanel.vue";
import SourcePanel from "../components/ui/SourcePanel.vue";
import SharedChip from "../components/ui/SharedChip.vue";
import PillTabs from "../components/ui/PillTabs.vue";
import TestChip from "../components/ui/TestChip.vue";
import StatTile from "../components/ui/StatTile.vue";
import ShareLinkButton from "../components/ui/ShareLinkButton.vue";

defineOptions({ name: "CupOverview" });

// Statistics bring chart.js with them: load them when the tab is opened
const CupStats = defineAsyncComponent({
  loader: () => import("../components/CupStats.vue"),
  loadingComponent: StatsSkeleton,
  delay: 0,
});

const { t } = useI18n();
const router = useRouter();
const {
  loading,
  cup,
  notShared,
  allCompetitions,
  testCompetitions,
  competitions,
  allResults,
  signees,
  biggestFishes,
  biggestAmounts,
  standings,
  missingBoats,
  headers,
  isResults,
  selectNumbers,
  selectedCompetitions,
  load,
  recalculate,
  setHeaderLabel,
  setShowUnfinished,
  savePdf,
  saving,
  signeeError,
  saveCupDetails,
  toggleCupPublic,
  nextBoatNumber,
  addSignee,
  editSignee,
  deleteSignee,
} = useCupOverview();

const organizer = computed(() => isOrganizer(cup.value));

const route = useRoute();
const cupId = computed(() => String(route.params.id));
usePageTitle(() => (cup.value ? `${cup.value.name} ${cup.value.year}` : ""));
const tab = ref("overview");
const compSearch = ref("");
const signeeSearch = ref("");
const { isLandscape, inkSaver } = usePdfSettings();
const signeeDialog = ref(false);
const editedSignee = ref(null);

// the cup arrives before its competitions and results
const waiting = computed(() => loading.value && !allCompetitions.value.length);
const loadedCount = (list) => () =>
  cup.value && !loading.value ? list.value.length : null;
const expected = {
  competitions: useSkeletonCount(
    "cup-competitions",
    loadedCount(allCompetitions),
    { fallback: 5, max: 10 },
  ),
  boats: useSkeletonCount("cup-boats", loadedCount(signees), {
    fallback: 10,
    max: 10,
  }),
};

const tabs = computed(() => [
  {
    value: "overview",
    label: t("overview"),
    icon: "mdi-view-dashboard-outline",
  },
  {
    value: "points",
    label: t("point-status"),
    icon: "mdi-podium",
    disabled: !waiting.value && !allCompetitions.value.length,
  },
  {
    value: "stats",
    label: t("general-statistics"),
    icon: "mdi-chart-bar",
    disabled: !waiting.value && !competitions.value.length,
  },
]);

const newestFirst = computed(() =>
  [...allCompetitions.value, ...testCompetitions.value].sort(
    (a, b) => b.start_date - a.start_date,
  ),
);
const finishedCount = computed(
  () => allCompetitions.value.filter((c) => c.status === "final").length,
);
const countedText = computed(() =>
  cup.value?.meaningful_competitions > 0
    ? t("dashboard.best-counted", { n: cup.value.meaningful_competitions })
    : t("dashboard.all-counted"),
);
const subtitle = computed(() =>
  cup.value
    ? t("dashboard.cup-progress", {
        done: finishedCount.value,
        total: allCompetitions.value.length,
      })
    : "",
);

const { smAndDown: narrow } = useDisplay();
const signeeColumns = computed(() => {
  const number = {
    key: "boat_number",
    title: t("boat-number-short"),
    width: 80,
  };
  const actions = organizer.value
    ? [{ key: "actions", title: "", sortable: false, align: "end" }]
    : [];
  if (narrow.value) {
    return [
      number,
      {
        key: "captain_name",
        title: t("captain-name"),
        // the search finds everything in the cell
        value: (boat) =>
          [boat.captain_name, matesText(boat), boat.locality].join(" "),
      },
      ...actions,
    ];
  }
  return [
    number,
    { key: "captain_name", title: t("captain-name") },
    {
      key: "temp_captain_name",
      title: t("temp-captain-name"),
      value: matesText, // the search finds the crew too
    },
    { key: "locality", title: t("locality-team") },
    ...actions,
  ];
});

function openSigneeDialog(signee) {
  signeeError.value = "";
  editedSignee.value = signee;
  signeeDialog.value = true;
}

async function saveSignee(form) {
  const ok = editedSignee.value
    ? await editSignee(editedSignee.value, form)
    : await addSignee(form);
  if (ok) signeeDialog.value = false;
}

function askDeleteSignee(signee) {
  confirm(t("confirm-dialog"), t("button.delete-signee"), "warning")
    .then(() => deleteSignee(signee))
    .catch(() => {}); // cancelled
}

// the open view is in the address: ?tab=points
useQueryTab(tab, {
  allowed: () => tabs.value.filter((t) => !t.disabled).map((t) => t.value),
  fallback: "overview",
});

watch(
  cupId,
  (id) => {
    rememberCup(id);
    load(id);
  },
  { immediate: true },
);
</script>

<style scoped>
.cup {
  max-width: 1400px;
}
.cup__notice {
  display: flex;
  gap: 10px;
  padding: 14px 18px;
  border-radius: 12px;
  background: rgb(var(--v-theme-results-soft));
}
.cup__grid {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  align-items: flex-start;
}
.cup__main {
  flex: 3 1 620px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.cup__side {
  flex: 1 1 280px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.cup__tiles {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.cup__search {
  width: 220px;
}
/* five columns fit next to the side panel */
.cup__boats :deep(th),
.cup__boats :deep(td) {
  padding-inline: 9px;
}
.cup__boats :deep(th:first-child),
.cup__boats :deep(td:first-child) {
  padding-left: 24px;
}
.cup__boat {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 34px;
  height: 30px;
  padding: 0 8px;
  border-radius: 8px;
  background: rgb(var(--v-theme-signing-soft));
  font-weight: 700;
}
</style>
