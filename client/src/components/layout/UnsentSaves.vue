<template>
  <!-- Under the competition's header: signed boats and weighings that haven't
       reached the server, and ones that need a decision -->
  <div v-if="own.length" class="unsent" role="status">
    <div v-if="waiting.length" class="unsent__row">
      <v-icon icon="mdi-cloud-off-outline" />
      <div class="unsent__text">
        <strong>{{
          $t("unsent.waiting-title", { what: countText(waiting) })
        }}</strong>
        <span>{{
          $t("unsent.waiting-text", { boats: boatNumbers(waiting) })
        }}</span>
      </div>
      <v-btn variant="outlined" :loading="sending" @click="flush">{{
        $t("unsent.retry")
      }}</v-btn>
    </div>

    <!-- finished before these got through -->
    <div v-if="locked.length" class="unsent__row">
      <v-icon icon="mdi-lock-outline" />
      <div class="unsent__text">
        <strong>{{
          $t("unsent.locked-title", { what: countText(locked) })
        }}</strong>
        <span>{{
          $t("unsent.locked-text", { boats: boatNumbers(locked) })
        }}</span>
      </div>
      <v-btn
        v-if="isOrganizer(competition)"
        variant="outlined"
        prepend-icon="mdi-lock-open-variant-outline"
        :loading="updating || sending"
        @click="openAndSend"
        >{{ $t("lock.open") }}</v-btn
      >
    </div>

    <div v-for="item in problems" :key="item.id" class="unsent__row">
      <v-icon icon="mdi-alert-outline" class="align-self-start" />
      <div class="unsent__text">
        <strong>{{
          $t(`unsent.${item.kind}-${item.state}-title`, {
            n: item.boat_number,
            name: item.details?.captain_name,
          })
        }}</strong>
        <span>{{
          $t(`unsent.${item.kind}-${item.state}-text`, {
            mine: item.weighing && pointsOf(item.weighing),
          })
        }}</span>
        <TwoSides v-if="item.theirs" :rows="sidesOf(item)" class="mt-3">
          <template #mine>
            <v-btn
              v-if="item.state === 'conflict'"
              variant="outlined"
              @click="useMine(item)"
              >{{ $t("unsent.use-mine") }}</v-btn
            >
            <div v-else class="d-flex flex-wrap ga-2">
              <v-btn variant="outlined" @click="useNumber(item, nextNumber)">{{
                $t("signing-page.use-number", { n: nextNumber })
              }}</v-btn>
              <v-btn variant="outlined" @click="discard(item)">{{
                $t("unsent.discard")
              }}</v-btn>
            </div>
          </template>
          <template v-if="item.state === 'conflict'" #theirs>
            <v-btn variant="outlined" @click="discard(item)">{{
              $t("unsent.use-theirs")
            }}</v-btn>
          </template>
        </TwoSides>
      </div>
      <v-btn v-if="!item.theirs" variant="outlined" @click="discard(item)">{{
        $t("unsent.discard")
      }}</v-btn>
    </div>
  </div>
</template>

<script setup>
import { computed, watch } from "vue";
import { t } from "@/i18n";
import { formatNumber } from "@/utils/format";
import { catchPoints, changedWeights } from "@/utils/weighing";
import { changedDetails, nextBoatNumber } from "@/utils/signees";
import TwoSides from "./TwoSides.vue";
import { useOutbox } from "@/composables/useOutbox";
import { useCompetitionPublishing } from "@/composables/useCompetitionPublishing";
import { isFinal } from "@/utils/competitionStatus";
import { isOrganizer } from "@/utils/roles";

const props = defineProps({
  competition: { type: Object, required: true },
});
const { items, sending, flush, useMine, useNumber, sendLocked, discard } =
  useOutbox();
const { updating, setFinished } = useCompetitionPublishing();

const own = computed(() =>
  items.value
    .filter((i) => i.competition_id === props.competition._id)
    .sort((a, b) => a.boat_number - b.boat_number),
);
const waiting = computed(() => own.value.filter((i) => i.state === "waiting"));
const locked = computed(() => own.value.filter((i) => i.state === "locked"));
const problems = computed(() =>
  own.value.filter((i) => !["waiting", "locked"].includes(i.state)),
);
// free here and among the boats still waiting
const nextNumber = computed(() =>
  nextBoatNumber([...(props.competition.signees ?? []), ...own.value]),
);

// opened, here or on another laptop
watch(
  () => !isFinal(props.competition) && props.competition._id,
  (id) => id && sendLocked(id),
  { immediate: true },
);
async function openAndSend() {
  if (await setFinished(false)) sendLocked(props.competition._id);
}

/** "2 signed boats and 1 weighing" */
function countText(list) {
  const texts = ["signing", "weighing"]
    .map((kind) => [kind, list.filter((i) => i.kind === kind).length])
    .filter(([, n]) => n)
    .map(([kind, n]) => t(`unsent.${kind}s`, { n }, n));
  const [a, b] = texts;
  return b ? t("unsent.and", { a, b }) : a;
}
const boatNumbers = (list) =>
  [...new Set(list.map((i) => i.boat_number))].join(", ");

const pointsOf = (weighing) =>
  weighing?.returned === false
    ? t("weighing-page.on-water")
    : t("results-page.points-value", {
        n: formatNumber(
          catchPoints(weighing?.fishes, props.competition.fishes),
        ),
      });

const DETAIL_TITLES = {
  boat_number: "boat-number",
  captain_name: "captain-name",
  temp_captain_name: "temp-captain-name",
  crew: "crew",
  locality: "locality-team",
  starting_place: "starting-place",
  team: "team",
};

/** The rows of the two cards: what differs, and whose boats they are. */
function sidesOf({ kind, state, details, weighing, theirs }) {
  if (kind === "weighing") {
    const onWater = [weighing, theirs].some((w) => w.returned === false);
    return [
      ...(onWater
        ? []
        : changedWeights(weighing.fishes, theirs.fishes, props.competition)
      ).map(({ name, grams }) => ({
        title: name,
        values: grams.map((n) => `${formatNumber(n)} g`),
      })),
      { title: t("points"), values: [weighing, theirs].map(pointsOf) },
    ];
  }
  const rows = changedDetails(details, theirs).map(([key, ...values]) => ({
    title: t(DETAIL_TITLES[key]),
    values: values.map((v) => (v === "-" ? t("unsent.none") : v)),
  }));
  // two boats with the same number: may be the same captain
  if (state === "taken" && details.captain_name === theirs.captain_name) {
    rows.unshift({
      title: t("captain-name"),
      values: [details.captain_name, theirs.captain_name],
    });
  }
  return rows;
}
</script>

<style scoped>
.unsent {
  display: flex;
  flex-direction: column;
  gap: 1px;
  background: rgba(var(--v-border-color), var(--v-border-opacity));
}
.unsent__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 16px;
  padding: 14px 40px;
  background: rgb(var(--v-theme-results-soft));
}
.unsent__text {
  display: flex;
  flex-direction: column;
  flex: 1 1 260px;
  min-width: 0;
}
@media (max-width: 959px) {
  .unsent__row {
    padding: 14px 16px;
  }
}
</style>
