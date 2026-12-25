<template>
  <!-- /public-names?name=…: the public results of everyone with the name.
       People are only known by name, so nobody is said to be the same. -->
  <div class="fs-page names">
    <PageHead
      :title="$t('shell.public-names')"
      :eyebrow="$t('shell.public')"
      :subtitle="$t('names-page.lead')"
      tone="results"
    >
      <template v-if="name" #actions>
        <ShareLinkButton :to="nameRoute(name, own)" :title="heading" />
      </template>
    </PageHead>

    <v-text-field
      v-model="text"
      :label="$t('names-page.label')"
      :hint="$t('names-page.hint')"
      persistent-hint
      prepend-inner-icon="mdi-magnify"
      maxlength="60"
      autocomplete="off"
      clearable
      :autofocus="!name"
      class="names__search"
      @keyup.enter="searchNow"
    />

    <v-alert v-if="failed" type="error" variant="tonal">{{
      $t("errors.load-failed")
    }}</v-alert>

    <section v-else-if="name" aria-live="polite" class="names__results">
      <h2 class="names__title">{{ heading }}</h2>

      <div v-if="showStats" ref="statsBox" class="names__stats">
        <NameStats :rows="pickedRows" :name="name" />
      </div>
      <div v-else-if="loading || rows.length" class="names__tiles">
        <StatTile
          tone="results"
          icon="mdi-flag-checkered"
          :label="$t('names-page.competitions')"
          :value="summary.competitions"
          :loading="loading"
        />
        <StatTile
          tone="weighing"
          icon="mdi-podium"
          :label="$t('names-page.best')"
          :value="summary.best ? `${summary.best}.` : '–'"
          :loading="loading"
        />
        <StatTile
          tone="signing"
          icon="mdi-trophy-outline"
          :label="$t('names-page.wins')"
          :value="summary.wins"
          :loading="loading"
        />
      </div>

      <div v-if="places.length > 1 && !loading" class="names__places">
        <span id="names-places" class="fs-muted">{{
          $t("names-page.places")
        }}</span>
        <v-chip-group
          v-model="place"
          aria-labelledby="names-places"
          selected-class="names__chip--on"
          column
        >
          <v-chip
            v-for="p in places"
            :key="p.name"
            :value="p.name"
            variant="outlined"
            >{{ p.name }} ({{ p.count }})</v-chip
          >
        </v-chip-group>
      </div>

      <div v-if="!loading && rows.length" class="names__pick">
        <span class="fs-muted names__pick-help">{{
          $t("names-page.pick-help")
        }}</span>
        <v-btn
          v-if="!allPicked"
          variant="outlined"
          prepend-icon="mdi-checkbox-multiple-marked-outline"
          @click="pickAll"
          >{{ $t("names-page.pick-all", { n: rows.length }) }}</v-btn
        >
        <v-btn
          v-if="picked.length"
          variant="text"
          prepend-icon="mdi-close"
          @click="picked = []"
          >{{ $t("names-page.pick-none") }}</v-btn
        >
        <v-btn
          color="results"
          :prepend-icon="showStats ? 'mdi-chevron-up' : 'mdi-chart-bar'"
          :disabled="!picked.length"
          :aria-expanded="showStats"
          @click="toggleStats"
          >{{
            showStats
              ? $t("names-page.hide-stats")
              : $t("names-page.show-stats", { n: picked.length })
          }}</v-btn
        >
      </div>

      <div class="fs-panel names__panel">
        <SkeletonRows v-if="loading" :rows="5" :row-height="64" />
        <p v-else-if="!rows.length" class="fs-muted pa-6">
          {{ $t("names-page.none") }}
        </p>
        <v-data-table
          v-else
          v-model="picked"
          show-select
          select-strategy="filtered"
          :headers="headers"
          :items="rows"
          item-value="_id"
          :items-per-page="25"
          :hide-default-footer="rows.length <= 25"
          density="comfortable"
          class="names__table"
        >
          <template #[`item.data-table-select`]="{ item, props }">
            <v-checkbox-btn
              v-bind="props"
              color="results"
              :aria-label="
                $t('names-page.pick-one', {
                  name: `${item.competition.name} ${formatDate(item)}`,
                })
              "
            />
          </template>
          <template #[`item.competition`]="{ item }">
            <div class="py-2">
              <router-link
                :to="{
                  name: 'PublicResults',
                  params: { id: item.competition._id },
                }"
                class="names__link"
                >{{ item.competition.name }}</router-link
              >
              <div class="fs-muted text-body-small">
                {{ about(item) }}
              </div>
              <div v-if="narrow" class="text-body-small">
                {{ item.captain_name }},
                {{ $t("results-page.boat", { n: item.boat_number }) }} ·
                {{ item.locality }}
              </div>
              <div v-if="narrow && mate(item)" class="text-body-small">
                {{ $t("temp-captain-name") }}: {{ mate(item) }}
              </div>
            </div>
          </template>
          <template #[`item.start_date`]="{ item }">
            <span class="fs-num">{{ formatDate(item) }}</span>
          </template>
          <template #[`item.boat_number`]="{ item }">
            <span class="fs-num fs-muted">{{ item.boat_number }}</span>
          </template>
          <template #[`item.captain_name`]="{ item }">
            <div class="py-2">
              <span class="font-weight-bold">{{ item.captain_name }}</span>
              <div v-if="mate(item)" class="text-body-small">
                {{ $t("temp-captain-name") }}: {{ mate(item) }}
              </div>
              <div class="fs-muted text-body-small">{{ item.locality }}</div>
            </div>
          </template>
          <template #[`item.placement`]="{ item }">
            <span v-if="item.placement" class="names__place">
              <PlacementBadge :placement="item.placement" />
              <span class="fs-num fs-muted">/ {{ item.boats }}</span>
            </span>
            <span v-else class="fs-muted">{{
              item.competition.status === "weighing"
                ? $t("public-page.on-water")
                : "–"
            }}</span>
            <div
              v-if="item.placement && item.competition.status !== 'final'"
              class="fs-muted text-body-small"
            >
              {{ $t("names-page.provisional") }}
            </div>
            <div v-if="narrow" class="font-weight-bold fs-num">
              {{ $t("results-page.points-value", { n: points(item) }) }}
            </div>
          </template>
          <template #[`item.total_points`]="{ item }">
            <span class="font-weight-bold fs-num">{{ points(item) }}</span>
          </template>
        </v-data-table>
      </div>

      <p v-if="!loading && rows.length" class="fs-muted text-body-medium">
        <template v-if="total > found.length">{{
          $t("names-page.too-many", { n: found.length, total })
        }}</template>
        {{ $t("names-page.same-name") }}
      </p>
    </section>
  </div>
