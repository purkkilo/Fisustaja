<template>
  <!-- The three best of every cup, the newest first -->
  <FsSection
    tone="results"
    icon="mdi-trophy"
    :title="$t('records-page.cups')"
    flush
  >
    <ol class="winners">
      <li v-for="cup in cups" :key="cup._id" class="winners__cup">
        <div class="winners__what">
          <span class="fs-display fs-num winners__year">{{ cup.year }}</span>
          <div class="winners__name">
            <router-link
              :to="{ name: 'PublicCups', params: { id: cup._id } }"
              class="winners__link fs-tap"
              :aria-label="`${cup.name} ${cup.year}`"
              >{{ cup.name }}</router-link
            >
            <span class="fs-muted text-body-small"
              >{{ $t("records-page.races", { n: cup.competitions }) }} ·
              {{ cup.boats }} {{ $t("dashboard.boats") }}</span
            >
            <span v-if="cup.provisional" class="winners__open">{{
              $t("records-page.provisional")
            }}</span>
          </div>
        </div>
        <ol class="winners__best">
          <li
            v-for="boat in cup.best"
            :key="boat.boat_number"
            class="winners__boat"
            :class="{ 'winners__boat--first': boat.placement === 1 }"
          >
            <PlacementBadge :placement="boat.placement" />
            <span class="winners__captain"
              ><NameLink :name="boat.captain_name"
            /></span>
            <span class="fs-num fs-muted">{{
              $t("results-page.points-value", { n: formatNumber(boat.points) })
            }}</span>
          </li>
        </ol>
      </li>
    </ol>
    <p v-if="!cups.length" class="fs-muted pa-6">
      {{ $t("records-page.no-cups") }}
    </p>
  </FsSection>
</template>

<script setup>
import { formatNumber } from "@/utils/format";
import NameLink from "../results/NameLink.vue";
import PlacementBadge from "../results/PlacementBadge.vue";
import FsSection from "../ui/FsSection.vue";

defineProps({
  // [{ _id, name, year, competitions, boats, provisional, best }]
  cups: { type: Array, default: () => [] },
});
</script>

<style scoped>
.winners,
.winners__best {
  list-style: none;
  margin: 0;
  padding: 0;
}
.winners__cup {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 24px;
  padding: 16px 24px;
}
.winners__cup + .winners__cup {
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.winners__what {
  flex: 1 1 270px;
  display: flex;
  align-items: center;
  gap: 16px;
}
.winners__year {
  min-width: 56px;
  font-size: 26px;
  line-height: 1;
}
.winners__name {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;
}
.winners__link {
  color: inherit;
  font-weight: 700;
  text-decoration-color: rgba(128, 150, 165, 0.6);
  text-underline-offset: 3px;
}
.winners__open {
  margin-top: 4px;
  padding: 1px 10px;
  border-radius: 999px;
  background: rgb(var(--v-theme-weighing-soft));
  font-size: 13px;
  font-weight: 700;
}
.winners__best {
  flex: 3 1 420px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 8px 16px;
}
.winners__boat {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  column-gap: 10px;
}
.winners__boat > :last-child {
  grid-column: 2;
  font-size: 14px;
}
.winners__boat--first .winners__captain {
  font-weight: 700;
}
@media (max-width: 599px) {
  .winners__cup {
    padding-inline: 16px;
  }
  /* one under another: the points at the end of the row */
  .winners__best {
    grid-template-columns: 1fr;
  }
  .winners__boat {
    grid-template-columns: auto 1fr auto;
  }
  .winners__boat > :last-child {
    grid-column: 3;
  }
}
</style>
