<template>
  <!-- Pick the boat to weigh: search by number or name, or click one on the water -->
  <section aria-labelledby="queue-title" class="fs-panel queue">
    <form class="d-flex flex-column ga-2" @submit.prevent="submitSearch">
      <label for="weigh-number" class="font-weight-bold">{{
        $t("weighing-page.search-boat")
      }}</label>
      <input
        id="weigh-number"
        v-model="typed"
        autocomplete="off"
        enterkeyhint="go"
        :placeholder="$t('weighing-page.number-or-name')"
        class="queue__input fs-display fs-num"
      />
      <span v-if="problem" role="alert" class="text-error text-body-small">{{
        $t(problem)
      }}</span>
      <span v-else-if="typed" class="fs-muted text-body-small">{{
        $t("weighing-page.filtered", { n: shownOnWater.length })
      }}</span>
    </form>

    <div class="d-flex align-center justify-space-between">
      <h2 id="queue-title">{{ $t("comp-overview.still-on-water") }}</h2>
      <span class="queue__count fs-num">{{ onWater.length }}</span>
    </div>
    <div class="queue__list">
      <button
        v-for="boat in shownOnWater"
        :key="boat._id"
        type="button"
        class="queue__boat"
        :class="{ 'queue__boat--active': boat._id === selectedId }"
        @click="open(boat)"
      >
        <span class="queue__badge fs-num">{{ boat.boat_number }}</span>
        <span class="queue__names">
          <span>{{ boat.captain_name }}</span>
          <span v-if="others(boat)" class="queue__temp">{{
            others(boat)
          }}</span>
        </span>
      </button>
      <p v-if="!onWater.length" class="fs-muted">{{ $t("all-finished") }}</p>
      <p v-else-if="!shownOnWater.length" class="fs-muted">
        {{ $t("weighing-page.no-match") }}
      </p>
    </div>
    <v-btn
      v-if="onWater.length && !locked"
      variant="outlined"
      :loading="saving"
      @click="emit('all-returned')"
      >{{ $t("weighing-page.all-returned") }}</v-btn
    >

    <button
      type="button"
      class="queue__toggle"
      :aria-expanded="returnedOpen"
      @click="showReturned = !showReturned"
    >
      {{ $t("weighing-page.weighed", { n: returned.length }) }}
      <v-icon
        :icon="returnedOpen ? 'mdi-chevron-up' : 'mdi-chevron-down'"
        size="18"
      />
    </button>
    <div v-if="returnedOpen" class="queue__list">
      <button
        v-for="boat in shownReturned"
        :key="boat._id"
        type="button"
        class="queue__boat"
        :class="{ 'queue__boat--active': boat._id === selectedId }"
        @click="open(boat)"
      >
        <span class="queue__badge queue__badge--done fs-num">{{
          boat.boat_number
        }}</span>
        <span class="queue__names">
          <span>{{ boat.captain_name }}</span>
          <span v-if="others(boat)" class="queue__temp">{{
            others(boat)
          }}</span>
        </span>
      </button>
    </div>
  </section>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import {
  boatToOpen,
  crewFound,
  filterBoats,
  tempCaptain,
} from "@/utils/weighing";

const props = defineProps({
  onWater: { type: Array, default: () => [] },
  returned: { type: Array, default: () => [] },
  selectedId: { type: String, default: null },
  saving: Boolean,
  // the competition is finished
  locked: Boolean,
});
const emit = defineEmits(["select", "all-returned"]);

const SEVERAL = "weighing-page.several-found";

const typed = ref("");
const problem = ref(""); // translation key: why Enter opened nothing
const showReturned = ref(false);

// the lists narrow down as the number or name is typed
const shownOnWater = computed(() => filterBoats(props.onWater, typed.value));
const shownReturned = computed(() => filterBoats(props.returned, typed.value));
// boats already weighed are shown too when a search finds only them, or
// when Enter left the user to pick from all the matches
const returnedOpen = computed(
  () =>
    showReturned.value ||
    problem.value === SEVERAL ||
    (!!typed.value.trim() &&
      !shownOnWater.value.length &&
      !!shownReturned.value.length),
);
// under the captain: the replacement, and the crew member who was searched
const others = (boat) =>
  [tempCaptain(boat), crewFound(boat, typed.value)].filter(Boolean).join(" · ");
watch(typed, () => (problem.value = ""));

// The search is emptied once the boat is open, so the next one starts
// clean. It stays if the user went back to an unsaved boat.
function open(boat) {
  emit("select", boat, () => (typed.value = ""));
}

function submitSearch() {
  if (!typed.value.trim()) return;
  const { boat, several } = boatToOpen(
    [...props.onWater, ...props.returned],
    typed.value,
  );
  if (boat) return open(boat);
  problem.value = several ? SEVERAL : "weighing-page.not-found";
}
</script>

<style scoped>
.queue {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.queue h2 {
  margin: 0;
  font-size: 18px;
}
.queue__input {
  width: 100%;
  height: 56px;
  box-sizing: border-box;
  padding: 0 16px;
  border: 2px solid rgb(var(--v-theme-weighing));
  border-radius: 12px;
  background: rgb(var(--v-theme-surface));
  color: inherit;
  font-size: 24px;
  font-weight: 700;
}
.queue__input::placeholder {
  font-size: 18px;
}
.queue__input:focus {
  outline: 3px solid rgba(var(--v-theme-weighing), 0.35);
}
.queue__count {
  padding: 2px 12px;
  border-radius: 999px;
  background: rgb(var(--v-theme-weighing));
  color: rgb(var(--v-theme-on-weighing));
  font-weight: 700;
}
.queue__list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.queue__boat {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 50px;
  padding: 6px 10px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 12px;
  background: rgb(var(--v-theme-surface));
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.queue__boat:hover {
  border-color: rgb(var(--v-theme-weighing));
}
.queue__boat--active {
  border: 0;
  background: rgb(var(--v-theme-weighing));
  color: rgb(var(--v-theme-on-weighing));
  font-weight: 700;
}
.queue__names {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.queue__temp {
  font-size: 13px;
  font-weight: 400;
  opacity: 0.75;
}
.v-theme--dark .queue__boat--active .queue__temp {
  opacity: 1;
}
.queue__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 38px;
  height: 32px;
  border-radius: 9px;
  background: rgb(var(--v-theme-weighing-soft));
  color: rgb(var(--v-theme-on-surface));
  font-weight: 700;
}
.queue__boat--active .queue__badge {
  background: #ffffff;
  color: #13344a;
}
.queue__badge--done {
  background: rgb(var(--v-theme-signing-soft));
}
.queue__toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 0 0;
  border: 0;
  background: transparent;
  color: rgb(var(--v-theme-primary));
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
</style>
