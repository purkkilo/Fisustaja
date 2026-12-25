<template>
  <!-- Signed boats; a row opens that boat in the form -->
  <section
    aria-labelledby="signed-title"
    class="fs-panel signed"
    :class="{ 'signed--locked': locked }"
  >
    <div class="signed__head">
      <h2 id="signed-title">
        {{ $t("signing-page.signed") }}
        <span class="signed__count fs-num">{{ signees.length }}</span>
      </h2>
      <v-text-field
        v-model="search"
        :label="$t('signing-page.search')"
        prepend-inner-icon="mdi-magnify"
        density="compact"
        hide-details
        clearable
        class="signed__search"
      />
      <v-btn
        v-if="!locked"
        variant="outlined"
        prepend-icon="mdi-file-upload-outline"
        @click="emit('import')"
        >{{ $t("import-page.open") }}</v-btn
      >
      <v-btn
        variant="outlined"
        :disabled="!signees.length"
        prepend-icon="mdi-file-delimited-outline"
        @click="emit('export')"
        >{{ $t("signing-page.export") }}</v-btn
      >
      <v-btn
        variant="text"
        icon="mdi-refresh"
        :loading="loading"
        :aria-label="$t('button.update')"
        @click="emit('refresh')"
      />
    </div>

    <v-data-table
      :headers="headers"
      :items="signees"
      :search="search || ''"
      :loading="loading"
      :items-per-page="25"
      :row-props="rowProps"
      item-value="_id"
      density="comfortable"
      class="fs-tight"
      :hover="!locked"
      @click:row="(event, { item }) => emit('select', item)"
    >
      <template #[`item.boat_number`]="{ item }">
        <!-- the row works by mouse, this button by keyboard too -->
        <span v-if="locked" class="signed__number fs-num">{{
          item.boat_number
        }}</span>
        <button
          v-else
          type="button"
          class="signed__number fs-num"
          :aria-label="
            $t('signing-page.open-boat', { n: item.boat_number }) +
            ': ' +
            item.captain_name
          "
          @click.stop="emit('select', item)"
        >
          {{ item.boat_number }}
        </button>
      </template>
      <template #[`item.captain_name`]="{ item }">
        <BoatCell v-if="narrow" :boat="item" />
        <span v-else class="font-weight-bold">{{ item.captain_name }}</span>
      </template>
      <template #[`item.temp_captain_name`]="{ item }">
        <MatesCell :boat="item" />
      </template>
      <template #no-data>
        <span class="fs-muted">{{ $t("comp-overview.no-signees") }}</span>
      </template>
    </v-data-table>
    <span v-if="!locked" class="fs-muted text-body-small">{{
      $t("signing-page.row-hint")
    }}</span>
  </section>
</template>

<script setup>
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useDisplay } from "vuetify";
import { matesText } from "@/utils/signees";
import BoatCell from "../cup/BoatCell.vue";
import MatesCell from "./MatesCell.vue";

const props = defineProps({
  signees: { type: Array, default: () => [] },
  loading: Boolean,
  isTeamCompetition: Boolean,
  // the competition is finished: no boat can be opened
  locked: Boolean,
  // _id of the boat open in the form
  selectedId: { type: String, default: null },
  // boat number of a boat the form's number clashes with
  clashNumber: { type: [Number, String], default: null },
});
const emit = defineEmits(["select", "export", "import", "refresh"]);
const { t } = useI18n();

const { smAndDown: narrow } = useDisplay();

const search = ref("");
// "-" is saved when it isn't known: a column of them only takes room
const hasStartingPlaces = computed(() =>
  props.signees.some((s) => s.starting_place && s.starting_place !== "-"),
);

const headers = computed(() => {
  const number = {
    key: "boat_number",
    title: t("signing-page.col-number"),
    width: 56,
  };
  if (narrow.value) {
    return [
      number,
      {
        key: "captain_name",
        title: t("captain-name"),
        // the search finds everything in the cell
        value: (s) =>
          [
            s.captain_name,
            matesText(s),
            s.locality,
            s.starting_place,
            s.team,
          ].join(" "),
      },
    ];
  }
  const list = [
    number,
    { key: "captain_name", title: t("captain-name") },
    {
      key: "temp_captain_name",
      title: t("temp-captain-name"),
      value: matesText, // the search finds the crew too
    },
    { key: "locality", title: t("locality-team") },
  ];
  if (hasStartingPlaces.value) {
    list.push({ key: "starting_place", title: t("starting-place") });
  }
  if (props.isTeamCompetition) list.push({ key: "team", title: t("team") });
  return list;
});

function rowProps({ item }) {
  if (item._id === props.selectedId) return { class: "signed__row--selected" };
  if (
    props.clashNumber != null &&
    Number(item.boat_number) === Number(props.clashNumber)
  ) {
    return { class: "signed__row--clash" };
  }
  return {};
}
</script>

<style scoped>
.signed {
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.signed__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.signed__head h2 {
  margin: 0;
  flex: 1 1 200px;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 22px;
}
.signed__count {
  padding: 2px 12px;
  border-radius: 999px;
  background: rgb(var(--v-theme-signing));
  color: rgb(var(--v-theme-on-signing));
  font-family: var(--fs-font);
  font-size: 15px;
}
.signed__search {
  flex: 0 1 280px;
  min-width: 200px;
}
.signed__number {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 38px;
  height: 30px;
  border-radius: 8px;
  border: 0;
  background: rgb(var(--v-theme-signing-soft));
  color: inherit;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
span.signed__number {
  cursor: default;
}
.signed__number:focus-visible {
  outline: 3px solid rgb(var(--v-theme-primary));
}
.signed:not(.signed--locked) :deep(tbody tr) {
  cursor: pointer;
}
.signed :deep(.signed__row--selected) {
  background: rgb(var(--v-theme-signing-soft));
}
.signed :deep(.signed__row--clash) {
  background: rgb(var(--v-theme-results-soft));
}
</style>
