<template>
  <!-- /c/:id/weighing: queue | the boat on the scale | live standings -->
  <div class="fs-page">
    <SkeletonPanel v-if="loadingSite" :rows="10" />
    <p v-else-if="!signees.length" class="fs-panel pa-8 fs-muted">
      {{ $t("comp-overview.no-signees") }}
    </p>
    <div v-else class="weighing">
      <WeighQueue
        class="weighing__queue"
        :on-water="onWaterSorted"
        :returned="returnedSorted"
        :selected-id="selectedBoat?._id ?? null"
        :saving="saving"
        :locked="locked"
        @select="pick"
        @all-returned="allReturnedClicked"
      />

      <section aria-labelledby="boat-title" class="fs-panel weighing__boat">
        <template v-if="selectedBoat">
          <div class="boat__head">
            <span class="boat__tile fs-display fs-num">{{
              selectedBoat.boat_number
            }}</span>
            <div class="boat__who">
              <h2 id="boat-title">{{ selectedBoat.captain_name }}</h2>
              <span>{{ boatMeta }}</span>
            </div>
            <div class="boat__points">
              <span class="fs-eyebrow">{{ $t("points") }}</span>
              <span class="fs-display fs-num boat__total">{{
                formatNumber(totalPoints)
              }}</span>
            </div>
          </div>

          <form class="boat__body" @submit.prevent="saveAndNext">
            <v-alert
              v-if="selectedBoat.returned && !locked"
              type="info"
              variant="tonal"
              density="compact"
              >{{ $t("weighing-page.already-weighed") }}</v-alert
            >
            <div class="boat__rows">
              <div class="boat__labels fs-muted">
                <span>{{ $t("fish") }}</span>
                <span>{{ $t("multiplier") }}</span>
                <span>{{ $t("weight-grams") }}</span>
                <span class="text-right">{{ $t("points") }}</span>
              </div>
              <FishWeightInput
                v-for="(w, i) in weights"
                :key="`${selectedBoat._id}-${w.id}`"
                v-model="w.value"
                v-model:parts="w.parts"
                :name="w.name"
                :multiplier="w.multiplier"
                :minsize="w.minsize"
                :input-id="i === 0 ? 'first-weight' : undefined"
                :disabled="saving || locked"
              />
            </div>

            <BiggestFishForm
              v-if="!locked"
              v-model:fish-name="biggestFishName"
              v-model:weight="biggestFishWeight"
              :fishes="competition?.fishes ?? []"
              :best-by-name="biggestByName"
              :is-new="isNewBiggest"
              :disabled="saving"
            />

            <div v-if="!locked" class="d-flex flex-wrap ga-2">
              <v-btn
                type="submit"
                color="weighing"
                size="x-large"
                class="flex-grow-1"
                :loading="saving"
              >
                {{ $t("weighing-page.save-next") }}
                <kbd class="boat__kbd">Enter</kbd>
              </v-btn>
              <v-btn
                variant="outlined"
                size="x-large"
                :disabled="saving"
                @click="noCatch"
                >{{ $t("weighing-page.no-catch") }}</v-btn
              >
            </div>
            <div class="d-flex flex-wrap ga-2">
              <v-btn
                variant="outlined"
                prepend-icon="mdi-close"
                :disabled="saving"
                @click="clear"
                >{{ locked ? $t("close") : $t("cancel") }}</v-btn
              >
              <v-btn
                v-if="selectedBoat.returned && !locked"
                variant="outlined"
                color="error"
                prepend-icon="mdi-arrow-u-left-top"
                :disabled="saving"
                @click="backOnWater"
                >{{ $t("weighing-page.back-on-water") }}</v-btn
              >
            </div>
          </form>
        </template>
        <div v-else class="boat__empty">
          <v-icon icon="mdi-scale" size="48" color="weighing" />
          <h2 id="boat-title">{{ $t("weighing-page.pick-boat") }}</h2>
          <p class="fs-muted">{{ $t("weighing-page.pick-boat-help") }}</p>
          <p v-if="notification" class="text-signing font-weight-bold">
            {{ $t(notification) }}
          </p>
        </div>
      </section>

      <LiveStandings class="weighing__live" :rows="liveStandings" />
    </div>
  </div>
</template>

<script setup>
import { formatNumber } from "@/utils/format";
import { computed, nextTick } from "vue";
import { confirm } from "@/plugins/alerts";
import { t } from "@/i18n";
import { useRoute } from "vue-router";
import { useWeighting } from "@/composables/useWeighting";
import { useUnsavedChanges } from "@/composables/useUnsavedChanges";
import { crewText } from "@/utils/signees";
import { isFinal } from "@/utils/competitionStatus";
import { useLiveCompetition } from "@/composables/useLiveCompetition";
import SkeletonPanel from "../components/skeleton/SkeletonPanel.vue";
import WeighQueue from "../components/weighting/WeighQueue.vue";
import BiggestFishForm from "../components/weighting/BiggestFishForm.vue";
import FishWeightInput from "../components/weighting/FishWeightInput.vue";
import LiveStandings from "../components/weighting/LiveStandings.vue";
import { showToast as notify } from "@/composables/useToast";

defineOptions({ name: "Weighting" });
const route = useRoute();

const {
  competition,
  signees,
  loadingSite,
  saving,
  busy,
  notification,
  selectedBoat,
  hasUnsaved,
  weights,
  biggestFishName,
  biggestFishWeight,
  biggestByName,
  isNewBiggest,
  liveStandings,
  stillOnWater,
  returned,
  totalPoints,
  start,
  refresh,
  selectBoat,
  returnWithoutCatch,
  clear,
  saveCatch,
  restoreCatch,
  markAllReturned,
  weightCheck,
} = useWeighting();
const { confirmDiscard } = useUnsavedChanges(hasUnsaved);
// finished: the catches can only be looked at
const locked = computed(() => isFinal(competition.value));

