<template>
  <!-- /profile: who is logged in, the look of the app and the account -->
  <div class="fs-page profile">
    <div class="profile__head">
      <UserAvatar :name="store.user?.name" :size="60" />
      <PageHead
        :eyebrow="$t('profile.title')"
        :title="store.user?.name"
        :subtitle="`${role} · ${store.user?.email}`"
        tone="muted"
      />
    </div>

    <FsSection icon="mdi-palette-outline" :title="$t('profile.look')" flush>
      <div class="profile__row">
        <div class="profile__label">
          <strong>{{ $t("profile.language") }}</strong>
        </div>
        <PillTabs
          :model-value="locale"
          :items="languages"
          :label="$t('profile.language')"
          @update:model-value="setLocale"
        />
      </div>
      <div class="profile__row">
        <div class="profile__label">
          <strong>{{ $t("profile.theme") }}</strong>
        </div>
        <PillTabs
          :model-value="isDark ? 'dark' : 'light'"
          :items="themes"
          :label="$t('profile.theme')"
          @update:model-value="(theme) => setDark(theme === 'dark')"
        />
      </div>
      <p class="profile__note fs-muted">{{ $t("profile.look-help") }}</p>
    </FsSection>

    <FsSection
      icon="mdi-account-lock-outline"
      :title="$t('profile.account')"
      flush
    >
      <div class="profile__row">
        <div class="profile__label">
          <strong>{{ $t("email") }}</strong>
          <span class="fs-muted profile__email">{{ store.user?.email }}</span>
        </div>
        <v-btn
          variant="outlined"
          height="40"
          prepend-icon="mdi-email-edit-outline"
          @click="emailOpen = true"
          >{{ $t("email-dialog.title") }}</v-btn
        >
      </div>
      <div class="profile__row">
        <div class="profile__label">
          <strong>{{ $t("password") }}</strong>
          <span class="fs-muted">{{ $t("profile.password-help") }}</span>
        </div>
        <v-btn
          variant="outlined"
          height="40"
          prepend-icon="mdi-lock-reset"
          @click="passwordOpen = true"
          >{{ $t("password-dialog.title") }}</v-btn
        >
      </div>
      <div class="profile__row">
        <div class="profile__label">
          <strong>{{ $t("profile.this-device") }}</strong>
          <span class="fs-muted">{{ $t("profile.logout-help") }}</span>
        </div>
        <v-btn
          variant="outlined"
          height="40"
          prepend-icon="mdi-logout"
          @click="logout"
          >{{ $t("shell.logout") }}</v-btn
        >
      </div>
    </FsSection>
    <EmailDialog v-model="emailOpen" />
    <PasswordDialog v-model="passwordOpen" />
  </div>
</template>

<script setup>
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useMainStore } from "@/store";
import { useLogout } from "@/composables/useLogout";
import { usePreferences } from "@/composables/usePreferences";
import EmailDialog from "../components/account/EmailDialog.vue";
import PasswordDialog from "../components/account/PasswordDialog.vue";
import UserAvatar from "../components/account/UserAvatar.vue";
import FsSection from "../components/ui/FsSection.vue";
import PageHead from "../components/ui/PageHead.vue";
import PillTabs from "../components/ui/PillTabs.vue";

const store = useMainStore();
const { t } = useI18n();
const { locale, isDark, setLocale, setDark } = usePreferences();
const logout = useLogout();

const emailOpen = ref(false);
const passwordOpen = ref(false);

const role = computed(() =>
  store.isAdmin ? t("shell.admin-role") : t("shell.user-role"),
);
// each language by its own name: you find yours in any of them
const languages = [
  { value: "fi", label: "Suomi" },
  { value: "en", label: "English" },
];
const themes = computed(() => [
  { value: "light", label: t("profile.light"), icon: "mdi-weather-sunny" },
  { value: "dark", label: t("profile.dark"), icon: "mdi-weather-night" },
]);
</script>

<style scoped>
.profile {
  max-width: 840px;
}
.profile__head {
  display: flex;
  align-items: center;
  gap: 18px;
}
.profile__head .page-head {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.profile__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 20px;
  padding: 16px 24px;
}
.profile__row + .profile__row {
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.profile__label {
  flex: 1 1 220px;
  display: flex;
  flex-direction: column;
}
.profile__email {
  overflow-wrap: anywhere;
}
.profile__note {
  margin: 0;
  padding: 0 24px 12px;
  font-size: 14px;
}
</style>
