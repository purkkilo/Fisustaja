<template>
  <!-- /c/:id/signing: the boat list and the add/edit form side by side -->
  <div class="fs-page">
    <ErrorList :errors="errors" />
    <div class="signing">
      <SigneesTable
        class="signing__list"
        :signees="signees"
        :loading="refreshing"
        :is-team-competition="isTeamCompetition"
        :selected-id="selectedId"
        :clash-number="clashState.clash?.boat_number ?? null"
        :locked="locked"
        @select="openSignee"
        @export="exportCsv"
        @import="importOpen = true"
        @refresh="refresh"
      />
      <!-- what was typed stays, and is back when the competition is opened -->
      <SigneeForm
        v-if="!locked"
        id="signee-form"
        v-model:form="form"
        class="signing__form"
        :editing="editing"
        :next-number="nextNumber()"
        :clash="clashState"
        :other-boat="otherBoat"
        :replacing="!!replaceTarget"
        :notification="notification"
        :recent="recent"
        :teams="teams"
        :is-team-competition="isTeamCompetition"
        :has-cup="!!cup"
        :saving="saving"
        @save="save"
        @clear="resetForm"
        @delete="remove"
        @search-cup="searchCup"
        @use-next="form.boat_number = nextNumber()"
        @replace="replaceTarget = clashState.clash"
        @edit-existing="openSignee(clashState.clash)"
      />
    </div>
    <ImportSigneesDialog
      v-model="importOpen"
      :signees="signees"
      :species="store.competition?.fishes"
      :saving="saving"
      @import="importCsv"
      @template="downloadTemplate"
    />
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onScopeDispose, ref, watch } from "vue";
import { useMainStore } from "@/store";
import { confirm } from "@/plugins/alerts";
import { t } from "@/i18n";
import { useRoute } from "vue-router";
import { useSigning } from "@/composables/useSigning";
import { useLiveCompetition } from "@/composables/useLiveCompetition";
import { useUnsavedChanges } from "@/composables/useUnsavedChanges";
import {
  boatNumberClash,
  boatOfCaptain,
  emptySigneeForm,
  normalizeSignee,
  signeeFormChanged,
  signeeToForm,
} from "@/utils/signees";
import { isFinal } from "@/utils/competitionStatus";
import { readDraft, removeDraft, saveDraft } from "@/utils/draft";
import { downloadCsv, toCsv } from "@/utils/csv";
import { templateColumns } from "@/utils/importCsv";
import ErrorList from "../components/ErrorList.vue";
import SigneeForm from "../components/signing/SigneeForm.vue";
import SigneesTable from "../components/signing/SigneesTable.vue";
import ImportSigneesDialog from "../components/signing/ImportSigneesDialog.vue";
import { showToast as notify } from "@/composables/useToast";

defineOptions({ name: "Signing" });
const route = useRoute();
const store = useMainStore();

const {
  refreshing,
  saving,
  busy,
  cup,
  signees,
  teams,
  isTeamCompetition,
  load,
  refresh: refreshQuietly,
  nextNumber,
  findByBoatNumber,
  findById,
  findFromCup,
  saveSignee,
  importBoats,
  deleteSignee,
} = useSigning();

const form = ref(emptySigneeForm());
// _id of the signee being edited, null when adding a new one
const selectedId = ref(null);
// the boat as it is saved (empty when adding), to notice unsaved changes
const savedForm = ref(emptySigneeForm());
// set when the user chose to overwrite the boat that has the typed number
const replaceTarget = ref(null);
const errors = ref([]);
const notification = ref(null);

// finished: the boats can only be looked at
const locked = computed(() => isFinal(store.competition));

const editing = computed(() =>
  selectedId.value ? findById(selectedId.value) : null,
);
const hasUnsaved = computed(() =>
  signeeFormChanged(form.value, savedForm.value, !!selectedId.value),
);
const { confirmDiscard } = useUnsavedChanges(hasUnsaved);

