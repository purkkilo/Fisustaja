<template>
  <!-- Statistics of the results picked on /public-names -->
  <div class="nstats">
    <div class="nstats__head">
      <h3 class="nstats__title">
        {{ $t("names-page.stats-of", rows.length) }}
      </h3>
      <div class="nstats__pdf">
        <v-btn
          variant="outlined"
          color="results"
          prepend-icon="mdi-file-pdf-box"
          :loading="makingPdf"
          :title="$t('names-page.pdf-help')"
          @click="makePdf"
          >PDF</v-btn
        >
        <PdfSettingsMenu
          v-model:landscape="isLandscape"
          v-model:ink-saver="inkSaver"
          :help="$t('names-page.pdf-settings-help')"
        />
      </div>
    </div>
    <div class="nstats__tiles">
      <StatTile
        tone="results"
        icon="mdi-flag-checkered"
        :label="$t('names-page.competitions')"
        :value="numbers.competitions"
      />
      <StatTile
        tone="signing"
        icon="mdi-trophy-outline"
        :label="$t('names-page.wins')"
        :value="numbers.wins"
      />
      <StatTile
        tone="signing"
        icon="mdi-podium"
        :label="$t('names-page.top-three')"
        :value="numbers.topThree"
      />
      <StatTile
        tone="weighing"
        icon="mdi-medal-outline"
        :label="$t('names-page.best')"
        :value="numbers.best ? `${numbers.best}.` : '–'"
      />
      <StatTile
        tone="weighing"
        icon="mdi-chart-line"
        :label="$t('names-page.average')"
        :value="numbers.average ? format(numbers.average, 1) : '–'"
      />
      <StatTile
        tone="results"
        icon="mdi-scale"
        :label="$t('names-page.catch')"
        :value="format(numbers.grams / 1000, 1)"
        unit="kg"
      />
    </div>

    <FsSection
      v-if="placements.length > 1"
      icon="mdi-chart-line"
      :title="$t('names-page.placements')"
    >
      <p class="fs-muted nstats__lead">
        {{ $t("names-page.placements-lead") }}
      </p>
      <FsChart
        chart-id="name_placements_chart"
        :config="placementsConfig"
        :label="$t('names-page.placements')"
        :height="260"
      />
    </FsSection>

    <div class="nstats__grid">
      <FsSection icon="mdi-scale" :title="$t('names-page.by-species')">
        <ul v-if="species.length" class="nstats__list">
          <li v-for="s in species" :key="s.name" class="nstats__species">
            <span class="font-weight-bold">{{ s.name }}</span>
            <span class="fs-num font-weight-bold"
              >{{ format(s.grams / 1000, 2) }} kg</span
            >
            <span aria-hidden="true" class="nstats__bar">
              <span
                :style="{ width: `${(s.grams / species[0].grams) * 100}%` }"
              >
              </span>
            </span>
            <span class="fs-muted text-body-small">{{
              $t("names-page.in-competitions", s.competitions)
            }}</span>
          </li>
        </ul>
        <p v-else class="fs-muted">{{ $t("names-page.no-catch") }}</p>
      </FsSection>

      <FsSection icon="mdi-fish" :title="$t('names-page.biggest')">
        <ul v-if="biggest.length" class="nstats__list">
          <li v-for="f in biggest" :key="f.name" class="nstats__fish">
            <span class="font-weight-bold">{{ f.name }}</span>
            <span class="fs-num font-weight-bold"
              >{{ format(f.weight) }} g</span
            >
            <span class="fs-muted text-body-small nstats__where">
              <router-link
                :to="{
                  name: 'PublicResults',
                  params: { id: f.competition._id },
                }"
                class="nstats__link"
                >{{ f.competition.name }}</router-link
              >
              · {{ date(f.competition.start_date) }}</span
            >
          </li>
        </ul>
        <p v-else class="fs-muted">{{ $t("names-page.no-biggest") }}</p>
      </FsSection>
    </div>

    <FsSection
      v-if="species.length"
      flush
      icon="mdi-table"
      :title="$t('names-page.weights')"
    >
      <FishWeights :rows="rows" :name="name" />
    </FsSection>
    <p class="fs-muted text-body-medium mb-0">
      {{ $t("names-page.stats-help") }}
    </p>
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useTheme } from "vuetify";
import FishWeights from "./FishWeights.vue";
import PdfSettingsMenu from "@/components/PdfSettingsMenu.vue";
import FsChart from "@/components/charts/FsChart.vue";
import FsSection from "@/components/ui/FsSection.vue";
import StatTile from "@/components/ui/StatTile.vue";
import { useChartPalette } from "@/composables/useChartPalette";
import { showToast } from "@/composables/useToast";
import { placementsChart } from "@/utils/chartConfigs";
import { applyChartThemeColors, setChartsResponsive } from "@/utils/charts";
import {
  biggestBySpecies,
  catchBySpecies,
  keyNumbers,
  placementsInOrder,
} from "@/utils/nameStats";
import {
  getPdfInkSaver,
  getPdfLandscape,
  setPdfInkSaver,
  setPdfLandscape,
} from "@/utils/pdfPreferences";