const byNumber = (a, b) => Number(a.boat_number) - Number(b.boat_number);
const onWaterSorted = computed(() => [...stillOnWater.value].sort(byNumber));
const returnedSorted = computed(() => [...returned.value].sort(byNumber));
const boatMeta = computed(() =>
  [
    selectedBoat.value?.temp_captain_name,
    crewText(selectedBoat.value),
    selectedBoat.value?.locality,
    selectedBoat.value?.starting_place,
  ]
    .filter((v) => v && v !== "-")
    .join(" · "),
);

function focus(id) {
  nextTick(() => document.getElementById(id)?.focus());
}

/** Puts a boat on the scale, unless the user stays with an unsaved one. */
async function pick(boat, opened) {
  if (boat._id !== selectedBoat.value?._id) {
    if (!(await confirmDiscard())) return;
    selectBoat(boat);
  }
  opened?.();
  focus("first-weight");
}

// A saved boat's toast has "Undo": the boat goes back as it was. Without a
// connection it says that the weighing is waiting.
function savedToast(text, { boat, previous, queued }) {
  notify(queued ? "weighing-page.queued" : text, {
    params: { n: boat.boat_number },
    action: {
      text: "undo",
      onClick: async () => {
        if (await restoreCatch(boat, previous)) {
          notify("weighing-page.undone", { params: { n: boat.boat_number } });
        }
      },
    },
  });
}

/** A digit too many is easy to type: asks about unlikely weights. */
async function weightsAreRight() {
  const { problem, heavy } = weightCheck.value;
  if (problem) {
    notify(`errors.${problem}`);
    nextTick(() => document.querySelector("[aria-invalid=true]")?.focus());
    return false;
  }
  if (!heavy.length) return true;
  const list = heavy.map(({ name, grams, single }) =>
    t(single ? "weighing-page.heavy-fish" : "weighing-page.heavy-catch", {
      fish: name,
      grams: formatNumber(grams),
      kilos: formatNumber(grams / 1000),
    }),
  );
  return confirm(
    list.join(" "),
    t("weighing-page.heavy-title", heavy.length),
    "question",
    // Enter pressed twice must not save it
    { confirmButtonText: t("weighing-page.heavy-save"), focusCancel: true },
  ).catch(() => false);
}

// On failure the boat and its typed weights stay in the form (error toast)
async function saveAndNext() {
  if (!(await weightsAreRight())) return;
  const saved = await saveCatch();
  if (!saved) return;
  savedToast("weighing-page.saved-boat", saved);
  focus("weigh-number");
}

async function noCatch() {
  const saved = await returnWithoutCatch();
  if (!saved) return;
  savedToast("weighing-page.no-catch-saved", saved);
  focus("weigh-number");
}

async function backOnWater() {
  const ok = await confirm(
    t("weighing-page.back-on-water-confirm", {
      n: selectedBoat.value.boat_number,
    }),
    t("weighing-page.back-on-water"),
    "question",
  ).catch(() => false);
  if (!ok) return;
  const saved = await saveCatch({ reset: true });
  if (saved) {
    notify(
      saved.queued
        ? "weighing-page.queued"
        : "weighing-page.back-on-water-done",
      {
        params: { n: saved.boat.boat_number },
      },
    );
  }
}

async function allReturnedClicked() {
  const ok = await confirm(
    t("weighing-page.all-returned-confirm", { n: stillOnWater.value.length }),
    t("weighing-page.all-returned"),
    "question",
  ).catch(() => false);
  if (ok && (await markAllReturned())) notify("all-finished");
}

start(String(route.params.id));

// Other laptops weigh too: pick up their weighings
useLiveCompetition(competition, refresh, busy);
</script>

<style scoped>
.weighing {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  align-items: flex-start;
}
.weighing__queue {
  flex: 1 1 250px;
  min-width: 0;
}
.weighing__boat {
  flex: 2.4 1 520px;
  min-width: 0;
  overflow: hidden;
}
.weighing__live {
  flex: 1 1 260px;
  min-width: 0;
}
.boat__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 18px;
  padding: 22px 24px;
  background: rgb(var(--v-theme-weighing-soft));
}
.boat__tile {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 72px;
  height: 72px;
  border-radius: 16px;
  background: rgb(var(--v-theme-weighing));
  color: rgb(var(--v-theme-on-weighing));
  font-size: 36px;
}
.boat__who {
  display: flex;
  flex-direction: column;
  flex: 1 1 200px;
}
.boat__who h2 {
  margin: 0;
  font-size: 26px;
}
.boat__points {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}
.boat__total {
  font-size: 46px;
  line-height: 1.05;
}
.boat__body {
  padding: 8px 24px 24px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}
/* the columns of the labels and of every FishWeightInput row */
.boat__rows {
  container: weights / inline-size;
  --weight-columns: minmax(80px, 1.2fr) 92px minmax(206px, 2fr) 56px;
}
.boat__labels {
  display: grid;
  grid-template-columns: var(--weight-columns);
  gap: 12px;
  padding: 12px 0 8px;
  font-size: 14px;
  font-weight: 700;
}
@container weights (max-width: 469px) {
  .boat__labels {
    display: none;
  }
}
.boat__kbd {
  margin-left: 8px;
  padding: 2px 8px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.2);
  font: inherit;
  font-size: 12px;
}
.v-theme--dark .boat__kbd {
  background: rgba(var(--v-theme-on-weighing), 0.14);
}
.boat__empty {
  padding: 56px 32px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  text-align: center;
}
.boat__empty h2 {
  margin: 0;
  font-size: 24px;
}
</style>
