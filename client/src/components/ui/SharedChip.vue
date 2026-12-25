<template>
  <!-- Someone else's competition or cup that is shared with the user -->
  <v-chip
    size="small"
    variant="tonal"
    prepend-icon="mdi-account-multiple-outline"
    :title="$t(`people.${item.role}`)"
    >{{ $t("people.shared") }}</v-chip
  >
</template>

<script setup>
defineProps({
  // with the user's `role` in it
  item: { type: Object, required: true },
});
</script>
