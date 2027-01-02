<template>
  <!-- Boats from a CSV file, also with their catches: pick the file, check
       the rows, import -->
  <v-dialog
    v-model="open"
    max-width="900"
    scrollable
    :aria-label="$t('import-page.title')"
  >
    <v-card :title="$t('import-page.title')">
      <v-card-text class="d-flex flex-column ga-4 import">
        <div class="import__help">
          <p class="fs-muted">{{ $t("import-page.help") }}</p>
          <p class="fs-muted">{{ $t("import-page.help-weights") }}</p>
          <v-btn
            variant="outlined"
            prepend-icon="mdi-file-download-outline"
            @click="emit('template')"
            >{{ $t("import-page.template") }}</v-btn
          >
        </div>
        <v-file-input
          v-model="file"
          accept=".csv,text/csv,text/plain"
          :label="$t('import-page.file')"
          prepend-icon="mdi-file-delimited-outline"
          :error-messages="readError ? $t(readError) : ''"
          hide-details="auto"
        />

        <template v-if="rows.length">
          <v-alert
            :type="boats.length ? 'info' : 'warning'"
            variant="tonal"
            density="compact"
          >
            <p>
              {{
                $t("import-page.summary", {
                  ok: boats.length,
                  skipped: rows.length - boats.length,
                })
              }}
            </p>
            <p v-if="parsed.weights.length">
              {{
                $t("import-page.weights", { list: parsed.weights.join(", ") })
              }}
            </p>
            <p v-if="parsed.unknown.length">
              {{
                $t("import-page.unknown", { list: parsed.unknown.join(", ") })
              }}
            </p>
          </v-alert>
          <v-switch
            v-if="empty"
            v-model="emptyReturned"
            color="signing"
            :label="$t('import-page.empty-returned', { n: empty })"
            hide-details
            density="comfortable"
          />
          <v-table density="compact" class="import__table">
            <thead>
              <tr>
                <th>{{ $t("import-page.line") }}</th>
                <th>{{ $t("signing-page.col-number") }}</th>
                <th>{{ $t("captain-name") }}</th>
                <th>{{ $t("locality-team") }}</th>
                <th v-if="parsed.weights.length">
                  {{ $t("import-page.catch") }}
                </th>
                <th>{{ $t("status") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in rows" :key="row.line">
                <td class="fs-num">{{ row.line }}</td>
                <td class="fs-num">{{ row.signee.boat_number || "–" }}</td>
                <td>{{ row.signee.captain_name || "–" }}</td>
                <td>{{ row.signee.locality || "–" }}</td>
                <td v-if="parsed.weights.length">{{ catchText(row) }}</td>
                <td>
                  <v-chip
                    size="small"
                    variant="tonal"
                    :color="row.ok ? 'signing' : 'error'"
                    >{{ rowStatus(row) }}</v-chip
                  >
                </td>
              </tr>
            </tbody>
          </v-table>
        </template>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="open = false">{{ $t("cancel") }}</v-btn>
        <v-btn
          color="signing"
          variant="flat"
          :disabled="!boats.length"
          :loading="saving"
          @click="emit('import', boats)"
          >{{ $t("import-page.import", { n: boats.length }) }}</v-btn
        >
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { formatNumber } from "@/utils/format";
import { boatsFromCsv, boatsToImport } from "@/utils/importCsv";
import { inPoints } from "@/utils/species";

defineOptions({ name: "ImportSigneesDialog" });
const props = defineProps({
  // boats already signed in (their numbers are taken)
  signees: { type: Array, default: () => [] },
  // the competition's species: the file may have their weights
  species: { type: Array, default: () => [] },
  saving: Boolean,
});
// import: what boatsToImport() gives; template: download a file to fill in
const emit = defineEmits(["import", "template"]);
const open = defineModel({ type: Boolean, default: false });
const { t } = useI18n();

const file = ref(null);
const text = ref("");
const readError = ref("");

const parsed = computed(() =>
  boatsFromCsv(text.value, {
    existing: props.signees,
    species: props.species,
  }),
);
const rows = computed(() => parsed.value.rows);
// boats with no weight in any column: back without a catch, or not weighed?
const emptyReturned = ref(true);
const empty = computed(() =>
  parsed.value.weights.length
    ? rows.value.filter((r) => r.ok && !r.catch).length
    : 0,
);
const boats = computed(() => boatsToImport(parsed.value, emptyReturned.value));

function catchText(row) {
  // what couldn't be read is told in the status
  if (row.errors.length) return "–";
  if (!row.catch) {
    return emptyReturned.value
      ? t("import-page.no-catch")
      : t("import-page.not-weighed");
  }
  const amount = ({ id, weights }) =>
    `${formatNumber(weights)} ${inPoints(props.species.find((f) => f.id === id)) ? "p" : "g"}`;
  return (
    [
      ...row.catch.fishes.map((f) => `${f.name} ${amount(f)}`),
      ...row.catch.biggest.map(
        (f) => `${t("import-page.biggest")} ${f.name} ${amount(f)}`,
      ),
    ].join(", ") || t("import-page.no-catch")
  );
}

function rowStatus(row) {
  if (row.ok && row.known) return t("import-page.adds-catch");
  if (row.ok) return t("import-page.ok");
  if (row.errors.length) return t(row.errors[0].key, row.errors[0].params);
  if (row.clash)
    return t("import-page.taken", { name: row.clash.captain_name });
  return t("import-page.twice");
}

watch(file, async (value) => {
  readError.value = "";
  text.value = "";
  const picked = Array.isArray(value) ? value[0] : value;
  if (!picked) return;
  try {
    text.value = await picked.text();
    if (!rows.value.length) readError.value = "import-page.empty";
  } catch {
    readError.value = "import-page.unreadable";
  }
});

// a fresh start every time the dialog opens
watch(open, (isOpen) => {
  if (isOpen) {
    file.value = null;
    text.value = "";
    readError.value = "";
    emptyReturned.value = true;
  }
});
</script>

<style scoped>
/* phones: the dialog scrolls, its parts don't shrink */
.import > * {
  flex: none;
}
.import__help {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
}
.import__table {
  max-height: 340px;
  overflow: auto;
}
</style>
