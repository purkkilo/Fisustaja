<template>
  <!-- /dashboard: today's competition first, then all competitions and cups -->
  <div class="fs-page dash">
    <header class="dash__head">
      <div class="dash__greeting">
        <span class="fs-muted">{{ todayText }}</span>
        <h1>{{ greeting }}</h1>
      </div>
      <v-text-field
        v-model="search"
        :label="$t('dashboard.search')"
        prepend-inner-icon="mdi-magnify"
        density="comfortable"
        hide-details
        clearable
        class="dash__search"
      />
      <v-btn
        to="/register-comp"
        color="signing"
        size="large"
        prepend-icon="mdi-plus"
        >{{ $t("dashboard.new-competition") }}</v-btn
      >
    </header>

    <v-alert v-if="error" type="error" variant="tonal">{{ $t(error) }}</v-alert>

    <TodaySkeleton v-if="firstLoad" :today="!!expected.today" />
    <TodayCard
      v-else-if="today"
      :competition="today"
      :signees="todaySignees"
      :loading="loading"
    />
    <section v-else class="fs-panel dash__empty">
      <div>
        <span class="fs-eyebrow text-signing">{{ $t("dashboard.today") }}</span>
        <h2>{{ $t("dashboard.no-today") }}</h2>
        <span v-if="upcoming" class="fs-muted">
          {{ $t("dashboard.next") }}: <strong>{{ upcoming.name }}</strong
          >,
          {{ formatDate(upcoming.start_date) }}
        </span>
      </div>
      <v-btn
        v-if="upcoming"
        color="weighing"
        variant="outlined"
        :to="competitionPath(upcoming._id)"
        >{{ $t("dashboard.open") }}</v-btn
      >
    </section>

    <div class="dash__grid">
      <CompetitionsTable
        class="dash__comps"
        :competitions="competitions"
        :search="search || ''"
        :loading="loading"
        :skeleton-rows="expected.competitions"
        @open="openCompetition"
      />

      <section aria-labelledby="cups-title" class="dash__cups">
        <div class="d-flex align-center justify-space-between ga-3">
          <h2 id="cups-title">{{ $t("dashboard.cups") }}</h2>
          <v-btn
            variant="text"
            color="signing"
            prepend-icon="mdi-plus"
            @click="cupDialog = true"
            >{{ $t("dashboard.new-cup") }}</v-btn
          >
        </div>
        <template v-if="firstLoad">
          <SkeletonBar
            v-for="n in expected.cups"
            :key="n"
            height="122px"
            radius="16px"
          />
        </template>
        <CupCard
          v-for="cup in cups"
          :key="cup._id"
          :cup="cup"
          :progress="cupProgress[cup._id]"
        />
        <p v-if="!loading && !cups.length" class="fs-muted">
          {{ $t("dashboard.no-cups") }}
        </p>
      </section>
    </div>

    <CreateCupDialog v-model="cupDialog" :saving="savingCup" @save="saveCup" />
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useMainStore } from "@/store";
import { useDashboard } from "@/composables/useDashboard";
import SkeletonBar from "../components/skeleton/SkeletonBar.vue";
import TodaySkeleton from "../components/skeleton/TodaySkeleton.vue";
import TodayCard from "../components/dashboard/TodayCard.vue";
import CompetitionsTable from "../components/dashboard/CompetitionsTable.vue";
import CupCard from "../components/dashboard/CupCard.vue";
import CreateCupDialog from "../components/dashboard/CreateCupDialog.vue";
import { useSkeletonCount } from "@/composables/useSkeletonCount";
import { toast } from "@/composables/useToast";
import { competitionPath } from "@/utils/routes";

defineOptions({ name: "Dashboard" });
const store = useMainStore();
const { t, locale } = useI18n();

const {
  loading,
  savingCup,
  error,
  competitions,
  cups,
  today,
  upcoming,
  todaySignees,
  cupProgress,
  load,
  openCompetition,
  createCup,
} = useDashboard();

const loaded = ref(false);
// today's boats come after the lists: those are shown right away
const firstLoad = computed(
  () => loading.value && !competitions.value.length && !cups.value.length,
);
const whenLoaded = (count) => () => (loaded.value ? count() : null);
const expected = {
  today: useSkeletonCount(
    "today",
    whenLoaded(() => (today.value ? 1 : 0)),
    { fallback: 0, min: 0 },
  ),
  competitions: useSkeletonCount(
    "competitions",
    whenLoaded(() => competitions.value.length),
    { max: 8 },
  ),
  cups: useSkeletonCount(
    "cups",
    whenLoaded(() => cups.value.length),
    { fallback: 1, max: 8 },
  ),
};

const search = ref("");
const cupDialog = ref(false);

const lang = computed(() => (locale.value === "fi" ? "fi-FI" : "en-GB"));
const formatDate = (d) => new Date(d).toLocaleDateString(lang.value);
const todayText = computed(() =>
  new Date().toLocaleDateString(lang.value, {
    weekday: "long",
    day: "numeric",
    month: "numeric",
    year: "numeric",
  }),
);
const greeting = computed(() => {
  const hour = new Date().getHours();
  const key =
    hour < 10
      ? "dashboard.greeting-morning"
      : hour < 18
        ? "dashboard.greeting-day"
        : "dashboard.greeting-evening";
  const first = (store.user?.name || "").split(/\s+/)[0];
  return first ? `${t(key)}, ${first}` : t(key);
});

async function saveCup(form) {
  const created = await createCup(form);
  if (!created) return;
  cupDialog.value = false;
  toast.success("dashboard.cup-created");
}

onMounted(async () => {
  // the dashboard is "outside" any competition or cup
  store.refreshCompetition(null);
  store.refreshCup(null);
  await load();
  loaded.value = !error.value;
});
</script>

<style scoped>
.dash {
  max-width: 1240px;
}
.dash__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
}
.dash__greeting {
  display: flex;
  flex-direction: column;
  flex: 1 1 260px;
}
.dash__greeting span::first-letter {
  text-transform: uppercase;
}
.dash__greeting h1 {
  margin: 0;
  font-size: 30px;
}
.dash__search {
  flex: 0 1 320px;
  min-width: 220px;
}
.dash__empty {
  padding: 28px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  border-radius: 20px;
}
.dash__empty h2 {
  margin: 4px 0;
  font-size: 28px;
}
.dash__grid {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  align-items: flex-start;
}
.dash__comps {
  flex: 2 1 560px;
  min-width: 0;
}
.dash__cups {
  flex: 1 1 300px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.dash__cups h2 {
  margin: 0;
  font-size: 22px;
}
</style>
