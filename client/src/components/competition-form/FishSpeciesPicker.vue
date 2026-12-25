<template>
  <!-- Pick fish species from the list or type new ones (Enter adds) -->
  <v-combobox
    ref="field"
    v-model="species"
    v-model:search="search"
    item-title="text"
    :items="options"
    :hide-no-data="!search"
    :disabled="disabled"
    :label="$t('fish-species-prompt')"
    :maxlength="40"
    return-object
    hide-selected
    multiple
    clearable
  >
    <template v-slot:no-data>
      <v-list-item>
        <span
          >{{ $t("create") }} {{ $t("new") }} {{ $t("fish") }}
          {{ $t("with-enter") }}:
        </span>
        <v-chip :color="nextColor" label size="small" variant="flat">
          {{ search }}
        </v-chip>
      </v-list-item>
    </template>
    <template v-slot:selection="{ item }">
      <v-chip
        v-if="item === Object(item)"
        :color="item.color"
        :closable="!disabled"
        close-icon="$delete"
        :close-label="
          $t('create-competition.remove-species', { name: item.text })
        "
        label
        variant="flat"
        @keydown.stop
        @click:close="(event) => remove(item, event)"
        >{{ item.text }}</v-chip
      >
    </template>
    <template v-slot:item="{ index, item, props }">
      <v-list-item v-bind="props" :title="undefined">
        <v-text-field
          v-if="editing === item"
          v-model="editing.text"
          autofocus
          bg-color="transparent"
          :maxlength="40"
          :rules="rules.text"
          variant="underlined"
          density="compact"
          hide-details
          @click.stop
          @keyup.enter="toggleEdit(index, item)"
        ></v-text-field>
        <v-chip v-else :color="item.color" label variant="flat">
          {{ item.text }}
        </v-chip>
        <template v-slot:append>
          <v-btn
            icon
            variant="text"
            :aria-label="
              editing === item
                ? $t('save')
                : $t('create-competition.edit-species', { name: item.text })
            "
            @click.stop.prevent="toggleEdit(index, item)"
          >
            <v-icon>{{ editing !== item ? "mdi-pencil" : "mdi-check" }}</v-icon>
          </v-btn>
        </template>
      </v-list-item>
    </template>
  </v-combobox>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRules } from "@/composables/useRules";

const species = defineModel({ type: Array, required: true });
defineProps({ disabled: { type: Boolean, default: false } });

const { locale } = useI18n();
const rules = useRules();

const DEFAULT_SPECIES = {
  fi: ["Ahven", "Hauki", "Kuha", "Lohi", "Taimen"],
  en: ["Perch", "Pike", "Zander", "Salmon", "Trout"],
};
// saved with the competition and used in styles and charts: real colours,
// not Vuetify's names for them
const DEFAULT_COLORS = ["#42A5F5", "#EF5350", "#66BB6A", "#AB47BC", "#5C6BC0"];
// the ones least like the default colours first
const CUSTOM_COLORS = [
  "#FFB74D",
  "#4DD0E1",
  "#4DB6AC",
  "#81C784",
  "#BA68C8",
  "#7986CB",
];

const field = ref(null);
const search = ref(null);
const editing = ref(null);
const custom = ref([]); // species typed in by the user

const options = computed(() => [
  ...(DEFAULT_SPECIES[locale.value] ?? DEFAULT_SPECIES.fi).map((text, id) => ({
    text,
    color: DEFAULT_COLORS[id],
    id,
  })),
  ...custom.value,
]);
const nextColor = computed(
  () => CUSTOM_COLORS[custom.value.length % CUSTOM_COLORS.length],
);

// Text typed + Enter arrives as a string: turn it into a species object
watch(species, (value) => {
  if (!value.some((v) => typeof v === "string")) return;
  species.value = value.map((v) => {
    if (typeof v !== "string") return v;
    const created = {
      text: v,
      color: nextColor.value,
      id: `custom-${custom.value.length}`,
    };
    custom.value.push(created);
    return created;
  });
});

function toggleEdit(index, item) {
  editing.value = editing.value ? null : item;
}

function remove(item, event) {
  species.value = species.value.filter((s) => s !== item);
  // pressed with a key: the button is gone, so the cursor goes to the field
  if (event.detail === 0) field.value.focus();
}
</script>
