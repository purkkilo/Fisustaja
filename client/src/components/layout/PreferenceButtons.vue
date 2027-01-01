<template>
  <!-- Language and theme, two buttons of the same size on a dark bar -->
  <v-btn
    variant="outlined"
    class="pref-btn"
    :aria-label="`${locale.toUpperCase()}: ${$t('shell.language')}`"
    @click="toggleLocale"
    >{{ locale.toUpperCase() }}</v-btn
  >
  <v-btn
    variant="outlined"
    class="pref-btn"
    :aria-label="isDark ? $t('shell.theme-light') : $t('shell.theme-dark')"
    @click="toggleDark"
  >
    <v-icon
      :icon="isDark ? 'mdi-weather-sunny' : 'mdi-weather-night'"
      size="20"
    />
  </v-btn>
</template>

<script setup>
import { usePreferences } from "@/composables/usePreferences";

const { locale, isDark, toggleLocale, toggleDark } = usePreferences();
</script>

<style scoped>
.v-btn.pref-btn {
  flex: none;
  width: 40px;
  min-width: 40px;
  height: 40px;
  padding: 0;
  font-size: 14px;
}
</style>
