<template>
  <!-- /c/:id/overview: the competition at a glance -->
  <div class="fs-page overview">
    <template v-if="competition">
      <Teleport v-if="organizer" defer :to="HEADER_ACTIONS">
        <v-btn
          :to="page('settings')"
          variant="outlined"
          prepend-icon="mdi-cog-outline"
          >{{ $t("overview-page.edit-settings") }}</v-btn
        >
      </Teleport>

      <div class="overview__steps">
        <StatTile
          tone="signing"
          icon="mdi-clipboard-account-outline"
          :label="$t('steps.signing')"
          :value="summary.boats"
          :unit="$t('dashboard.boats')"
          :note="$t('overview-page.signed-up')"
          :active="step === 'signing'"
          :to="page('signing')"
        />
        <StatTile
          tone="weighing"
          icon="mdi-scale"
          :label="$t('steps.weighing')"
          :value="`${summary.returned} / ${summary.boats}`"
          :progress="summary.returnedPct"
          :note="
            summary.onWater
              ? $t('dashboard.on-water', { n: summary.onWater })
              : $t('dashboard.none-on-water')
          "
          :active="step === 'weighing'"
          :to="page('weighing')"
        />
        <StatTile
          tone="results"
          icon="mdi-trophy-outline"
          :label="$t('steps.results')"
          :value="formatKg(summary.totalWeight, lang)"
          unit="kg"
          :note="$t(resultsNote(competition))"
          :active="step === 'results'"
          :to="page('results')"
        />
      </div>

      <div class="overview__grid">
        <FsSection
          class="overview__catch"
          icon="mdi-fish"
          :title="$t('overview-page.catch')"
        >
          <template #actions>
            <span v-if="summary.boats" class="fs-muted font-weight-bold">{{
              $t("overview-page.with-fish", {
                pct: summary.withFishPct,
                n: summary.withFish,
                total: summary.boats,
              })
            }}</span>
          </template>

          <p v-if="!summary.totalWeight" class="fs-muted">
            {{ $t("overview-page.no-catch") }}
          </p>
          <ul class="catch-list">
            <li v-for="fish in summary.species" :key="fish.name">
              <span
                aria-hidden="true"
                class="catch-list__dot"
                :style="{ background: fish.color || 'currentColor' }"
              ></span>
              <div class="catch-list__name">
                <strong>{{ fish.name }}</strong>
                <span class="fs-muted">
                  × {{ formatNumber(fish.multiplier)
                  }}<template v-if="Number(fish.minsize) > 0">
                    ·
                    {{
                      $t("overview-page.min-size", { cm: fish.minsize })
                    }}</template
                  >
                </span>
              </div>
              <div aria-hidden="true" class="catch-list__bar">
                <div
                  :style="{
                    width: fish.share + '%',
                    background: fish.color || 'rgb(var(--v-theme-weighing))',
                  }"
                ></div>
              </div>
              <span class="fs-num catch-list__kg"
                >{{ formatKg(fish.weight, lang) }} kg</span
              >
            </li>
          </ul>
        </FsSection>

        <FsSection
          class="overview__details"
          icon="mdi-information-outline"
          :title="$t('overview-page.details')"
        >
          <dl class="details">
            <div>
              <dt>{{ $t("overview-page.when") }}</dt>
              <dd>{{ when }}</dd>
            </div>
            <div>
              <dt>{{ $t("overview-page.where") }}</dt>
              <dd>{{ competition.locality || "–" }}</dd>
            </div>
            <div>
              <dt>{{ $t("cup.normal") }}</dt>
              <dd>
                {{
                  competition.isCupCompetition
                    ? competition.cup_name
                    : $t("overview-page.no-cup")
                }}
              </dd>
            </div>
            <template v-if="competition.isCupCompetition">
              <div>
                <dt>{{ $t("overview-page.cup-multiplier") }}</dt>
                <dd>× {{ formatNumber(competition.cup_points_multiplier) }}</dd>
              </div>
              <div>
                <dt>{{ $t("participation-points") }}</dt>
                <dd>{{ competition.cup_participation_points }}</dd>
              </div>
            </template>
            <div>
              <dt>{{ $t("overview-page.team") }}</dt>
              <dd>
                {{ competition.isTeamCompetition ? $t("yes") : $t("no") }}
              </dd>
            </div>
            <div>
              <dt>{{ $t("status") }}</dt>
              <dd class="d-flex flex-wrap ga-2">
                <StatusChip :status="status" />
                <PublicChip
                  :item="competition"
                  :to="organizer ? page('overview', { publish: 1 }) : undefined"
                />
              </dd>
            </div>
          </dl>
          <v-btn
            v-if="organizer"
            :to="page('settings')"
            variant="outlined"
            prepend-icon="mdi-cog-outline"
            >{{ $t("overview-page.edit-settings") }}</v-btn
          >
        </FsSection>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useMainStore } from "@/store";
