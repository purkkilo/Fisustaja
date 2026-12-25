<template>
  <!-- A competition or cup made for trying the app out (isTest) -->
  <v-chip
    size="small"
    variant="tonal"
    color="results"
    prepend-icon="mdi-flask-outline"
    :title="$t('test-mark.not-public')"
    >{{ $t("test-mark.chip") }}</v-chip
  >
</template>
