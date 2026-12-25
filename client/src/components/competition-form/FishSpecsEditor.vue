<template>
  <!-- Editable fish species list: move rows with the arrows, add and delete -->
  <div class="specs">
    <div class="specs__row specs__row--head" aria-hidden="true">
      <span></span>
      <span>{{ $t("fish") }}</span>
      <span>{{ $t("multiplier") }}</span>
      <span>{{ $t("min-size") }} (cm)</span>
      <span></span>
    </div>
    <ol ref="list" class="specs__list">
      <li v-for="(fish, index) in fishes" :key="fish.id" class="specs__row">
        <div class="specs__move">
          <v-btn
            v-for="{ by, icon, label } in MOVES"
            :key="by"
            :icon="icon"
            :data-move="by"
            :disabled="disabled || !fishes[index + by]"
            :aria-label="`${$t(label)}: ${fish.name}`"
            variant="text"
            density="compact"
            @click="move(index, by)"
          />
        </div>
        <v-text-field
          v-model="fish.name"
          :label="$t('name')"
          :maxlength="40"
          :rules="rules.text"
          :disabled="disabled"
          density="comfortable"
          hide-details="auto"
        />
        <NumberStepper
          v-model="fish.multiplier"
          :label="$t('multiplier')"
          :step="0.5"
          :min="1"
          :maxlength="3"
          decimal
          :disabled="disabled"
        />
        <v-text-field
          v-model="fish.minsize"
          :label="$t('min-size') + ' (cm)'"
          :maxlength="40"
          :rules="rules.text"
          :disabled="disabled"
          density="comfortable"
          hide-details="auto"
        />
        <v-btn
          v-if="!disabled"
          icon="mdi-delete-outline"
          variant="text"
          color="error"
          :aria-label="`${$t('delete')} ${fish.name}`"
          @click="askRemove(index)"
        />
      </li>
    </ol>
    <span class="d-sr-only" role="status">{{ moved }}</span>
    <div v-if="!disabled" class="d-flex align-center flex-wrap ga-3">
      <v-btn
        color="signing"
        variant="tonal"
        prepend-icon="mdi-plus"
        @click="emit('add')"
        >{{ $t("add") }} {{ $t("fish") }}</v-btn
      >
      <span class="fs-muted text-body-small">{{
        $t("create-competition.order-hint")
      }}</span>
    </div>
  </div>
</template>

<script setup>
import { nextTick, ref } from "vue";
import { useI18n } from "vue-i18n";
import { confirm } from "@/plugins/alerts";
import { useRules } from "@/composables/useRules";
import NumberStepper from "./NumberStepper.vue";

const fishes = defineModel({ type: Array, required: true });
defineProps({ disabled: { type: Boolean, default: false } });
const emit = defineEmits(["add", "remove"]);

const { t } = useI18n();
const rules = useRules();

const MOVES = [
  { by: -1, icon: "mdi-chevron-up", label: "create-competition.move-up" },
  { by: 1, icon: "mdi-chevron-down", label: "create-competition.move-down" },
];
const list = ref(null);
const moved = ref(""); // told to screen readers

async function move(index, by) {
  const to = index + by;
  const order = [...fishes.value];
  const [fish] = order.splice(index, 1);
  order.splice(to, 0, fish);
  fishes.value = order;
  moved.value = t("create-competition.moved", {
    name: fish.name,
    place: to + 1,
    count: order.length,
  });
  // the row keeps the cursor; at the end of the list only the other arrow works
  await nextTick();
  const arrow = (way) =>
    list.value.children[to].querySelector(`[data-move="${way}"]`);
  (arrow(by).disabled ? arrow(-by) : arrow(by)).focus();
}

function askRemove(index) {
  confirm(
    t("confirm-dialog"),
    `${t("delete")} ${fishes.value[index].name}`,
    "warning",
  )
    .then(() => emit("remove", index))
    .catch(() => {}); // cancelled
}
</script>

<style scoped>
.specs {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.specs__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.specs__row {
  display: grid;
  grid-template-columns:
    32px minmax(140px, 2fr) minmax(150px, 1.4fr) minmax(110px, 1fr)
    44px;
  align-items: start;
  gap: 10px;
}
.specs__row--head {
  font-size: 13px;
  font-weight: 700;
  color: rgb(var(--v-theme-muted));
}
/* both arrows are as high as the field next to them */
.specs__move {
  display: flex;
  flex-direction: column;
  color: rgb(var(--v-theme-muted));
}
.specs__move .v-btn {
  width: 32px;
  height: 24px;
}
@media (max-width: 700px) {
  .specs__row {
    grid-template-columns: 40px minmax(0, 1fr) 44px;
  }
  /* the arrows beside the three fields, the bin next to the name */
  .specs__move {
    grid-row: 1 / span 3;
  }
  .specs__move .v-btn {
    width: 40px;
    height: 40px;
  }
  .specs__row > :nth-child(5) {
    grid-area: 1 / 3;
  }
  .specs__list .specs__row:not(:last-child) {
    padding-bottom: 14px;
    border-bottom: 1px solid
      rgba(var(--v-border-color), var(--v-border-opacity));
  }
  .specs__row--head {
    display: none;
  }
  .specs__row > :nth-child(3),
  .specs__row > :nth-child(4) {
    grid-column: 2;
  }
}
</style>
