<template>
  <!-- Public or private competition (or a test, which is always private);
       opens the publish menu for those who may publish -->
  <TestChip v-if="item.isTest" :to="to" />
  <v-chip
    v-else
    size="small"
    variant="tonal"
    :color="item.isPublic ? 'signing' : undefined"
    :prepend-icon="item.isPublic ? 'mdi-earth' : 'mdi-lock-outline'"
    :to="to"
    :title="to && $t('publish-menu.change')"
    >{{
      item.isPublic ? $t("dashboard.public") : $t("dashboard.private")
    }}</v-chip
  >
</template>

<script setup>
import TestChip from "../ui/TestChip.vue";

defineProps({
  item: { type: Object, required: true },
  to: { type: [String, Object], default: undefined },
});
</script>
