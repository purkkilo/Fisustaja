<template>
  <!-- Phones: everyone in the boat and where they are from, in one cell -->
  <div class="py-2">
    <div class="font-weight-bold">{{ boat.captain_name }}</div>
    <div v-if="mate" class="fs-muted text-body-small">
      {{ $t("temp-captain-name") }}: {{ mate }}
    </div>
    <div v-if="boat.crew?.length" class="fs-muted text-body-small">
      {{ $t("crew") }}: {{ crewText(boat) }}
    </div>
    <div class="fs-muted text-body-small">{{ boat.locality }}</div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { crewText } from "@/utils/signees";

const props = defineProps({ boat: { type: Object, required: true } });
// "-" is saved when a boat has none
const mate = computed(() => {
  const name = props.boat.temp_captain_name;
  return name && name !== "-" ? name : "";
});
</script>
