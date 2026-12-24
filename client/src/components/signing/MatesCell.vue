<template>
  <!-- Table cell: the replacement captain, and the crew under it -->
  <div :class="{ 'py-2': boat.crew?.length }">
    <div>{{ boat.temp_captain_name }}</div>
    <div v-if="boat.crew?.length" class="fs-muted text-body-small">
      {{ $t("crew") }}: {{ crewText(boat) }}
    </div>
  </div>
</template>

<script setup>
import { crewText } from "@/utils/signees";

defineProps({ boat: { type: Object, required: true } });
</script>
