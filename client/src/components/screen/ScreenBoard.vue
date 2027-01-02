<template>
  <!-- Big screen, the views all, standings and cup: every placement at once,
       so each boat finds its own. The text and the number of columns follow
       the number of boats; the rest are on further pages. -->
  <section
    class="screen__full screen__all"
    :class="{ 'screen__all--fish': board.species }"
    aria-labelledby="screen-all"
  >
    <div class="screen__section-head">
      <h2 id="screen-all">{{ board.title }}</h2>
      <span v-if="fit.pages > 1" class="fs-num screen__page"
        >{{ (page % fit.pages) + 1 }} / {{ fit.pages }}</span
      >
    </div>
    <p v-if="!board.rows.length" class="screen__none">{{ board.empty }}</p>
    <template v-else>
      <div
        :key="page % fit.pages"
        class="screen__all-columns"
        :style="style"
        data-all-area
      >
        <div v-for="(column, i) in columns" :key="i" class="screen__all-column">
          <div class="screen__all-head" aria-hidden="true">
            <span class="screen__place">#</span>
            <span class="screen__boat">{{ $t("screen.col-boat") }}</span>
            <span class="screen__name">{{ $t("screen.col-captain") }}</span>
            <CatchCells v-if="board.species" :species="board.species" />
            <span class="screen__points">{{ board.pointsLabel }}</span>
          </div>
          <ol>
            <li
              v-for="row in column"
              :key="row.key"
              class="screen__all-row"
              :class="{ 'screen__row--fresh': fresh.has(row.key) }"
            >
              <ScreenPlace :placement="row.placement" />
              <span class="fs-num screen__boat">{{ row.boat }}</span>
              <span class="screen__name">
                <strong>{{ row.name }}</strong>
                <span v-if="fit.wide && row.locality && row.locality !== '-'">{{
                  row.locality
                }}</span>
              </span>
              <CatchCells
                v-if="board.species"
                :species="board.species"
                :result="row.result"
              />
              <span class="fs-num screen__points">{{
                formatNumber(row.points)
              }}</span>
            </li>
          </ol>
        </div>
      </div>
      <p v-if="board.note" class="screen__note">{{ board.note }}</p>
    </template>
  </section>
</template>

<script setup>
import { computed } from "vue";
import { COLUMN_GAP, columnsOf, pageRows } from "@/utils/bigScreen";
import { formatNumber } from "@/utils/format";
import CatchCells from "./CatchCells.vue";
import ScreenPlace from "./ScreenPlace.vue";

defineOptions({ name: "ScreenBoard" });
const props = defineProps({
  // { title, empty, pointsLabel, species?, note?, rows: [{ key, placement,
  //   boat, name, locality, points, result? }] }
  board: { type: Object, required: true },
  // from fitColumns()
  fit: { type: Object, required: true },
  page: { type: Number, default: 0 },
  // width of the points in ems
  pointsWidth: { type: Number, required: true },
  // ids of the boats weighed just now
  fresh: { type: Set, required: true },
});

const columns = computed(() => {
  const { columns, rows } = props.fit;
  return columnsOf(
    pageRows(props.board.rows, props.page, columns * rows),
    rows,
  );
});
const style = computed(() => ({
  "--points": props.pointsWidth,
  fontSize: `${props.fit.text}px`,
  gridTemplateColumns: `repeat(${props.fit.columns}, minmax(0, 1fr))`,
  columnGap: `${COLUMN_GAP}em`,
}));
</script>