// Kept in the browser as it is typed, so a reload or a crash doesn't lose
// it. Leaving the page after the "unsaved" question forgets it.
const id = String(route.params.id);
watch(
  () =>
    hasUnsaved.value && {
      user_id: store.user?._id,
      boat_id: selectedId.value,
      form: { ...form.value },
    },
  (draft) => {
    if (draft) saveDraft("signing", id, draft);
    else removeDraft("signing", id);
  },
);
onScopeDispose(() => {
  // when the session ended it is still there after logging in again
  if (store.logged_in) removeDraft("signing", id);
});

/** Puts what was typed before a reload back in the form. */
function restoreDraft() {
  if (locked.value) return;
  const draft = readDraft("signing", id, store.user?._id);
  const boat = draft?.boat_id ? findById(draft.boat_id) : {};
  if (!draft || !boat) return;
  fillForm(boat, null);
  form.value = draft.form;
  notify("signing-page.draft-restored", { timeout: 6000 });
}

const clashState = computed(() =>
  boatNumberClash(signees.value, form.value.boat_number, selectedId.value),
);
// the captain is in another boat already, also when this replaces a boat
const otherBoat = computed(() =>
  boatOfCaptain(
    signees.value,
    form.value.captain_name,
    selectedId.value ?? replaceTarget.value?._id,
  ),
);
// newest first (the store keeps boats in the order they were added)
const recent = computed(() =>
  [...(store.competition?.signees ?? [])].reverse().slice(0, 3),
);

// a different number cancels a pending "replace"
watch(
  () => form.value.boat_number,
  () => (replaceTarget.value = null),
);

// confirm() rejects on cancel
const ask = (message, title) =>
  confirm(message, title, "question").catch(() => false);

function showErrors(keys) {
  errors.value = keys;
  nextTick(() =>
    document.getElementById("error-list")?.scrollIntoView({
      behavior: "smooth",
    }),
  );
}

function focusNumber() {
  nextTick(() => document.getElementById("boat-number")?.focus());
}

function resetForm() {
  form.value = { ...emptySigneeForm(), boat_number: nextNumber() };
  savedForm.value = emptySigneeForm();
  selectedId.value = null;
  replaceTarget.value = null;
  errors.value = [];
  notification.value = null;
  focusNumber();
}

function fillForm(signee, message) {
  const saved = signee._id ? (findById(signee._id) ?? signee) : null;
  savedForm.value = saved ? signeeToForm(saved) : emptySigneeForm();
  form.value = signeeToForm(signee);
  selectedId.value = signee._id ?? null;
  replaceTarget.value = null;
  errors.value = [];
  notification.value = message;
}

function searchCup() {
  if (!form.value.boat_number) {
    notification.value = "notification.empty-boat-number";
    return;
  }
  const fromCup = findFromCup(form.value.boat_number);
  if (!fromCup) {
    notification.value = "notification.no-signee-found";
    return;
  }
  // Already signed into this competition: edit that signee
  const signed = findByBoatNumber(form.value.boat_number);
  fillForm(
    {
      ...fromCup,
      crew: fromCup.crew?.length ? fromCup.crew : signed?.crew,
      starting_place: signed?.starting_place,
      _id: signed?._id,
    },
    "notification.found-from-cup",
  );
}

/** Opens a boat in the form, unless the user stays with unsaved changes. */
async function openSignee(signee) {
  if (locked.value) return;
  if (signee._id !== selectedId.value) {
    if (!(await confirmDiscard())) return;
    fillForm(signee, null);
  }
  showForm();
}

