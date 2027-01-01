<template>
  <!-- /c/:id/settings: view and edit the competition's settings -->
  <div class="fs-page settings">
    <Teleport defer :to="HEADER_ACTIONS">
      <v-btn
        v-if="!shownForm && organizer"
        :disabled="!competition || locked"
        variant="outlined"
        prepend-icon="mdi-pencil"
        @click="startEditing"
        >{{ $t("modify-info") }}</v-btn
      >
    </Teleport>

    <SkeletonPanel v-if="loading && !competition" :rows="9" />

    <!-- Saved settings -->
    <div v-else-if="competition && !shownForm" class="settings__grid">
      <FsSection
        class="settings__main"
        icon="mdi-information-outline"
        :title="$t('settings-page.info')"
      >
        <CompetitionSummary
          :info="competition"
          :fishes="competition.fishes || []"
        />
      </FsSection>

      <div class="settings__side">
        <FsSection
          v-if="organizer"
          icon="mdi-earth"
          tone="results"
          :title="$t('settings-page.publishing')"
        >
          <span class="fs-muted">{{ $t("publish-menu.moved") }}</span>
          <v-btn
            variant="outlined"
            prepend-icon="mdi-earth"
            :to="{ query: { publish: 1 } }"
            >{{ $t("publish-menu.open") }}</v-btn
          >
        </FsSection>

        <SourcePanel
          v-if="organizer"
          kind="competitions"
          :item="competition"
          @saved="(source) => Object.assign(competition, source)"
        />

        <PeoplePanel v-if="organizer" kind="competitions" :item="competition" />

        <FsSection
          v-if="isOwner(competition)"
          icon="mdi-alert-outline"
          tone="danger"
          :title="$t('button.delete-comp')"
        >
          <span class="fs-muted">{{ $t("settings-page.delete-help") }}</span>
          <v-btn
            color="error"
            variant="outlined"
            prepend-icon="mdi-delete-forever-outline"
            :loading="updating"
            :disabled="locked"
            @click="askDelete"
            >{{ $t("button.delete-comp") }}</v-btn
          >
        </FsSection>
      </div>
    </div>

    <!-- Edit form -->
    <form
      v-else-if="competition && shownForm"
      class="settings__form"
      @submit.prevent="saveSettings"
    >
      <ErrorList :errors="errors" />

      <FsSection
        icon="mdi-card-text-outline"
        tone="signing"
        :title="$t('basic-info')"
      >
        <div class="pair">
          <v-text-field
            v-model="name"
            :label="$t('comp.is') + ' ' + $t('name')"
            :maxlength="40"
            :counter="40"
            :rules="rules.text"
          />
          <v-text-field
            v-model="locality"
            :label="$t('locality')"
            :maxlength="40"
            :counter="40"
            :rules="rules.text"
          />
        </div>
        <YesNoField
          v-model="isTeamCompetition"
          :label="`${$t('is-there')} ${$t('comp.is-team')}?`"
        />
        <TestField v-model="isTest" :in-test-cup="inTestCup" />
      </FsSection>

      <FsSection icon="mdi-clock-outline" :title="$t('settings-page.time')">
        <DateTimeFields
          v-model:start-date="startDate"
          v-model:end-date="endDate"
          v-model:start-time="startTime"
          v-model:end-time="endTime"
        />
      </FsSection>

      <FsSection icon="mdi-medal-outline" :title="$t('cup.normal')">
        <span v-if="!isOwner(competition)" class="fs-muted">{{
          $t("people.cup-by-owner")
        }}</span>
        <YesNoField
          v-model="isCupCompetition"
          :label="$t('does-it-belong') + '?'"
          :disabled="!isOwner(competition)"
        />
        <template v-if="isCupCompetition">
          <v-select
            v-model="cup"
            :items="cups"
            item-title="select"
            item-value="_id"
            :label="`${$t('choose')} ${$t('cup.normal')}`"
            return-object
            :disabled="!isOwner(competition)"
            hide-details="auto"
          />
          <div class="pair">
            <NumberStepper
              v-model="participationPoints"
              :label="$t('participation-points')"
              :maxlength="6"
            />
            <NumberStepper
              v-model="pointsMultiplier"
              :label="$t('overview-page.cup-multiplier')"
              :step="0.5"
              :min="1"
              :maxlength="3"
              decimal
            />
          </div>
          <PlacementPointsEditor v-model="placementPoints" />
        </template>
      </FsSection>

      <FsSection icon="mdi-fish" :title="$t('fish-species')">
        <FishSpecsEditor v-model="fishes" @add="addFish" @remove="removeFish" />
      </FsSection>

      <div class="settings__bar">
        <v-btn variant="text" size="large" @click="cancelEditing">{{
          $t("cancel")
        }}</v-btn>
        <v-btn
          type="submit"
          color="signing"
          size="large"
          prepend-icon="mdi-check"
          :loading="loading"
          >{{ $t("save") }}</v-btn
        >
      </div>
    </form>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { confirm } from "@/plugins/alerts";
