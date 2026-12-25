<template>
  <!-- Dark band on every competition page: which competition, its state,
       the countdown and the race-day steps in order. -->
  <header class="fs-comp-header" :aria-busy="!competition">
    <nav :aria-label="$t('shell.breadcrumb')" class="fs-comp-header__crumbs">
      <router-link to="/dashboard">{{ $t("shell.home") }}</router-link>
      <template v-if="competition?.isCupCompetition && competition.cup_id">
        <span aria-hidden="true">/</span>
        <router-link :to="cupPath(competition.cup_id)">{{
          competition.cup_name
        }}</router-link>
      </template>
      <span aria-hidden="true">/</span>
      <span v-if="competition">{{ competition.name }}</span>
      <SkeletonBar v-else on-dark width="140px" />
    </nav>

    <div class="fs-comp-header__row">
      <!-- still loading: the same lines and buttons as placeholders -->
      <div v-if="!competition" class="fs-comp-header__title">
        <div class="d-flex align-center flex-wrap ga-3">
          <SkeletonBar on-dark class="fs-comp-header__name" width="240px" />
          <SkeletonBar on-dark width="150px" height="28px" radius="999px" />
        </div>
        <span class="fs-comp-header__meta"
          ><SkeletonBar on-dark width="260px"
        /></span>
      </div>
      <div v-else class="fs-comp-header__title">
        <div class="d-flex align-center flex-wrap ga-3">
          <h1 class="fs-comp-header__name">{{ competition.name }}</h1>
          <span class="fs-comp-header__status">
            <span aria-hidden="true" class="fs-comp-header__dot"></span>
            {{ $t(status.label) }}
          </span>
          <span
            v-if="competition.isTest"
            class="fs-comp-header__status fs-comp-header__status--test"
          >
            <v-icon icon="mdi-flask-outline" size="16" />
            {{ $t("test-mark.chip") }}
          </span>
        </div>
        <span class="fs-comp-header__meta">{{ meta }}</span>
      </div>
      <!-- the countdown only while there is something to count down; the
           status chip already says when it is over -->
      <SkeletonBar
        v-if="!competition && expectClock"
        on-dark
        width="93px"
        height="58px"
      />
      <div v-else-if="clock?.text" class="fs-comp-header__clock">
        <span class="fs-display fs-num fs-comp-header__time">{{
          clock.text
        }}</span>
        <span class="fs-comp-header__clock-label">{{
          $t(clock.labelKey)
        }}</span>
      </div>
      <!-- page buttons (teleported from the page) and the publish menu -->
      <div v-if="!competition" class="fs-comp-header__actions">
        <SkeletonBar
          v-for="(width, i) in buttonWidths"
          :key="i"
          on-dark
          height="36px"
          :width="width"
        />
      </div>
      <div v-else class="fs-comp-header__actions">
        <div :id="ACTIONS_ID" class="fs-comp-header__page-actions"></div>
        <v-btn
          :to="{ name: 'BigScreen', params: { id: competition._id } }"
          target="_blank"
          variant="flat"
          class="fs-comp-header__btn"
          prepend-icon="mdi-television"
          :title="$t('screen.open-help')"
          :aria-label="$t('screen.open')"
          ><span class="fs-comp-header__btn-text">{{
            $t("screen.open")
          }}</span></v-btn
        >
        <PublishMenu
          v-if="isOrganizer(competition)"
          :competition="competition"
        />
      </div>
    </div>

    <nav
      ref="tabsNav"
      :aria-label="$t('shell.steps')"
      class="fs-comp-header__tabs"
    >
      <router-link
        v-for="tab in tabs"
        :key="tab.to"
        :to="tab.to"
        class="fs-comp-header__tab"
        :class="{
          'fs-comp-header__tab--active': tab.active,
          'fs-comp-header__tab--push': tab.push,
        }"
        :aria-current="tab.active ? 'page' : undefined"
      >
        <span
          v-if="tab.badge"
          aria-hidden="true"
          class="fs-comp-header__badge"
          :class="tab.badgeClass"
          >{{ tab.badge }}</span
        >
        <v-icon v-if="tab.icon" :icon="tab.icon" size="18" />
        <span>{{ tab.label }}</span>
        <span
          v-if="tab.count"
          class="fs-comp-header__count"
          :class="tab.countClass"
          >{{ tab.count }}</span
        >
      </router-link>
    </nav>
  </header>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, toRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { useDisplay } from "vuetify";
