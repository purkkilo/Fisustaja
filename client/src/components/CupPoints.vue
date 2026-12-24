<template>
  <!-- Cup standings: options, the points table and PDF download -->
  <div class="cpoints">
    <div
      v-if="allCompetitions.length || waiting"
      class="fs-panel cpoints__tools"
    >
      <v-select
        v-model="headerSelection"
        :items="headerOptions"
        :disabled="waiting"
        :label="$t('comp.header')"
        density="comfortable"
        hide-details
        class="cpoints__field"
        @update:model-value="(v) => emit('change', v)"
      />
      <v-select
        :model-value="waiting ? null : counted"
        :items="selectNumbers"
        :label="$t('cup-page.counted')"
        :disabled="waiting"
        density="comfortable"
        hide-details
        class="cpoints__field"
        @update:model-value="(v) => emit('calculate', v)"
      />
      <v-switch
        v-if="unfinishedCount || (waiting && expected.unfinished)"
        :disabled="waiting"
        v-model="showUnfinishedCompetitions"
        :label="$t('comp.show-not-finished')"
        color="weighing"
        inset
        hide-details
        density="compact"
        @update:model-value="(v) => emit('sort', v)"
      />
      <v-spacer />
      <v-btn
        variant="text"
        prepend-icon="mdi-refresh"
        :loading="loading"
        :disabled="!isResults"
        @click="emit('refresh', cup)"
        >{{ $t("button.update") }}</v-btn
      >
      <v-btn
        color="results"
        prepend-icon="mdi-file-pdf-box"
        :disabled="!isResults"
        @click="dialog = true"
        >PDF</v-btn
      >
    </div>

    <FsSection
      tone="results"
      icon="mdi-podium"
      :title="$t('point-status')"
      flush
    >
      <template #actions>
        <v-text-field
          v-if="isResults || waiting"
          v-model="search"
          :label="$t('search-boat')"
          prepend-inner-icon="mdi-magnify"
          density="compact"
          hide-details
          clearable
          bg-color="surface"
          class="cpoints__search"
        />
      </template>

      <!-- phones: the standings as a list, the full table on request -->
      <div v-if="isResults && phone && !fullTable" class="cpoints__list">
        <ol class="cpoints__phone" :aria-label="$t('point-status')">
          <li v-for="row in phoneRows" :key="row.boat_number">
            <PlacementBadge :placement="row.final_placement" />
            <span class="cpoints__who">
              <span class="font-weight-bold">{{ row.captain_name }}</span>
              <span class="fs-muted text-body-small">{{
                $t("results-page.boat", { n: row.boat_number })
              }}</span>
            </span>
            <span class="fs-num cpoints__total"
              >{{ row.final_cup_points }} p</span
            >
          </li>
        </ol>
        <v-btn
          variant="text"
          prepend-icon="mdi-table"
          @click="fullTable = true"
          >{{ $t("results-page.full-table") }}</v-btn
        >
      </div>
      <v-data-table
        v-else-if="isResults"
        :headers="headers"
        :items="results"
        :search="search || ''"
        :loading="loading"
        density="comfortable"
      >
        <template
          v-for="h in headers"
          :key="h.key"
          #[`header.${h.key}`]="{ column: header }"
        >
          <span
            v-if="header.highlight"
            :class="{ cpoints__unfinished: !header.isFinished }"
            :title="header.isFinished ? undefined : $t('not-finished')"
          >
            <v-icon v-if="!header.isFinished" icon="mdi-timer-sand" size="14" />
            {{ header.title }}
          </span>
          <span v-else>{{ $t(header.title) }}</span>
        </template>
        <template #[`item.final_placement`]="{ item }">
          <PlacementBadge :placement="item.final_placement" />
        </template>
        <template
          v-for="comp in competitions"
          :key="comp.key_name"
          #[resultSlot(comp.key_name)]="{ item }"
        >
          <span
            v-if="item.cup_results[comp.key_name]"
            class="fs-num"
            :class="{
              cpoints__scored:
                item.cup_results[comp.key_name].points !==
                comp.cup_participation_points,
            }"
            >{{ item.cup_results[comp.key_name].points }} p
            <span class="fs-muted"
              >({{ item.cup_results[comp.key_name].placement }}.)</span
            ></span
          >
          <span v-else class="fs-muted">–</span>
        </template>
        <template #[`item.final_cup_points`]="{ item }">
          <strong class="fs-num cpoints__total"
            >{{ item.final_cup_points }} p</strong
          >
        </template>
      </v-data-table>
      <div v-else-if="loading" class="cpoints__waiting">
        <SkeletonRows
          :rows="phone ? expected.boats : Math.min(expected.boats, 10)"
          :row-height="phone ? 59 : 64"
        />
      </div>
      <p v-else class="fs-muted pa-6">
        {{
          competitions.length ? $t("no-results") : $t("cup-page.no-finished")
        }}
      </p>
    </FsSection>

    <v-dialog v-model="dialog" max-width="480">
      <v-card :title="$t('pdf-settings')">
        <v-card-text>
          <v-checkbox
            v-model="isLandscape"
            :label="$t('pdf-landscape')"
            hide-details
          />
          <v-checkbox
            v-model="inkSaver"
            :label="$t('pdf-ink-saver')"
            hide-details
          />
          <v-checkbox
            v-model="showInfoInPdf"
            :label="$t('cup.show-important-amount')"
            hide-details
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="dialog = false">{{
            $t("cancel")
          }}</v-btn>
          <v-btn
            color="results"
            variant="flat"
            prepend-icon="mdi-download"
            @click="download"
            >{{ $t("download") }}</v-btn
          >
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup>
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useDisplay } from "vuetify";
import { getPdfInkSaver, setPdfInkSaver } from "@/utils/pdfPreferences";
import { useSkeletonCount } from "@/composables/useSkeletonCount";
import SkeletonRows from "./skeleton/SkeletonRows.vue";
import FsSection from "./ui/FsSection.vue";
import PlacementBadge from "./results/PlacementBadge.vue";

