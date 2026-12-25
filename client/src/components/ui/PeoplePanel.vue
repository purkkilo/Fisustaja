<template>
  <!-- Who may work on a competition or a cup, and as what. Its owner adds
       and removes people; organizers see the list. -->
  <FsSection icon="mdi-account-multiple-outline" :title="$t('people.title')">
    <span class="fs-muted">{{ $t(`people.help-${kind}`) }}</span>

    <v-alert v-if="failed" type="error" variant="tonal">
      {{ $t("errors.load-failed") }}
      <template #append>
        <v-btn variant="text" @click="load">{{ $t("people.retry") }}</v-btn>
      </template>
    </v-alert>
    <template v-else-if="!people">
      <SkeletonBar height="24px" />
      <SkeletonBar height="24px" />
    </template>
    <template v-else>
      <ul class="people">
        <li>
          <strong>{{ people.owner.name }}</strong>
          <span class="fs-muted">{{ $t("people.owner") }}</span>
        </li>
        <li v-for="person in people.members" :key="person.user_id">
          <strong>{{ person.name }}</strong>
          <span v-if="canEdit" class="people__edit">
            <v-select
              :model-value="person.role"
              :items="roles"
              :aria-label="$t('people.role-of', { name: person.name })"
              :disabled="saving"
              density="compact"
              hide-details
              class="people__role"
              @update:model-value="(role) => save({ ...person, role })"
            />
            <v-btn
              icon="mdi-delete-outline"
              variant="text"
              size="small"
              color="error"
              :aria-label="$t('people.remove-one', { name: person.name })"
              :disabled="saving"
              @click="askRemove(person)"
            />
          </span>
          <span v-else class="fs-muted">{{ $t(`people.${person.role}`) }}</span>
        </li>
      </ul>

      <template v-if="cupPeople.length">
        <h3 class="people__heading">
          {{ $t("people.from-cup", { cup: people.cup.name }) }}
        </h3>
        <ul class="people">
          <li v-for="person in cupPeople" :key="person.user_id">
            <strong>{{ person.name }}</strong>
            <span class="fs-muted">{{ $t(`people.${person.role}`) }}</span>
          </li>
        </ul>
      </template>

      <form
        v-if="canEdit"
        class="people__form"
        novalidate
        @submit.prevent="add"
      >
        <h3 class="people__heading">{{ $t("people.add") }}</h3>
        <v-text-field
          v-model="name"
          :label="$t('people.username')"
          :error-messages="error ? $t(error) : ''"
          :hint="$t('people.username-hint')"
          persistent-hint
          autocomplete="off"
          autocapitalize="off"
          maxlength="200"
          @update:model-value="error = ''"
        />
        <v-select
          v-model="role"
          :items="roles"
          :label="$t('people.role')"
          :hint="$t(`people.${role}-help`)"
          persistent-hint
        />
        <v-btn
          type="submit"
          color="signing"
          prepend-icon="mdi-account-plus-outline"
          :loading="saving"
          >{{ $t("people.add") }}</v-btn
        >
      </form>
    </template>
  </FsSection>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { confirm } from "@/plugins/alerts";
import PeopleService from "@/services/PeopleService";
import { toast } from "@/composables/useToast";
import { MEMBER_ROLES, isOwner } from "@/utils/roles";
import FsSection from "./FsSection.vue";
import SkeletonBar from "../skeleton/SkeletonBar.vue";

const props = defineProps({
  // "competitions" or "cups"
  kind: { type: String, required: true },
  // the competition or cup, with the user's `role` in it
  item: { type: Object, required: true },
});
const { t } = useI18n();

const people = ref(null);
const failed = ref(false);
const saving = ref(false);
const name = ref("");
const role = ref("weigher");
const error = ref("");

const canEdit = computed(() => isOwner(props.item));
const roles = computed(() =>
  MEMBER_ROLES.map((value) => ({ value, title: t(`people.${value}`) })),
);
/** The cup's people, and its owner when that is someone else. */
const cupPeople = computed(() => {
  const { cup, owner } = people.value ?? {};
  if (!cup) return [];
  return [{ ...cup.owner, role: "owner" }, ...cup.members].filter(
    (person) => person.user_id !== owner.user_id,
  );
});

async function load() {
  failed.value = false;
  people.value = null;
  const id = props.item._id;
  try {
    const list = await PeopleService.list(props.kind, id);
    if (id === props.item._id) people.value = list;
  } catch (err) {
    console.error(err);
    failed.value = true;
  }
}

/** @returns {Promise<boolean>} did the change succeed? */
async function change(send, onError) {
  saving.value = true;
  try {
    people.value = await send(props.kind, props.item._id);
    return true;
  } catch (err) {
    onError(err);
    return false;
  } finally {
    saving.value = false;
  }
}
const failSaving = (err) => toast.failed(err, "errors.save-failed");

async function save(person, onError = failSaving) {
  const saved = await change(
    (kind, id) => PeopleService.save(kind, id, person),
    onError,
  );
  if (saved) toast.success("notification.updated");
  return saved;
}

async function add() {
  if (saving.value) return;
  error.value = name.value.trim() ? "" : "people.name-missing";
  if (error.value) return;
  const person = { name: name.value.trim(), role: role.value };
  const added = await save(person, (err) => {
    const code = err.response?.data?.code;
    if (["unknown-user", "already-owner"].includes(code)) {
      error.value = `people.${code}`;
    } else failSaving(err);
  });
  if (added) name.value = "";
}

function askRemove(person) {
  confirm(
    t("people.remove-help", { name: person.name }),
    t("people.remove"),
    "warning",
  )
    .then(() =>
      change(
        (kind, id) => PeopleService.remove(kind, id, person.user_id),
        failSaving,
      ),
    )
    .catch(() => {}); // cancelled
}

// the cup's people come and go with the cup
watch(() => [props.item._id, props.item.cup_id], load, { immediate: true });
</script>

<style scoped>
.people {
  list-style: none;
  margin: 0;
  padding: 0;
}
.people li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 4px 0;
}
.people li + li {
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.people strong {
  flex: 1 1 110px;
  min-width: 0;
  overflow-wrap: anywhere;
}
/* under the name when they don't fit next to it */
.people__edit {
  flex: 0 1 206px;
  display: flex;
  align-items: center;
  gap: 8px;
}
.people__heading {
  margin: 0;
  font-size: 16px;
}
.people__form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
</style>
