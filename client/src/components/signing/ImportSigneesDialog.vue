<template>
  <!-- Sign in boats from a CSV file: pick the file, check the rows, import -->
  <v-dialog
    v-model="open"
    max-width="760"
    scrollable
    :aria-label="$t('import-page.title')"
  >
    <v-card :title="$t('import-page.title')">
      <v-card-text class="d-flex flex-column ga-4">
        <p class="fs-muted">{{ $t("import-page.help") }}</p>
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
            :type="okRows.length ? 'info' : 'warning'"
            variant="tonal"
            density="compact"
          >
            {{
              $t("import-page.summary", {
                ok: okRows.length,
                skipped: rows.length - okRows.length,
              })
            }}
          </v-alert>
          <v-table density="compact" class="import__table">
            <thead>
              <tr>
                <th>{{ $t("import-page.line") }}</th>
                <th>{{ $t("signing-page.col-number") }}</th>
                <th>{{ $t("captain-name") }}</th>
                <th>{{ $t("locality-team") }}</th>
                <th>{{ $t("status") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in rows" :key="row.line">
                <td class="fs-num">{{ row.line }}</td>
                <td class="fs-num">{{ row.signee.boat_number || "–" }}</td>
                <td>{{ row.signee.captain_name || "–" }}</td>
                <td>{{ row.signee.locality || "–" }}</td>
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
          :disabled="!okRows.length"
          :loading="saving"
          @click="
            emit(
              'import',
              okRows.map((r) => r.signee),
            )
          "
          >{{ $t("import-page.import", { n: okRows.length }) }}</v-btn
        >
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { signeesFromCsv } from "@/utils/signees";

defineOptions({ name: "ImportSigneesDialog" });
const props = defineProps({
  // boats already signed in (their numbers are taken)
  signees: { type: Array, default: () => [] },
  saving: Boolean,
});
const emit = defineEmits(["import"]);
const open = defineModel({ type: Boolean, default: false });
const { t } = useI18n();

const file = ref(null);
const text = ref("");
const readError = ref("");

const rows = computed(() =>
  text.value ? signeesFromCsv(text.value, props.signees) : [],
);
const okRows = computed(() => rows.value.filter((r) => r.ok));

function rowStatus(row) {
  if (row.ok) return t("import-page.ok");
  if (row.errors.length) return t(row.errors[0]);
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
  }
});
</script>

<style scoped>
.import__table {
  max-height: 340px;
  overflow: auto;
}
</style>