import { isFinal } from "@/utils/competitionStatus";
import { isOrganizer, isOwner } from "@/utils/roles";
import { useRules } from "@/composables/useRules";
import { useCompetitionSettings } from "@/composables/useCompetitionSettings";
import { useUnsavedChanges } from "@/composables/useUnsavedChanges";
import ErrorList from "../components/ErrorList.vue";
import { HEADER_ACTIONS } from "@/components/layout/headerActions";
import FsSection from "../components/ui/FsSection.vue";
import PeoplePanel from "../components/ui/PeoplePanel.vue";
import SourcePanel from "../components/ui/SourcePanel.vue";
import SkeletonPanel from "../components/skeleton/SkeletonPanel.vue";
import CompetitionSummary from "../components/competition-form/CompetitionSummary.vue";
import YesNoField from "../components/competition-form/YesNoField.vue";
import TestField from "../components/competition-form/TestField.vue";
import NumberStepper from "../components/competition-form/NumberStepper.vue";
import PlacementPointsEditor from "../components/competition-form/PlacementPointsEditor.vue";
import DateTimeFields from "../components/competition-form/DateTimeFields.vue";
import FishSpecsEditor from "../components/competition-form/FishSpecsEditor.vue";
import { showToast as notify } from "@/composables/useToast";

defineOptions({ name: "CompSettings" });

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const rules = useRules();
const {
  competition,
  loading,
  updating,
  editing,
  hasUnsaved,
  errors,
  cups,
  name,
  locality,
  isCupCompetition,
  isTeamCompetition,
  isTest,
  inTestCup,
  cup,
  participationPoints,
  pointsMultiplier,
  placementPoints,
  startDate,
  endDate,
  startTime,
  endTime,
  fishes,
  load,
  startEditing,
  cancelEditing,
  addFish,
  removeFish,
  save,
  remove,
} = useCompetitionSettings();
useUnsavedChanges(hasUnsaved);
// finished: the settings can only be looked at. A form that was open comes
// back when the competition is opened.
const locked = computed(() => isFinal(competition.value));
const organizer = computed(() => isOrganizer(competition.value));
const shownForm = computed(
  () => editing.value && !locked.value && organizer.value,
);

async function saveSettings() {
  if (await save(t)) notify("notification.updated");
}

function askDelete() {
  confirm(t("settings-page.delete-help"), t("button.delete-comp"), "warning")
    .then(async () => {
      notify("notification.deleting");
      if (await remove()) router.push({ path: "/dashboard" });
    })
    .catch(() => {}); // cancelled
}

load(String(route.params.id));
</script>

<style scoped>
.settings {
  max-width: 1240px;
}
.settings__grid {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  align-items: flex-start;
}
.settings__main {
  flex: 2 1 520px;
}
.settings__side {
  flex: 1 1 300px;
  display: flex;
  flex-direction: column;
  gap: 24px;
  min-width: 0;
}
.settings__form {
  display: flex;
  flex-direction: column;
  gap: 24px;
  max-width: 960px;
}
.pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
@media (max-width: 600px) {
  .pair {
    grid-template-columns: minmax(0, 1fr);
  }
}
/* Save / cancel stay in view while scrolling a long form */
.settings__bar {
  position: sticky;
  bottom: 0;
  z-index: 2;
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  padding: 14px 24px;
  border-radius: 16px;
  background: rgb(var(--v-theme-surface));
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  box-shadow: 0 -6px 20px rgba(0, 0, 0, 0.06);
}
</style>