</template>

<script setup>
import { formatNumber } from "@/utils/format";
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  ref,
  watch,
} from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { useDisplay } from "vuetify";
import ResultService from "@/services/ResultService";
import PlacementBadge from "@/components/results/PlacementBadge.vue";
import SkeletonRows from "@/components/skeleton/SkeletonRows.vue";
import PageHead from "@/components/ui/PageHead.vue";
import ShareLinkButton from "@/components/ui/ShareLinkButton.vue";
import StatTile from "@/components/ui/StatTile.vue";
import { usePageTitle } from "@/composables/usePageTitle";
import {
  fromPlace,
  nameRoute,
  placesOf,
  searchable,
  summaryOf,
} from "@/utils/nameSearch";
import { decodeIds, encodeIds } from "@/utils/nameStats";

// brings chart.js with it: loaded when opened
const NameStats = defineAsyncComponent(
  () => import("@/components/public/NameStats.vue"),
);

defineOptions({ name: "PublicNames" });
const { t, locale } = useI18n();
const { smAndDown: narrow } = useDisplay();
const route = useRoute();
const router = useRouter();

// the address holds the name searched for, so the page can be shared
const name = computed(() => {
  const value = String(route.query.name ?? "").trim();
  return searchable(value) ? value : "";
});
const text = ref(String(route.query.name ?? ""));
const found = ref([]);
const total = ref(0);
const place = ref(null);
const loading = ref(false);
const failed = ref(false);

const heading = computed(() => t("names-page.results", { name: name.value }));
usePageTitle(() => (name.value ? heading.value : t("shell.public-names")));

const places = computed(() => placesOf(found.value));
const rows = computed(() =>
  found.value.filter((r) => fromPlace(r, place.value)),
);
const summary = computed(() => summaryOf(rows.value));

// The results the visitor picked as their own (ids), also those hidden by
// the choice of place. They are in the address too, to share the statistics.
const picked = ref([]);
const statsOpen = ref(false);
const statsBox = ref(null);
const own = computed(() => encodeIds(picked.value));
const pickedRows = computed(() => {
  const ids = new Set(picked.value);
  return found.value.filter((r) => ids.has(r._id));
});
const allPicked = computed(() =>
  rows.value.every((r) => picked.value.includes(r._id)),
);
const showStats = computed(() => statsOpen.value && picked.value.length > 0);

