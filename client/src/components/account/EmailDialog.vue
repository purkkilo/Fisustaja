<template>
  <!-- Change your own email: asks the password -->
  <v-dialog
    v-model="open"
    max-width="460"
    :aria-label="$t('email-dialog.title')"
  >
    <v-card class="email" :title="$t('email-dialog.title')">
      <form novalidate @submit.prevent="submit">
        <v-card-text class="d-flex flex-column ga-5 pt-1">
          <ErrorList :errors="errors" />
          <v-text-field
            v-model="email"
            :label="$t('email-dialog.new')"
            name="email"
            type="email"
            autocomplete="email"
            maxlength="200"
            hide-details="auto"
            autofocus
          />
          <!-- tells the browser's password manager whose password this is -->
          <input
            type="text"
            autocomplete="username"
            :value="store.user?.name"
            hidden
          />
          <v-text-field
            v-model="current"
            :label="$t('password')"
            :hint="$t('email-dialog.why-password')"
            persistent-hint
            name="current-password"
            type="password"
            autocomplete="current-password"
            maxlength="40"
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
            >{{ $t("email-dialog.save") }}</v-btn
          >
        </v-card-actions>
      </form>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { ref, watch } from "vue";
import { useMainStore } from "@/store";
import { toast } from "@/composables/useToast";
import { emailErrors, passwordSaveError } from "@/utils/password";
import UserService from "@/services/UserService";
import ErrorList from "../ErrorList.vue";

const open = defineModel({ type: Boolean, default: false });
const store = useMainStore();

const email = ref("");
const current = ref("");
const errors = ref([]);
const saving = ref(false);

watch(open, () => {
  email.value = current.value = "";
  errors.value = [];
});

async function submit() {
  if (saving.value) return;
  errors.value = emailErrors({ email: email.value, current: current.value });
  if (errors.value.length) return;

  saving.value = true;
  try {
    store.setSession(
      await UserService.changeEmail(current.value, email.value.trim()),
    );
    toast.success("email-dialog.saved");
    open.value = false;
  } catch (err) {
    errors.value = [passwordSaveError(err)];
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
/* in line with the text and the fields */
.email :deep(.v-card-item) {
  padding-inline: 16px;
}
</style>