defineOptions({ name: "NameStats" });
const props = defineProps({
  /** rows of ResultService.byName() */
  rows: { type: Array, default: () => [] },
  /** the name searched for */
  name: { type: String, default: "" },
});
const { t, locale } = useI18n();
const palette = useChartPalette();

const lang = computed(() => (locale.value === "fi" ? "fi-FI" : "en-GB"));
const format = (n, digits = 0) =>
  Number(n).toLocaleString(lang.value, { maximumFractionDigits: digits });
const date = (d) => new Date(d).toLocaleDateString(lang.value);

const numbers = computed(() => keyNumbers(props.rows));
const species = computed(() => catchBySpecies(props.rows));
const biggest = computed(() => biggestBySpecies(props.rows));
const placements = computed(() => placementsInOrder(props.rows));
const placementsConfig = computed(() =>
  placementsChart(placements.value, {
    palette: palette.value,
    t,
    lang: lang.value,
  }),
);

const theme = useTheme();
const makingPdf = ref(false);
// the same settings as on the results pages
const isLandscape = ref(getPdfLandscape());
const inkSaver = ref(getPdfInkSaver());
watch(isLandscape, (value) => setPdfLandscape(value));
watch(inkSaver, (value) => setPdfInkSaver(value));
async function makePdf() {
  makingPdf.value = true;
  try {
    const { saveNameStatsAsPDF } = await import("@/pdf"); // jsPDF and fonts
    await saveNameStatsAsPDF(
      props.name,
      props.rows,
      isLandscape.value ? "landscape" : "portrait",
    );
  } catch (error) {
    console.error(error);
    showToast("errors.pdf-failed", { type: "error" });
  } finally {
    // the chart was drawn for paper
    applyChartThemeColors(theme.current.value.dark);
    setChartsResponsive();
    makingPdf.value = false;
  }
}
</script>

<style scoped>
.nstats {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.nstats__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.nstats__pdf {
  display: flex;
  flex: none;
  align-items: center;
  gap: 4px;
}
.nstats__title {
  margin: 0;
  font-size: 18px;
}
.nstats__tiles {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
@media (max-width: 599px) {
  .nstats__tiles {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .nstats__tiles :deep(.stat-tile) {
    padding: 12px;
  }
  .nstats__tiles :deep(.stat-tile__label) {
    padding-right: 0;
    font-size: 13px;
  }
}
.nstats__lead {
  margin: 0 0 12px;
}
.nstats__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
  gap: 18px;
  align-items: start;
}
.nstats__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.nstats__species,
.nstats__fish {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 4px 12px;
}
.nstats__bar,
.nstats__where,
.nstats__species > :last-child {
  grid-column: 1 / -1;
}
.nstats__bar {
  height: 10px;
}
.nstats__bar > span {
  display: block;
  min-width: 3px;
  height: 100%;
  border-radius: 0 4px 4px 0;
  background: rgb(var(--v-theme-weighing));
}
.nstats__link {
  color: inherit;
  text-underline-offset: 3px;
}
</style>
