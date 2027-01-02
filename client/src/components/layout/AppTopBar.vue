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
      <v-btn
        v-if="mdAndUp"
        to="/public-records"
        variant="text"
        prepend-icon="mdi-star-circle-outline"
        >{{ $t("shell.public-records") }}</v-btn
      >
    </template>
    <!-- signed in these are in the menu -->
    <div v-if="!loggedIn" class="fs-topbar__actions">
      <PreferenceButtons />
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
import { useDisplay } from "vuetify";
import FishLogo from "./FishLogo.vue";
import PreferenceButtons from "./PreferenceButtons.vue";

defineProps({ loggedIn: Boolean });
const emit = defineEmits(["menu"]);
const { smAndUp, mdAndUp } = useDisplay();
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
.fs-topbar__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-inline: 8px 12px;
}
</style>
