<template>
  <v-app id="app" :class="{ 'app--opening': opening }">
    <!-- for the keyboard: shows up on the first Tab -->
    <a
      v-if="ready && !bare"
      href="#content"
      class="fs-skip"
      @click.prevent="focusContent"
      >{{ $t("shell.skip") }}</a
    >
    <AppSidebar
      v-if="ready && store.logged_in && !bare"
      v-model="drawer"
      :rail="inCompetition"
    />
    <AppTopBar
      v-if="ready && !bare && (!store.logged_in || !mdAndUp)"
      :logged-in="store.logged_in"
      @menu="drawer = !drawer"
    />

    <v-main id="content" ref="content" tabindex="-1">
      <v-progress-linear
        v-if="!ready"
        indeterminate
        color="primary"
        :aria-label="$t('loading')"
      />
      <router-view />
      <footer v-if="ready && !bare" class="fs-footer">
        2018–{{ new Date().getFullYear() }} © Jori Kosonen
      </footer>
    </v-main>
    <AppToast />
    <!-- the name of a newly opened page, for screen readers -->
    <span class="d-sr-only" role="status">{{ opened }}</span>
  </v-app>
</template>

<script setup>
import { computed, nextTick, ref, watch } from "vue";
import { useDisplay, useTheme } from "vuetify";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { useMainStore } from "@/store";
import { useWeighingOutbox } from "@/composables/useWeighingOutbox";
import { useDocumentTitle } from "@/composables/usePageTitle";
import AppSidebar from "./components/layout/AppSidebar.vue";
import AppTopBar from "./components/layout/AppTopBar.vue";
import AppToast from "./components/AppToast.vue";

defineOptions({ name: "App" });
const store = useMainStore();
const route = useRoute();
const { locale, t } = useI18n();
const theme = useTheme();
const { mdAndUp } = useDisplay();

const drawer = ref(mdAndUp.value);

// The sidebar or the top bar? Known only after the login check, and shown
// together with the first page.
const ready = ref(false);
// the sidebar slides when it is opened, not when the app starts
const opening = ref(true);
useRouter()
  .isReady()
  .finally(() => {
    ready.value = true;
    setTimeout(() => (opening.value = false), 500);
  });

// competition pages (router meta) get the competition header and a narrow sidebar
const inCompetition = computed(() => !!route.meta.competition);
// full-page views (the big screen) get no sidebar, top bar or footer
const bare = computed(() => !!route.meta.bare);

useDocumentTitle((name) => {
  // a competition's pages need both: "Punnitus · Kesäkisa"
  const alone = name && !route.meta.competition;
  return route.meta.title && !alone ? t(route.meta.title) : "";
});

// Opening a page moves the cursor to it, unless it is already there (a field
// that takes it, or the steps of a competition), and tells its name.
const content = ref(null);
const opened = ref("");
const focusContent = () => content.value?.$el.focus({ preventScroll: true });
useRouter().afterEach(async (to, from, failure) => {
  if (failure || !from.matched.length || to.path === from.path) return;
  await nextTick();
  if (!content.value?.$el.contains(document.activeElement)) focusContent();
  opened.value = document.title;
});

// which language a screen reader reads in
watch(locale, (lang) => (document.documentElement.lang = lang), {
  immediate: true,
});

// weighings that waited for the connection are sent whatever page is open
const { setUser } = useWeighingOutbox();
watch(() => store.user?._id ?? null, setUser, { immediate: true });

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
.app--opening .v-main,
.app--opening .v-navigation-drawer,
.app--opening .v-app-bar {
  transition: none !important;
}
.fs-skip {
  position: fixed;
  top: 8px;
  left: 8px;
  z-index: 3000;
  padding: 10px 16px;
  border-radius: 8px;
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  font-weight: 700;
}
.fs-skip:not(:focus) {
  transform: translateY(-200%);
}
/* gets the cursor when a page opens; it isn't something to press */
.v-main:focus {
  outline: none;
}
/* a short page keeps the footer at the bottom of the window */
.v-main {
  display: flex;
  flex-direction: column;
}
.fs-footer {
  margin-top: auto;
  padding: 24px 16px 32px;
  text-align: center;
  font-size: 13px;
  color: rgb(var(--v-theme-muted));
}
</style>