import { useCompetitionClock } from "@/composables/useCompetitionClock";
import { useSkeletonCount } from "@/composables/useSkeletonCount";
import { competitionStatus } from "@/utils/competitionStatus";
import { isOrganizer } from "@/utils/roles";
import { competitionPath, cupPath } from "@/utils/routes";
import { HEADER_ACTIONS_ID as ACTIONS_ID } from "./headerActions";
import SkeletonBar from "../skeleton/SkeletonBar.vue";
import PublishMenu from "./PublishMenu.vue";

const props = defineProps({
  // from the address
  id: { type: String, required: true },
  // loaded by CompetitionLayout (the store's copy), null while loading
  competition: { type: Object, default: null },
});
const route = useRoute();
const { t, locale } = useI18n();
const { smAndDown } = useDisplay();

const competition = toRef(props, "competition");
const { now, clock } = useCompetitionClock(competition);

// is there usually a countdown? (its placeholder can move the buttons)
const expectClock = useSkeletonCount(
  "header-clock",
  () => (competition.value ? Number(!!clock.value?.text) : null),
  { fallback: 0, min: 0 },
);

const status = computed(() =>
  competition.value ? competitionStatus(competition.value, now.value) : null,
);

// placeholders for the page's own buttons, the big screen and publishing
const buttonWidths = computed(() => [
  ...({
    Overview: ["200px"],
    Results: ["235px", "48px"],
    CompSettings: ["170px"],
  }[route.name] || []),
  smAndDown.value ? "46px" : "123px",
  "142px",
]);

const meta = computed(() => {
  const c = competition.value;
  const start = new Date(c.start_date);
  const end = new Date(c.end_date);
  const lang = locale.value === "fi" ? "fi-FI" : "en-GB";
  const time = (d) =>
    d.toLocaleTimeString(lang, { hour: "numeric", minute: "2-digit" });
  const day = start.toLocaleDateString(lang, {
    weekday: "short",
    day: "numeric",
    month: "numeric",
  });
  return [
    c.locality,
    `${day} ${time(start)}–${time(end)}`,
    c.isCupCompetition ? c.cup_name : null,
  ]
    .filter(Boolean)
    .join(" · ");
});

const signees = computed(() =>
  Array.isArray(competition.value?.signees) ? competition.value.signees : null,
);
const onWater = computed(
  () => signees.value?.filter((s) => !s.returned).length ?? 0,
);
const signingDone = computed(() =>
  ["weighing", "all-returned", "finished"].includes(status.value?.key),
);

const tabs = computed(() =>
  [
    { page: "overview", label: t("steps.overview") },
    {
      page: "signing",
      label: t("steps.signing"),
      badge: signingDone.value ? "✓" : "1",
      badgeClass: "bg-signing",
      count: signees.value ? String(signees.value.length) : "",
      countClass: "fs-comp-header__count--plain",
    },
    {
      page: "weighing",
      label: t("steps.weighing"),
      badge: "2",
      badgeClass: "bg-weighing",
      count:
        signees.value && onWater.value
          ? t("steps.on-water", { n: onWater.value })
          : "",
      countClass: "bg-weighing",
    },
    {
      page: "results",
      label: t("steps.results"),
      badge: "3",
      badgeClass: "fs-comp-header__badge--ring",
    },
    // not for weighers
    (!competition.value || isOrganizer(competition.value)) && {
      page: "settings",
      label: t("steps.settings"),
      icon: "mdi-tune-variant",
      push: true,
    },
  ]
    .filter(Boolean)
    .map((tab) => {
      const to = competitionPath(props.id, tab.page);
      return { ...tab, to, active: route.path === to };
    }),
);

// On phones the tabs are one row that scrolls sideways: show the open one
const tabsNav = ref(null);
async function showActiveTab() {
  await nextTick();
  const nav = tabsNav.value;
  const tab = nav?.querySelector("[aria-current]");
  if (!tab) return;
  nav.scrollLeft = tab.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2;
}
onMounted(showActiveTab);
// the boat counts widen the tabs when the competition has loaded
watch(() => [route.path, !competition.value], showActiveTab);
</script>

