<template>
  <!-- A competition with its date; the name opens the results -->
  <div class="race">
    <router-link
      :to="{ name: 'PublicResults', params: { id: competition._id } }"
      class="race__link"
      :class="{ 'race__link--title': title }"
      >{{ competition.name }}</router-link
    >
    <span class="fs-muted text-body-small">{{ when }}</span>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { formatDate } from "@/utils/format";

const props = defineProps({
  // { _id, name, locality, start_date }
  competition: { type: Object, required: true },
  // the row's title: bold
  title: Boolean,
});
const when = computed(() =>
  [formatDate(props.competition.start_date), props.competition.locality]
    .filter(Boolean)
    .join(" · "),
);
</script>

<style scoped>
.race {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}
.race__link {
  padding-block: 2px;
  color: inherit;
  text-decoration-color: rgba(128, 150, 165, 0.6);
  text-underline-offset: 3px;
}
.race__link:hover,
.race__link:focus-visible {
  text-decoration-color: currentColor;
}
.race__link--title {
  font-weight: 700;
}
</style>
