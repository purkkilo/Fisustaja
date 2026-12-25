<template>
  <!-- Public or private competition; opens the publish menu -->
  <v-chip
    size="small"
    variant="tonal"
    :color="item.isPublic ? 'signing' : undefined"
    :prepend-icon="item.isPublic ? 'mdi-earth' : 'mdi-lock-outline'"
    :to="to"
    :title="$t('publish-menu.change')"
    >{{
      item.isPublic ? $t("dashboard.public") : $t("dashboard.private")
    }}</v-chip
  >
</template>

<script setup>
defineProps({
  item: { type: Object, required: true },
  to: { type: [String, Object], required: true },
});
</script>
