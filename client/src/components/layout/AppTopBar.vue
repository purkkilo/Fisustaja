<template>
  <!-- Top bar: public pages when logged out, and the menu button on phones -->
  <v-app-bar color="sidebar" theme="dark" flat height="64">
    <v-app-bar-nav-icon
      v-if="loggedIn"
      :aria-label="$t('shell.menu')"
      @click="emit('menu')"
    />
    <router-link
      :to="loggedIn ? '/dashboard' : '/'"
      class="fs-topbar__brand"
      :class="{ 'ml-3 ml-sm-4': !loggedIn }"
    >
      <FishLogo :size="30" />
      <span class="fs-display">Fisustaja</span>
    </router-link>
    <v-spacer />
    <template v-if="!loggedIn">
      <v-btn
        v-if="smAndUp"
        to="/public-results"
        variant="text"
        prepend-icon="mdi-earth"
        >{{ $t("shell.public-comps") }}</v-btn
      >
      <v-btn
        v-if="smAndUp"
        to="/public-cups"
        variant="text"
        prepend-icon="mdi-medal-outline"
        >{{ $t("shell.public-cups") }}</v-btn
      >
      <v-btn
        v-if="mdAndUp"
        to="/public-names"
        variant="text"
        prepend-icon="mdi-account-search-outline"
        >{{ $t("shell.public-names") }}</v-btn
      >
    </template>
    <v-btn
      variant="outlined"
      size="small"
      class="mx-1 mx-sm-2 fs-topbar__lang"
      :aria-label="`${locale.toUpperCase()}: ${$t('shell.language')}`"
      @click="toggleLocale"
      >{{ locale.toUpperCase() }}</v-btn
    >
    <!-- signed in it is in the menu -->
    <v-btn
      v-if="!loggedIn"
      variant="outlined"
      size="small"
      class="mr-1 mr-sm-2"
      :icon="isDark ? 'mdi-weather-sunny' : 'mdi-weather-night'"
      :aria-label="isDark ? $t('shell.theme-light') : $t('shell.theme-dark')"
      @click="toggleDark"
    />
    <v-btn
      v-if="!loggedIn"
      to="/login"
      color="amber"
      variant="flat"
      class="mr-2 mr-sm-3 px-3 px-sm-4"
      :prepend-icon="smAndUp ? 'mdi-login' : undefined"
      >{{ $t("nav.login") }}</v-btn
    >
  </v-app-bar>
</template>

<script setup>
import { useDisplay } from "vuetify";
import { usePreferences } from "@/composables/usePreferences";
import FishLogo from "./FishLogo.vue";

defineProps({ loggedIn: Boolean });
const emit = defineEmits(["menu"]);
const { smAndUp, mdAndUp } = useDisplay();
const { locale, isDark, toggleLocale, toggleDark } = usePreferences();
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
.fs-topbar__lang {
  min-width: 40px;
  padding-inline: 10px;
}
</style>
