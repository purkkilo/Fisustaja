<template>
  <!-- One sidebar for the whole app. Inside a competition it shrinks to
       icons (rail) and expands on hover; on phones it is a drawer. -->
  <v-navigation-drawer
    v-model="open"
    :rail="railed"
    :expand-on-hover="railed"
    :permanent="mdAndUp"
    :temporary="!mdAndUp"
    color="sidebar"
    width="264"
    rail-width="76"
    class="fs-sidebar"
    theme="dark"
    :aria-label="$t('shell.menu')"
  >
    <router-link
      to="/dashboard"
      class="fs-sidebar__brand"
      :aria-label="`Fisustaja, ${$t('shell.home')}`"
    >
      <FishLogo :size="34" />
      <span class="fs-display fs-sidebar__text">Fisustaja</span>
    </router-link>

    <!-- links, not list items: Vuetify's own role would promise a list -->
    <v-list nav density="comfortable" class="fs-sidebar__list" role="group">
      <template v-for="section in sections" :key="section.key">
        <v-list-subheader
          v-if="section.heading"
          class="fs-eyebrow fs-sidebar__text"
          >{{ section.heading }}</v-list-subheader
        >
        <v-list-item
          v-for="item in section.items"
          :key="item.key"
          :prepend-icon="item.icon"
          :title="item.title"
          :subtitle="item.subtitle"
          :to="item.to"
          :active="item.active"
          active-class="fs-sidebar__active"
          rounded="lg"
          @click="item.onClick && item.onClick()"
        />
      </template>
    </v-list>

    <template #append>
      <router-link to="/profile" class="fs-sidebar__user">
        <UserAvatar :name="store.user?.name" />
        <span class="fs-sidebar__text fs-sidebar__who">
          <span class="font-weight-bold">{{ store.user?.name }}</span>
          <span class="fs-sidebar__role">{{ role }}</span>
        </span>
        <v-icon
          icon="mdi-chevron-right"
          size="22"
          class="fs-sidebar__text fs-sidebar__chevron"
        />
        <!-- where it leads; in the narrow bar this is its whole name -->
        <span class="d-sr-only">{{ $t("profile.title") }}</span>
      </router-link>
      <!-- logging out is here too: the weighing computer is shared -->
      <div class="fs-sidebar__actions fs-sidebar__text">
        <PreferenceButtons />
        <v-btn
          variant="outlined"
          height="40"
          class="fs-sidebar__logout"
          prepend-icon="mdi-logout"
          @click="logout"
          >{{ $t("shell.logout") }}</v-btn
        >
      </div>
    </template>
  </v-navigation-drawer>
</template>

<script setup>
import { computed, watch } from "vue";
import { useDisplay } from "vuetify";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { useMainStore } from "@/store";
import { useLogout } from "@/composables/useLogout";
import UserAvatar from "../account/UserAvatar.vue";
import FishLogo from "./FishLogo.vue";
import PreferenceButtons from "./PreferenceButtons.vue";
import { competitionPath, cupPath } from "@/utils/routes";

const open = defineModel({ type: Boolean, default: true });
const props = defineProps({
  // shrink to icons (inside a competition)
  rail: Boolean,
});

const store = useMainStore();
const route = useRoute();
const { t } = useI18n();
const { mdAndUp } = useDisplay();
const logout = useLogout();

const railed = computed(() => props.rail && mdAndUp.value);

// a drawer on phones, always open on laptops
watch(mdAndUp, (wide) => (open.value = wide), { immediate: true });

const role = computed(() =>
  store.isAdmin ? t("shell.admin-role") : t("shell.user-role"),
);