defineOptions({ name: "CupPoints" });
const props = defineProps({
  competitions: { type: Array, default: () => [] },
  allCompetitions: { type: Array, default: () => [] },
  results: { type: Array, default: () => [] },
  cup: { type: Object, default: null },
  headers: { type: Array, default: () => [] },
  isResults: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
  selectNumbers: { type: Array, default: () => [] },
  // how many best results count (the standings' own value, set on load)
  counted: { type: Number, default: 0 },
});
const emit = defineEmits(["calculate", "change", "refresh", "save", "sort"]);
const { t } = useI18n();
const { smAndDown: phone } = useDisplay();
const fullTable = ref(false);
const unfinishedCount = computed(
  () => props.allCompetitions.filter((c) => c.status !== "final").length,
);
// the list follows the search box too
const phoneRows = computed(() => {
  const text = String(search.value || "").toLowerCase();
  return props.results.filter(
    (r) =>
      !text ||
      String(r.boat_number).includes(text) ||
      String(r.captain_name || "")
        .toLowerCase()
        .includes(text),
  );
});

// the standings and the cup's competitions are still on their way
const waiting = computed(() => props.loading && !props.allCompetitions.length);
const expected = {
  boats: useSkeletonCount(
    "cup-standings",
    () => (props.isResults ? props.results.length : null),
    { fallback: 10 },
  ),
  unfinished: useSkeletonCount(
    "cup-unfinished",
    () => (props.allCompetitions.length ? unfinishedCount.value : null),
    { fallback: 0, min: 0 },
  ),
};

const headerOptions = computed(() => [
  { value: "locality", title: t("locality") },
  { value: "name", title: t("name") },
]);
const headerSelection = ref("locality");
const search = ref("");
const showInfoInPdf = ref(false);
const showUnfinishedCompetitions = ref(false);
const isLandscape = ref(false);
const inkSaver = ref(getPdfInkSaver());
const dialog = ref(false);

// Vue can't parse "[" "]" inside a dynamic slot name in the template
function resultSlot(c) {
  return `item.cup_results[${c}].points`;
}

function download() {
  dialog.value = false;
  setPdfInkSaver(inkSaver.value);
  emit("save", {
    selectedCompetitions: props.counted,
    isLandscape: isLandscape.value,
    showInfoInPdf: showInfoInPdf.value,
  });
}
</script>

<style scoped>
/* also the height of the table's heading row */
.cpoints__waiting {
  padding: 56px 16px 12px;
}
@media (max-width: 960px) {
  .cpoints__waiting {
    padding-top: 4px;
  }
}
.cpoints__list {
  padding: 4px 16px 12px;
}
.cpoints__phone {
  list-style: none;
  margin: 0;
  padding: 0;
}
.cpoints__phone li {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.cpoints__who {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
}
.cpoints__total {
  font-size: 18px;
  font-weight: 700;
}
.cpoints {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.cpoints__tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 16px;
  padding: 14px 20px;
}
.cpoints__field {
  flex: 0 1 220px;
  min-width: 180px;
}
.cpoints__search {
  width: 240px;
}
.cpoints__unfinished {
  font-style: italic;
  opacity: 0.75;
}
.cpoints__scored {
  font-weight: 700;
}
.cpoints__total {
  font-size: 16px;
}
</style>
