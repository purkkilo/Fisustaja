<template>
  <!-- A new password: your own (asks the current one), or an admin gives one
       to `user` -->
  <v-dialog v-model="open" max-width="460" :aria-label="title">
    <v-card class="password" :title="title">
      <form novalidate @submit.prevent="submit">
        <v-card-text class="d-flex flex-column ga-5 pt-1">
          <p class="fs-muted">
            {{
              $t(user ? "password-dialog.help-other" : "password-dialog.help")
            }}
          </p>
          <ErrorList :errors="errors" />
          <!-- tells the browser's password manager whose password this is -->
          <input
            type="text"
            autocomplete="username"
            :value="(user ?? store.user)?.name"
            hidden
          />
          <v-text-field
            v-if="!user"
            v-model="current"
            :label="$t('password-dialog.current')"
            name="current-password"
            type="password"
            autocomplete="current-password"
            maxlength="40"
            hide-details="auto"
            autofocus
          />
          <v-text-field
            v-model="password"
            :label="$t('password-dialog.new')"
            name="new-password"
            :type="showPassword ? 'text' : 'password'"
            autocomplete="new-password"
            maxlength="40"
            :hint="$t('password-dialog.hint', { n: MIN_PASSWORD_LENGTH })"
            persistent-hint
            :append-inner-icon="showPassword ? 'mdi-eye-off' : 'mdi-eye'"
            :autofocus="!!user"
            @click:append-inner="showPassword = !showPassword"
          />
          <v-text-field
            v-if="!showPassword"
            v-model="again"
            :label="$t('password-dialog.again')"
            name="new-password-again"
            type="password"
            autocomplete="new-password"
            maxlength="40"
            hide-details="auto"
          />
        </v-card-text>
        <v-card-actions class="pa-4">
          <v-spacer />
          <v-btn variant="text" @click="open = false">{{ $t("cancel") }}</v-btn>
          <v-btn
            type="submit"
            color="signing"
            variant="flat"
            prepend-icon="mdi-check"
            :loading="saving"
            >{{ $t("password-dialog.save") }}</v-btn
          >
        </v-card-actions>
      </form>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useMainStore } from "@/store";
import { toast } from "@/composables/useToast";
import { MIN_PASSWORD_LENGTH, passwordErrors } from "@/utils/password";
import UserService from "@/services/UserService";
import ErrorList from "../ErrorList.vue";

const open = defineModel({ type: Boolean, default: false });
const props = defineProps({
  user: { type: Object, default: null },
});

const { t } = useI18n();
const title = computed(() =>
  props.user
    ? t("password-dialog.title-other", { name: props.user.name })
    : t("password-dialog.title"),
);

const store = useMainStore();
const current = ref("");
const password = ref("");
const again = ref("");
const showPassword = ref(false);
const errors = ref([]);
const saving = ref(false);

watch(open, () => {
  current.value = password.value = again.value = "";
  errors.value = [];
  // the admin passes the password on, so show it
  showPassword.value = !!props.user;
});

async function submit() {
  if (saving.value) return;
  errors.value = passwordErrors({
    current: props.user ? undefined : current.value,
    password: password.value,
    // a visible password isn't typed twice
    again: showPassword.value ? password.value : again.value,
  });
  if (errors.value.length) return;

  saving.value = true;
  try {
    if (props.user) {
      await UserService.resetPassword(props.user._id, password.value);
      toast.success("password-dialog.saved-other", {
        params: { name: props.user.name },
      });
    } else {
      await UserService.changePassword(current.value, password.value);
      toast.success("password-dialog.saved");
    }
    open.value = false;
  } catch (err) {
    errors.value = [errorOf(err)];
  } finally {
    saving.value = false;
  }
}

function errorOf(err) {
  if (!err.response) return "errors.network";
  if (err.response.status === 429) return "errors.too-many-attempts";
  if (err.response.data?.code === "wrong-password")
    return "errors.wrong-password";
  if (err.response.data?.code === "password-too-short")
    return "errors.password-too-short";
  return "errors.something-wrong";
}
</script>

<style scoped>
/* in line with the text and the fields */
.password :deep(.v-card-item) {
  padding-inline: 16px;
}
</style>