<style scoped>
.fs-comp-header {
  background: rgb(var(--v-theme-lake));
  color: #ffffff;
  padding: 18px 40px 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.fs-comp-header__crumbs {
  display: flex;
  gap: 6px;
  font-size: 14px;
  color: #a9becb;
}
.fs-comp-header__crumbs a {
  color: #c3d5e0;
  text-decoration: none;
}
.fs-comp-header__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
}
.fs-comp-header__title {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1 1 320px;
}
.fs-comp-header__name {
  margin: 0;
  font-size: 32px;
  line-height: 1.15;
}
.fs-comp-header__status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 999px;
  background: #f2c46d;
  color: #3b2604;
  font-size: 13px;
  font-weight: 700;
}
.fs-comp-header__status--test {
  background: #ffffff;
  color: #14304a;
}
.fs-comp-header__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #3b2604;
}
.fs-comp-header__meta {
  color: #c3d5e0;
  font-size: 14px;
}
.fs-comp-header__clock {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}
.fs-comp-header__time {
  font-size: 40px;
  font-weight: 700;
  line-height: 1;
}
.fs-comp-header__clock-label {
  font-size: 13px;
  color: #c3d5e0;
}
.fs-comp-header__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.fs-comp-header__page-actions {
  display: contents;
}
.fs-comp-header__page-actions :deep(.v-btn--variant-outlined),
.fs-comp-header__page-actions :deep(.v-btn--variant-text) {
  color: #ffffff;
}
.fs-comp-header__tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: flex-end;
}
.fs-comp-header__tab {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  height: 46px;
  padding: 0 16px;
  border-radius: 12px 12px 0 0;
  color: #d3e0e8;
  font-weight: 600;
  text-decoration: none;
}
.fs-comp-header__tab:hover {
  background: rgba(255, 255, 255, 0.08);
}
/* the open step: the page's own colour and an amber bar on top, so it
   stands out in the dark theme too */
.fs-comp-header__tab--active,
.fs-comp-header__tab--active:hover {
  height: 52px;
  padding: 0 20px;
  background: rgb(var(--v-theme-background));
  color: rgb(var(--v-theme-on-background));
  font-weight: 700;
  box-shadow: inset 0 3px 0 0 #f2c46d;
}
.fs-comp-header__btn {
  background: rgba(255, 255, 255, 0.14) !important;
  color: #ffffff !important;
}
.fs-comp-header__tab--push {
  margin-left: auto;
}
.fs-comp-header__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  font-size: 13px;
  font-weight: 700;
  box-sizing: border-box;
}
.fs-comp-header__badge--ring {
  border: 2px solid #f2c46d;
  color: #f2c46d;
}
.fs-comp-header__tab--active .fs-comp-header__badge--ring {
  border-color: rgb(var(--v-theme-results));
  color: rgb(var(--v-theme-results));
}
.fs-comp-header__count {
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 13px;
}
.fs-comp-header__count--plain {
  background: #1f4a63;
  color: #d3e0e8;
}
.fs-comp-header__tab--active .fs-comp-header__count--plain {
  background: rgb(var(--v-theme-signing-soft));
  color: rgb(var(--v-theme-on-background));
}

/* phones: a low header, so the page itself starts on the first screen
   (the menu has the links of the breadcrumb) */
@media (max-width: 700px) {
  .fs-comp-header {
    padding: 12px 16px 0;
    gap: 10px;
  }
  .fs-comp-header__crumbs {
    display: none;
  }
  .fs-comp-header__row {
    gap: 10px;
  }
  .fs-comp-header__title {
    flex-basis: 100%;
  }
  .fs-comp-header__name {
    font-size: 22px;
  }
  .fs-comp-header__clock {
    flex-direction: row;
    align-items: baseline;
    gap: 8px;
    margin-right: auto;
  }
  .fs-comp-header__time {
    font-size: 24px;
  }
  .fs-comp-header__btn-text {
    display: none;
  }
  .fs-comp-header__btn {
    min-width: 0;
  }
  .fs-comp-header__btn :deep(.v-btn__prepend) {
    margin-inline: 0;
  }
  .fs-comp-header__tabs {
    position: relative;
    flex-wrap: nowrap;
    margin: 0 -16px;
    padding: 0 16px;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .fs-comp-header__tab,
  .fs-comp-header__tab--active,
  .fs-comp-header__tab--active:hover {
    flex: none;
    gap: 6px;
    height: 44px;
    padding: 0 12px;
  }
}
</style>
