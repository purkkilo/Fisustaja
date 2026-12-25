<template>
  <!-- Under the competition's header: weighings that haven't reached the
       server, and ones that need a decision -->
  <div v-if="own.length" class="unsent" role="status">
    <div v-if="waiting.length" class="unsent__row">
      <v-icon icon="mdi-cloud-off-outline" />
      <div class="unsent__text">
        <strong>{{
          $t(
            "weighing-page.waiting-title",
            { n: waiting.length },
            waiting.length,
          )
        }}</strong>
        <span>{{
          $t("weighing-page.waiting-text", {
            boats: waiting.map((i) => i.boat_number).join(", "),
          })
        }}</span>
      </div>
      <v-btn variant="outlined" :loading="sending" @click="flush">{{
        $t("weighing-page.retry")
      }}</v-btn>
    </div>

    <!-- finished before these got through -->
    <div v-if="locked.length" class="unsent__row">
      <v-icon icon="mdi-lock-outline" />
      <div class="unsent__text">
        <strong>{{
          $t("lock.waiting-title", { n: locked.length }, locked.length)
        }}</strong>
        <span>{{
          $t("lock.waiting-text", {
            boats: locked.map((i) => i.boat_number).join(", "),
          })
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
      <v-icon icon="mdi-alert-outline" />
      <div class="unsent__text">
        <strong>{{
          $t(`weighing-page.${item.state}-title`, { n: item.boat_number })
        }}</strong>
        <span>{{
          $t(`weighing-page.${item.state}-text`, {
            mine: pointsOf(item.weighing),
            theirs: pointsOf(item.theirs),
          })
        }}</span>
      </div>
      <template v-if="item.state === 'conflict'">
        <v-btn variant="outlined" @click="useMine(item)">{{
          $t("weighing-page.use-mine")
        }}</v-btn>
        <v-btn variant="outlined" @click="discard(item)">{{
          $t("weighing-page.use-theirs")
        }}</v-btn>
      </template>
      <v-btn v-else variant="outlined" @click="discard(item)">{{
        $t("weighing-page.discard")
      }}</v-btn>
    </div>
  </div>
</template>

<script setup>
import { computed, watch } from "vue";
import { t } from "@/i18n";
import { formatNumber } from "@/utils/format";
import { catchPoints } from "@/utils/weighing";
import { useWeighingOutbox } from "@/composables/useWeighingOutbox";
import { useCompetitionPublishing } from "@/composables/useCompetitionPublishing";
import { isFinal } from "@/utils/competitionStatus";
import { isOrganizer } from "@/utils/roles";

const props = defineProps({
  competition: { type: Object, required: true },
});
const { items, sending, flush, useMine, sendLocked, discard } =
  useWeighingOutbox();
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

// opened, here or on another laptop
watch(
  () => !isFinal(props.competition) && props.competition._id,
  (id) => id && sendLocked(id),
  { immediate: true },
);
async function openAndSend() {
  if (await setFinished(false)) sendLocked(props.competition._id);
}

const pointsOf = (weighing) =>
  weighing?.returned === false
    ? t("weighing-page.on-water")
    : t("results-page.points-value", {
        n: formatNumber(
          catchPoints(weighing?.fishes, props.competition.fishes),
        ),
      });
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
}
@media (max-width: 959px) {
  .unsent__row {
    padding: 14px 16px;
  }
}
</style>
