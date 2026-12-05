<template>
  <v-app id="app">
    <AppSidebar
      v-if="store.logged_in && !bare"
      v-model="drawer"
      :rail="inCompetition"
    />
    <AppTopBar
      v-if="!bare && (!store.logged_in || !mdAndUp)"
      :logged-in="store.logged_in"
      @menu="drawer = !drawer"
    />

    <v-main>
      <router-view />
      <footer v-if="!bare" class="fs-footer">
        2018–{{ new Date().getFullYear() }} © Jori Kosonen
      </footer>
    </v-main>
    <AppToast />
  </v-app>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { useDisplay, useTheme } from "vuetify";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { useMainStore } from "@/store";
import AppSidebar from "./components/layout/AppSidebar.vue";
import AppTopBar from "./components/layout/AppTopBar.vue";
import AppToast from "./components/AppToast.vue";

defineOptions({ name: "App" });
const store = useMainStore();
const route = useRoute();
const { locale } = useI18n();
const theme = useTheme();
const { mdAndUp } = useDisplay();

const drawer = ref(mdAndUp.value);

// competition pages (router meta) get the competition header and a narrow sidebar
const inCompetition = computed(() => !!route.meta.competition);
// full-page views (the big screen) get no sidebar, top bar or footer
const bare = computed(() => !!route.meta.bare);

watch(
  () => store.isDark,
  (isDark) => theme.change(isDark ? "dark" : "light"),
  { immediate: true },
);

const preferences = JSON.parse(localStorage.getItem("preferences") || "null");
if (!preferences) {
  localStorage.setItem(
    "preferences",
    JSON.stringify({ isDark: false, lang: locale.value }),
  );
} else {
  store.isDark = !!preferences.isDark;
  if (preferences.lang) locale.value = preferences.lang;
}
</script>

<style>
.fs-footer {
  padding: 24px 16px 32px;
  text-align: center;
  font-size: 13px;
  color: rgb(var(--v-theme-muted));
}
</style>