import { formatNumber } from "@/utils/format";
import { competitionSummary, formatKg, resultsNote } from "@/utils/overview";
import { activeStep, competitionStatus } from "@/utils/competitionStatus";
import { competitionPath } from "@/utils/routes";
import { isOrganizer } from "@/utils/roles";
import { HEADER_ACTIONS } from "@/components/layout/headerActions";
import FsSection from "../components/ui/FsSection.vue";
import StatTile from "../components/ui/StatTile.vue";
import PublicChip from "../components/cup/PublicChip.vue";
import StatusChip from "../components/StatusChip.vue";

defineOptions({ name: "Overview" });
const store = useMainStore();
const { locale } = useI18n();

// loaded by CompetitionLayout
const competition = computed(() => store.competition);
const results = computed(() => store.competition?.signees ?? []);
const organizer = computed(() => isOrganizer(competition.value));
const page = (name, query) =>
  competitionPath(competition.value._id, name, query);

const lang = computed(() => (locale.value === "fi" ? "fi-FI" : "en-GB"));
const summary = computed(() =>
  competitionSummary(competition.value, results.value),
);
const status = computed(() => competitionStatus(competition.value));
const step = computed(() => activeStep(status.value.key));

const when = computed(() => {
  const c = competition.value;
  const start = new Date(c.start_date);
  const end = new Date(c.end_date);
  const date = (d) => d.toLocaleDateString(lang.value);
  const time = (d) =>
    d.toLocaleTimeString(lang.value, { hour: "numeric", minute: "2-digit" });
  return start.toDateString() === end.toDateString()
    ? `${date(start)} ${time(start)}–${time(end)}`
    : `${date(start)} ${time(start)} – ${date(end)} ${time(end)}`;
});
</script>

<style scoped>
.overview {
  max-width: 1320px;
}
.overview__steps {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
@media (max-width: 800px) {
  .overview__steps {
    grid-template-columns: minmax(0, 1fr);
  }
}
.overview__grid {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  align-items: flex-start;
}
.overview__catch {
  flex: 2 1 520px;
}
.overview__details {
  flex: 1 1 300px;
}
.catch-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}
.catch-list li {
  display: grid;
  grid-template-columns: 14px minmax(140px, 1.2fr) minmax(80px, 2fr) 90px;
  align-items: center;
  gap: 14px;
  padding: 12px 0;
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
/* phones: the bar goes under the name and the weight */
@media (max-width: 600px) {
  .catch-list li {
    grid-template-columns: 14px minmax(0, 1fr) auto;
    row-gap: 8px;
  }
  .catch-list li .catch-list__bar {
    grid-row: 2;
    grid-column: 2 / -1;
  }
}
.catch-list li:last-child {
  border-bottom: 0;
}
.catch-list__dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
}
.catch-list__name {
  display: flex;
  flex-direction: column;
  line-height: 1.3;
}
.catch-list__name .fs-muted {
  font-size: 13px;
}
.catch-list__bar {
  height: 10px;
  border-radius: 999px;
  background: rgba(var(--v-border-color), 0.08);
  overflow: hidden;
}
.catch-list__bar > div {
  height: 100%;
  border-radius: 999px;
}
.catch-list__kg {
  text-align: right;
  font-weight: 700;
}
.details {
  margin: 0;
  display: flex;
  flex-direction: column;
}
.details > div {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 10px 0;
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.details dt {
  color: rgb(var(--v-theme-muted));
  font-weight: 600;
}
.details dd {
  margin: 0;
  text-align: right;
  font-weight: 600;
}
</style>