const sections = computed(() => {
  const competition = store.competition;
  const cupName = competition?.isCupCompetition
    ? competition.cup_name
    : store.cup?.name;
  const cupId = competition?.isCupCompetition
    ? competition.cup_id
    : store.cup?._id;
  const work = [
    {
      key: "home",
      icon: "mdi-home-outline",
      title: t("shell.home"),
      to: "/dashboard",
    },
  ];
  if (competition?.name) {
    work.push({
      key: "competition",
      icon: "mdi-flag-outline",
      title: competition.name,
      subtitle: t("shell.current-competition"),
      to: competitionPath(competition._id),
      active: !!route.meta.competition,
    });
  }
  if (cupName) {
    work.push({
      key: "cup",
      icon: "mdi-trophy-outline",
      title: cupName,
      subtitle: t("shell.current-cup"),
      to: cupPath(cupId),
      active: route.path === cupPath(cupId),
    });
  }
  work.push({
    key: "new",
    icon: "mdi-plus-circle-outline",
    title: t("shell.new-competition"),
    to: "/register-comp",
  });

  const list = [
    { key: "work", items: work },
    {
      key: "public",
      heading: t("shell.public"),
      items: [
        {
          key: "public-comps",
          icon: "mdi-earth",
          title: t("shell.public-comps"),
          to: "/public-results",
        },
        {
          key: "public-cups",
          icon: "mdi-medal-outline",
          title: t("shell.public-cups"),
          to: "/public-cups",
        },
        {
          key: "public-names",
          icon: "mdi-account-search-outline",
          title: t("shell.public-names"),
          to: "/public-names",
        },
        {
          key: "public-records",
          icon: "mdi-star-circle-outline",
          title: t("shell.public-records"),
          to: "/public-records",
        },
      ],
    },
  ];
  if (store.isAdmin) {
    list.push({
      key: "admin",
      heading: t("shell.admin"),
      items: [
        {
          key: "admin",
          icon: "mdi-shield-crown-outline",
          title: t("shell.admin"),
          to: "/admin",
        },
        {
          key: "register",
          icon: "mdi-account-plus-outline",
          title: t("shell.register-user"),
          to: "/register",
        },
      ],
    });
  }
  return list;
});
</script>

<style scoped>
.fs-sidebar__brand {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 22px 21px 18px;
  color: #ffffff;
  text-decoration: none;
  font-size: 21px;
  white-space: nowrap;
}
.fs-sidebar__list :deep(.v-list-item) {
  color: #d3e0e8;
  min-height: 46px;
}
.fs-sidebar__list :deep(.v-list-item-subtitle) {
  color: #a9becb;
  opacity: 1;
}
.fs-sidebar__list :deep(.fs-sidebar__active) {
  background: #ffffff;
  color: #0f2a3c;
  font-weight: 700;
}
.fs-sidebar__list :deep(.fs-sidebar__active .v-list-item__overlay) {
  opacity: 0;
}
.fs-sidebar__list :deep(.fs-sidebar__active .v-list-item-subtitle) {
  color: #2c4a5e;
}
.fs-sidebar__list :deep(.v-list-subheader) {
  color: #9fb4c1;
  margin-top: 12px;
}
.fs-sidebar__user {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 12px 8px;
  padding: 10px;
  border-radius: 12px;
  background: #183b52;
  color: #ffffff;
  text-decoration: none;
  white-space: nowrap;
}
.fs-sidebar__user:hover {
  background: #21495f;
}
.fs-sidebar__user.router-link-active {
  box-shadow: inset 0 0 0 2px #ffffff;
}
.fs-sidebar__user:focus-visible {
  outline: 3px solid #5aa7d6;
  outline-offset: 2px;
}
.fs-sidebar__who {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}
.fs-sidebar__who > span {
  overflow: hidden;
  text-overflow: ellipsis;
}
.fs-sidebar__chevron {
  color: #a9becb;
}
.fs-sidebar__role {
  font-size: 13px;
  color: #a9becb;
}
.fs-sidebar__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px 16px;
}
.fs-sidebar__logout {
  flex: 1;
  min-width: 0;
  padding-inline: 8px;
  font-size: 14px;
}
/* collapsed rail: icons only */
.v-navigation-drawer--rail:not(.v-navigation-drawer--is-hovering)
  .fs-sidebar__text {
  display: none;
}
.v-navigation-drawer--rail:not(.v-navigation-drawer--is-hovering)
  .fs-sidebar__user {
  background: transparent;
  padding: 10px 7px;
}
</style>
