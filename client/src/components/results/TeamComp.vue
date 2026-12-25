<template>
  <v-data-table
    :headers="columns"
    :items="team_results"
    :search="search"
    :loading="loading"
    density="comfortable"
    class="fs-tight"
  >
    <template #[`item.placement`]="{ item }">
      <PlacementBadge :placement="item.placement" />
    </template>
    <template #[`item.name`]="{ item }">
      <div class="py-2">
        <span class="font-weight-bold">{{ item.name }}</span>
        <!-- phones: the members under the team -->
        <template v-if="narrow">
          <div
            v-for="(member, i) in membersOf(item)"
            :key="i"
            class="fs-muted text-body-small"
          >
            {{ member }}
          </div>
        </template>
      </div>
    </template>
    <template #[`item.total_points`]="{ item }">
      <span class="font-weight-bold fs-num">{{
        formatNumber(item.total_points)
      }}</span>
    </template>
    <template #no-data>
      <span class="fs-muted">{{ $t("no-results") }}</span>
    </template>
  </v-data-table>
</template>

<script setup>
import { formatNumber } from "@/utils/format";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useDisplay } from "vuetify";
import PlacementBadge from "./PlacementBadge.vue";

defineOptions({ name: "TeamComp" });
const props = defineProps({
  loading: Boolean,
  headers: { type: Array, default: () => [] },
  search: { type: String, default: "" },
  team_results: { type: Array, default: () => [] },
});
const { t } = useI18n();
const { smAndDown: narrow } = useDisplay();

const MEMBERS = ["captain_name_1", "captain_name_2", "captain_name_3"];
// "-" is a team's empty place
const membersOf = (team) =>
  MEMBERS.map((key) => team[key]).filter((name) => name && name !== "-");

const columns = computed(() => {
  const all = props.headers.map(({ number, ...h }) => ({
    ...h,
    title: number ? `${t(h.title)} ${number}` : t(h.title),
  }));
  if (!narrow.value) return all;
  return all
    .filter((h) => !MEMBERS.includes(h.key))
    .map((h) =>
      h.key === "name"
        ? { ...h, value: (team) => [team.name, ...membersOf(team)].join(" ") }
        : h,
    );
});
</script>