// From far down the list the form is off the screen: bring it into view
async function showForm() {
  await nextTick();
  const el = document.getElementById("signee-form");
  const { top } = el?.getBoundingClientRect() ?? {};
  if (top < 0 || top > window.innerHeight / 2) {
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

async function save() {
  const { errors: invalid, signee } = normalizeSignee(form.value);
  if (invalid.length) {
    form.value.team = signee.team;
    return showErrors(invalid);
  }
  if (clashState.value.status === "blocked") {
    return showErrors(["errors.number-used"]);
  }
  if (clashState.value.status === "confirm-replace" && !replaceTarget.value) {
    return;
  }
  errors.value = [];

  const existing = replaceTarget.value ?? editing.value;
  const { error, conflict, queued } = await saveSignee(signee, existing);
  if (error) {
    // the form keeps what was typed
    notify(error, { type: "error" });
    return showErrors([error]);
  }
  const params = { n: signee.boat_number };
  if (conflict) notify("signing-page.conflict", { type: "error", params });
  else if (queued) notify("signing-page.queued", { params });
  else notify(existing ? "boat-updated" : "boat-added");
  resetForm();
}

async function remove() {
  const signee = editing.value;
  if (!signee) return showErrors(["errors.no-boat-selected"]);
  const ok = await ask(
    `${t("signing-delete-confirm")}: (${signee.boat_number}) ${signee.captain_name}?`,
    t("button.delete-signee"),
  );
  if (!ok) return;
  if (await deleteSignee(signee)) {
    notify("boat-removed");
    resetForm();
  }
}

/** "Kevätkisa-2026-<what>.csv" */
function fileName(what) {
  const name = (store.competition?.name || "kilpailu").replace(
    /[^\p{L}\p{N}]+/gu,
    "-",
  );
  return `${name}-${what}.csv`;
}

function exportCsv() {
  const columns = [
    { key: "boat_number", title: t("boat-number") },
    { key: "captain_name", title: t("captain-name") },
    { key: "temp_captain_name", title: t("temp-captain-name") },
    { key: "locality", title: t("locality-team") },
    { key: "starting_place", title: t("starting-place") },
  ];
  if (isTeamCompetition.value) columns.push({ key: "team", title: t("team") });
  downloadCsv(fileName(t("signees")), toCsv(signees.value, columns));
}

/** The boats that aren't weighed, with empty columns for their catches. */
function downloadTemplate() {
  downloadCsv(
    fileName(t("results")),
    toCsv(
      signees.value.filter((boat) => !boat.returned),
      templateColumns(store.competition, t),
    ),
  );
}

const importOpen = ref(false);

async function importCsv(boats) {
  const { weighed, error } = await importBoats(boats);
  if (error) {
    notify(error, { type: "error" });
    return;
  }
  importOpen.value = false;
  notify(weighed ? "import-page.done-weighed" : "import-page.done", {
    params: { n: boats.length, weighed },
  });
  if (!selectedId.value) form.value.boat_number = nextNumber();
}

async function refresh() {
  await load();
  if (!selectedId.value) form.value.boat_number = nextNumber();
}

// Boats signed on other laptops show up without a manual refresh
useLiveCompetition(() => store.competition, refreshQuietly, busy);

// CompetitionLayout has loaded the boats: show them at once, then fetch the
// cup's boats, and the list again unless it was loaded just now
onMounted(async () => {
  resetForm();
  restoreDraft();
  await load(id, { opening: true });
  if (!selectedId.value && !hasUnsaved.value) {
    form.value.boat_number = nextNumber();
  }
});
</script>

<style scoped>
.fs-page {
  container: signing / inline-size;
}
.signing {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  align-items: flex-start;
}
.signing__list {
  flex: 2 1 560px;
  min-width: 0;
}
.signing__form {
  flex: 1 1 360px;
  min-width: 0;
  /* below the phone's top bar when scrolled to */
  scroll-margin-top: calc(var(--v-layout-top, 0px) + 12px);
}
/* no room side by side: the form first, not under a long list of boats */
@container signing (max-width: 943px) {
  .signing__form {
    order: -1;
    flex-basis: 100%;
  }
}
</style>
