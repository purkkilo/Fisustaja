<template>
  <!-- Top bar: public pages when logged out (in a menu on phones), and the
       sidebar's button for the logged in -->
  <v-app-bar color="sidebar" theme="dark" flat height="64">
    <v-app-bar-nav-icon
      v-if="loggedIn"
      :aria-label="$t('shell.menu')"
      @click="emit('menu')"
    />
    <v-menu v-else-if="!mdAndUp" location="bottom start" offset="4">
      <template #activator="{ props: activator }">
        <v-app-bar-nav-icon v-bind="activator" :aria-label="$t('shell.menu')" />
      </template>
      <v-sheet
        color="sidebar"
        theme="dark"
        rounded="lg"
        class="fs-topbar__menu"
      >
        <!-- links, not list items: see AppSidebar -->
        <v-list nav bg-color="sidebar" role="group">
          <v-list-item
            v-for="page in pages"
            :key="page.to"
            :to="page.to"
            :prepend-icon="page.icon"
            :title="page.title"
            rounded="lg"
          />
        </v-list>
        <!-- no room for these in a phone's bar -->
        <div v-if="!smAndUp" class="fs-topbar__prefs">
          <PreferenceButtons />
        </div>
      </v-sheet>
    </v-menu>
    <router-link
      :to="loggedIn ? '/dashboard' : '/'"
      class="fs-topbar__brand"
      :class="{ 'ml-4': !loggedIn && mdAndUp }"
    >
      <FishLogo :size="30" />
      <span class="fs-display">Fisustaja</span>
    </router-link>
    <v-spacer />
    <template v-if="!loggedIn && mdAndUp">
      <v-btn
        v-for="page in pages"
        :key="page.to"
        :to="page.to"
        variant="text"
        :prepend-icon="page.icon"
        >{{ page.title }}</v-btn
      >
    </template>
    <!-- signed in these are in the menu -->
    <div v-if="!loggedIn" class="fs-topbar__actions">
      <PreferenceButtons v-if="smAndUp" />
      <v-btn
        to="/login"
        color="amber"
        variant="flat"
        height="40"
        class="px-3 px-sm-4"
        :prepend-icon="smAndUp ? 'mdi-login' : undefined"
        >{{ $t("nav.login") }}</v-btn
      >
    </div>
  </v-app-bar>
</template>

<script setup>
import { computed } from "vue";
import { useDisplay } from "vuetify";
import { useI18n } from "vue-i18n";
import FishLogo from "./FishLogo.vue";
import PreferenceButtons from "./PreferenceButtons.vue";

defineProps({ loggedIn: Boolean });
const emit = defineEmits(["menu"]);
const { smAndUp, mdAndUp } = useDisplay();
const { t } = useI18n();

const pages = computed(() => [
  {
    to: "/public-results",
    icon: "mdi-earth",
    title: t("shell.public-comps"),
  },
  {
    to: "/public-cups",
    icon: "mdi-medal-outline",
    title: t("shell.public-cups"),
  },
  {
    to: "/public-names",
    icon: "mdi-account-search-outline",
    title: t("shell.public-names"),
  },
  {
    to: "/public-records",
    icon: "mdi-star-circle-outline",
    title: t("shell.public-records"),
  },
]);
</script>

<style scoped>
.fs-topbar__brand {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #ffffff;
  text-decoration: none;
  font-size: 20px;
}
.fs-topbar__menu {
  min-width: 240px;
}
.fs-topbar__prefs {
  display: flex;
  gap: 8px;
  padding: 4px 16px 16px;
}
.fs-topbar__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-inline: 8px 12px;
}
</style>
