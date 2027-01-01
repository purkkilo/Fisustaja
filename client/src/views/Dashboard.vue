<template>
  <!-- /dashboard: today's competition first, then all competitions and cups -->
  <div class="fs-page dash">
    <header class="dash__head">
      <div class="dash__greeting">
        <span class="fs-muted">{{ todayText }}</span>
        <h1>{{ greeting }}</h1>
      </div>
      <v-btn
        to="/register-comp"
        color="signing"
        size="large"
        prepend-icon="mdi-plus"
        >{{ $t("dashboard.new-competition") }}</v-btn
      >
    </header>

    <KeptCopyBar v-if="keptAt" :at="keptAt" text="offline.dashboard" boxed />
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
          {{ $t("dashboard.next") }}: <strong>{{ upcoming.name }}</strong>,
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
        :loading="loading"
        :skeleton-rows="expected.competitions"
        @open="openCompetition"
      />

      <CupList
        v-model:open="allCups"
        class="dash__cups"
        :cups="cups"
        :progress="cupProgress"
        :loading="loading"
        :skeletons="firstLoad ? expected.cups : 0"
        @create="cupDialog = true"
      />
    </div>

    <CreateCupDialog v-model="cupDialog" :saving="savingCup" @save="saveCup" />
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useMainStore } from "@/store";
import { useDashboard } from "@/composables/useDashboard";
import TodaySkeleton from "../components/skeleton/TodaySkeleton.vue";
import KeptCopyBar from "../components/layout/KeptCopyBar.vue";
import TodayCard from "../components/dashboard/TodayCard.vue";
import CompetitionsTable from "../components/dashboard/CompetitionsTable.vue";
import CupList from "../components/dashboard/CupList.vue";
import CreateCupDialog from "../components/dashboard/CreateCupDialog.vue";
import { useSkeletonCount } from "@/composables/useSkeletonCount";
import { useReconnect } from "@/composables/useReconnect";
import { toast } from "@/composables/useToast";
import { CUPS_AT_FIRST } from "@/utils/competition";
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
  keptAt,
  cupProgress,
  load,
  reconnect,
  openCompetition,
  createCup,
} = useDashboard();

useReconnect(reconnect, () => !!keptAt.value);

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
    { fallback: 1, max: CUPS_AT_FIRST },
  ),
};

const allCups = ref(false);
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
  // a cup of an earlier year would land among the hidden ones
  const place = cups.value.findIndex((cup) => cup._id === created._id);
  if (place >= CUPS_AT_FIRST) allCups.value = true;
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
}
</style>
