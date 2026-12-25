<template>
  <!-- The user's cups, newest first: a few at first, the rest on request -->
  <section aria-labelledby="cups-title" class="fs-panel cups">
    <ListHead
      :title="$t('dashboard.cups')"
      title-id="cups-title"
      :count="cups.length"
    >
      <v-btn
        variant="text"
        color="signing"
        prepend-icon="mdi-plus"
        @click="emit('create')"
        >{{ $t("dashboard.new-cup") }}</v-btn
      >
    </ListHead>
    <template v-if="skeletons">
      <SkeletonBar
        v-for="n in skeletons"
        :key="n"
        height="122px"
        radius="16px"
      />
    </template>
    <v-text-field
      v-if="open && cups.length > SEARCH_FROM"
      v-model="search"
      :label="$t('dashboard.search-cups')"
      prepend-inner-icon="mdi-magnify"
      density="comfortable"
      hide-details
      clearable
      class="cups__search"
    />
    <div id="cup-list" class="cups__list">
      <CupCard
        v-for="cup in shown"
        :key="cup._id"
        :cup="cup"
        :progress="progress[cup._id]"
      />
    </div>
    <p v-if="open && search && !shown.length" class="fs-muted" role="status">
      {{ $t("dashboard.no-cup-match") }}
    </p>
    <p v-if="!loading && !cups.length" class="fs-muted">
      {{ $t("dashboard.no-cups") }}
    </p>
    <v-btn
      v-if="cups.length > CUPS_AT_FIRST"
      variant="outlined"
      color="results"
      :append-icon="open ? 'mdi-chevron-up' : 'mdi-chevron-down'"
      :aria-expanded="open"
      aria-controls="cup-list"
      @click="open = !open"
      >{{
        open
          ? $t("dashboard.show-fewer")
          : $t("dashboard.show-all", { n: cups.length })
      }}</v-btn
    >
  </section>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import SkeletonBar from "../skeleton/SkeletonBar.vue";
import ListHead from "./ListHead.vue";
import CupCard from "./CupCard.vue";
import { CUPS_AT_FIRST, findCups } from "@/utils/competition";

// with this many the opened list still reads at a glance
const SEARCH_FROM = 8;

const props = defineProps({
  // newest first
  cups: { type: Array, default: () => [] },
  // finished and all competitions by cup id
  progress: { type: Object, default: () => ({}) },
  loading: Boolean,
  // how many placeholders to show, 0 for none
  skeletons: { type: Number, default: 0 },
});
const emit = defineEmits(["create"]);
// are all the cups shown?
const open = defineModel("open", { type: Boolean, default: false });

const search = ref("");
const shown = computed(() =>
  open.value
    ? findCups(props.cups, search.value)
    : props.cups.slice(0, CUPS_AT_FIRST),
);
// a search left behind must not hide cups when the list is opened again
watch(open, () => (search.value = ""));
</script>

<style scoped>
.cups,
.cups__list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.cups {
  padding: 24px;
}
.cups__list:empty {
  display: none;
}
.cups__search {
  flex: 0 0 auto;
}
</style>
