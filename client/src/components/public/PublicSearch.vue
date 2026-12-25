<template>
  <!-- Search of the public competitions or cups: choosing one opens it -->
  <v-autocomplete
    v-model:search="typed"
    :model-value="null"
    :items="items"
    item-title="title"
    item-value="id"
    :custom-filter="
      (title, search, item) => matchesSearch(item.raw.text, search)
    "
    :label="label"
    :loading="loading"
    :no-data-text="emptyText"
    :menu-props="{ contentClass: 'psearch-menu', maxHeight: 420, offset: 6 }"
    menu-icon=""
    hide-details
    clearable
    auto-select-first
    prepend-inner-icon="mdi-magnify"
    class="psearch"
    @update:model-value="(id) => id && $emit('open', id)"
  >
    <template #item="{ item, props: row }">
      <v-list-item v-bind="row" :title="undefined" class="psearch__row">
        <template #prepend>
          <span
            aria-hidden="true"
            class="psearch__icon"
            :class="{ 'psearch__icon--open': item.status }"
          >
            <v-icon :icon="item.icon" size="20" />
          </span>
        </template>
        <span class="psearch__title"><SearchHit :text="item.title" /></span>
        <span class="fs-muted psearch__meta"
          ><SearchHit :text="item.meta"
        /></span>
        <template v-if="item.status" #append>
          <StatusChip :status="item.status" />
        </template>
      </v-list-item>
    </template>
  </v-autocomplete>
</template>

<script setup>
import { h, ref } from "vue";
import StatusChip from "@/components/StatusChip.vue";
import { markSearch, matchesSearch } from "@/utils/publicSearch";

defineOptions({ name: "PublicSearch" });
defineProps({
  // [{ id, title, meta: the second line, text: what is searched, icon,
  //    status: competitionStatus() when it isn't over }]
  items: { type: Array, required: true },
  label: { type: String, required: true },
  loading: Boolean,
  emptyText: { type: String, required: true },
});
defineEmits(["open"]);

const typed = ref("");
// the text with what was typed marked in it
const SearchHit = ({ text }) =>
  markSearch(text, typed.value).map((part) =>
    part.hit ? h("mark", { class: "psearch__hit" }, part.text) : part.text,
  );
SearchHit.props = ["text"];
</script>

<style scoped>
.psearch {
  flex: 1 1 auto;
  min-width: 0;
  max-width: 460px;
}
</style>

<!-- the list opens at the end of the page, outside this component -->
<style>
.psearch-menu.v-overlay__content {
  /* as wide as the field (Vuetify's min-width), also with long names */
  width: 0;
  border-radius: 16px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  box-shadow: 0 16px 40px rgba(9, 22, 32, 0.22);
}
.psearch-menu .v-list {
  padding: 6px;
}
.psearch-menu .psearch__row {
  min-height: 60px;
  padding: 8px 10px;
  border-radius: 12px;
}
.psearch__row .v-list-item__prepend {
  margin-inline-end: 12px;
}
.psearch__row .v-list-item__append {
  margin-inline-start: 10px;
}
.psearch__icon {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: rgb(var(--v-theme-results-soft));
  color: rgb(var(--v-theme-results));
}
.psearch__icon--open {
  background: rgb(var(--v-theme-weighing-soft));
  color: rgb(var(--v-theme-weighing));
}
.psearch__title,
.psearch__meta {
  display: block;
  overflow-wrap: anywhere;
}
.psearch__title {
  font-size: 16px;
  font-weight: 700;
  line-height: 1.25;
}
.psearch__meta {
  font-size: 14px;
  line-height: 1.35;
}
.psearch__hit {
  border-radius: 3px;
  background: rgba(var(--v-theme-amber), 0.4);
  color: rgb(var(--v-theme-on-surface));
}
</style>