function pickAll() {
  picked.value = [
    ...new Set([...picked.value, ...rows.value.map((r) => r._id)]),
  ];
}
async function toggleStats() {
  statsOpen.value = !showStats.value;
  await nextTick();
  statsBox.value?.scrollIntoView({ behavior: "smooth", block: "start" });
}
/** Picks what the address says; a shared link opens the statistics. */
function pickFromAddress() {
  const ids = new Set(decodeIds(route.query.own));
  picked.value = found.value.map((r) => r._id).filter((id) => ids.has(id));
  if (picked.value.length) statsOpen.value = true;
}

const headers = computed(() => {
  const competition = {
    key: "competition",
    title: t("names-page.competition"),
    value: (r) => r.competition.name,
  };
  const placement = { key: "placement", title: t("placement") };
  // phones: the points are under the placement
  if (narrow.value) return [competition, placement];
  return [
    competition,
    {
      key: "start_date",
      title: t("dashboard.col-date"),
      value: (r) => new Date(r.competition.start_date).getTime(),
    },
    { key: "boat_number", title: t("boat-number-short") },
    { key: "captain_name", title: t("captain-name") },
    placement,
    { key: "total_points", title: t("points"), align: "end" },
  ];
});

const formatDate = (r) =>
  new Date(r.competition.start_date).toLocaleDateString(
    locale.value === "fi" ? "fi-FI" : "en-GB",
  );
const points = (r) => formatNumber(r.total_points);
const about = (r) =>
  [
    narrow.value && formatDate(r),
    r.competition.locality,
    r.competition.cup_name,
  ]
    .filter(Boolean)
    .join(" · ");
// "-" is saved when a boat has none
const mate = (r) =>
  r.temp_captain_name && r.temp_captain_name !== "-" ? r.temp_captain_name : "";

let latest = 0;
async function load() {
  const mine = ++latest;
  loading.value = !!name.value;
  failed.value = false;
  place.value = null;
  found.value = [];
  total.value = 0;
  picked.value = [];
  statsOpen.value = false;
  if (!name.value) return;
  try {
    const answer = await ResultService.byName(name.value);
    if (mine !== latest) return; // a newer search is on its way
    found.value = answer.results;
    total.value = answer.total;
    pickFromAddress();
  } catch (error) {
    if (mine !== latest) return;
    failed.value = true;
    console.error(error.message);
  } finally {
    if (mine === latest) loading.value = false;
  }
}

// search when the typing pauses
let timer = null;
function searchNow() {
  clearTimeout(timer);
  const value = (text.value ?? "").trim();
  if (value !== String(route.query.name ?? "")) {
    router.replace(nameRoute(value));
  }
}
watch(text, () => {
  clearTimeout(timer);
  timer = setTimeout(searchNow, 400);
});
onBeforeUnmount(() => clearTimeout(timer));

watch(name, load, { immediate: true });
watch(own, (value) => {
  if (loading.value || !name.value) return;
  if (value !== (route.query.own ?? "")) {
    router.replace(nameRoute(route.query.name, value));
  }
});
// a link or the back button changed the address
watch(
  () => route.query.name,
  (value) => {
    if (route.name !== "PublicNames") return;
    if ((text.value ?? "").trim() !== String(value ?? "")) {
      text.value = String(value ?? "");
    }
  },
);
</script>

<style scoped>
.names {
  max-width: 1120px;
  margin: 0 auto;
}
.names__search {
  max-width: 560px;
}
.names__results {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.names__title {
  margin: 0;
  font-size: 22px;
  overflow-wrap: anywhere;
}
.names__tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 12px;
}
/* phones: the three next to each other */
@media (max-width: 599px) {
  .names__tiles {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }
  .names__tiles :deep(.stat-tile) {
    justify-content: space-between;
    padding: 12px;
  }
  .names__tiles :deep(.stat-tile__label) {
    padding-right: 0;
    font-size: 13px;
  }
  .names__tiles :deep(.stat-tile__label .v-icon) {
    display: none;
  }
}
.names__stats {
  scroll-margin-top: 84px; /* the top bar */
}
.names__pick {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.names__pick-help {
  flex: 1 1 260px;
}
.names__places {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
}
.names__chip--on {
  background: rgb(var(--v-theme-results));
  color: rgb(var(--v-theme-on-results));
}
.names__panel {
  overflow: hidden;
}
.names__table :deep(:is(th, td)) {
  padding-inline: 10px;
}
/* the tick boxes */
.names__table :deep(:is(th, td):first-child) {
  width: 52px;
  padding: 0 0 0 10px;
}
.names__table :deep(:is(th, td):last-child) {
  padding-right: 20px;
}
.names__link {
  font-weight: 700;
  color: inherit;
  text-underline-offset: 3px;
}
.names__place {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}
</style>
