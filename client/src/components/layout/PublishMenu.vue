<template>
  <!-- The one place to publish results and to finish the competition.
       Other pages link here with ?publish=1, which opens the menu. -->
  <v-menu
    v-model="open"
    :close-on-content-click="false"
    location="bottom end"
    max-width="360"
  >
    <template #activator="{ props: activator }">
      <v-btn
        v-bind="activator"
        class="publish-menu__btn"
        variant="flat"
        :prepend-icon="competition.isPublic ? 'mdi-earth' : 'mdi-lock-outline'"
        append-icon="mdi-chevron-down"
        :loading="updating"
        >{{
          competition.isPublic
            ? $t("publish-menu.public")
            : $t("publish-menu.private")
        }}</v-btn
      >
    </template>
    <v-card class="publish-menu" :title="$t('settings-page.publishing')">
      <v-card-text class="d-flex flex-column ga-4">
        <div>
          <v-switch
            :model-value="!!competition.isPublic"
            :label="$t('settings-page.public-label')"
            :disabled="updating || competition.isTest"
            color="signing"
            inset
            hide-details
            @update:model-value="setPublic"
          />
          <span class="fs-muted text-body-medium">{{
            competition.isTest
              ? $t("test-mark.not-public")
              : $t("settings-page.public-help")
          }}</span>
        </div>
        <div>
          <v-switch
            :model-value="isFinal(competition)"
            :label="$t('settings-page.finished-label')"
            :disabled="updating"
            color="results"
            inset
            hide-details
            @update:model-value="setFinished"
          />
          <span class="fs-muted text-body-medium"
            >{{
              competition.isTest
                ? $t("test-mark.not-counted")
                : $t("settings-page.finished-help")
            }}
            {{ $t("lock.finish-help") }}</span
          >
        </div>
        <ShareLinkButton
          :to="{ name: 'PublicResults', params: { id: competition._id } }"
          :title="competition.name"
          :text="$t('share.public-link')"
          :disabled="!competition.isPublic"
          :disabled-hint="$t('share.publish-first')"
        />
      </v-card-text>
    </v-card>
  </v-menu>
</template>

<script setup>
import { ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useCompetitionPublishing } from "@/composables/useCompetitionPublishing";
import ShareLinkButton from "@/components/ui/ShareLinkButton.vue";
import { isFinal } from "@/utils/competitionStatus";

defineOptions({ name: "PublishMenu" });
defineProps({
  competition: { type: Object, required: true },
});

const route = useRoute();
const router = useRouter();
const { updating, setPublic, setFinished } = useCompetitionPublishing();
const open = ref(false);

// ?publish=1 opens the menu once; the flag is taken out of the address
watch(
  () => route.query.publish,
  (flag) => {
    if (!flag) return;
    open.value = true;
    const query = { ...route.query };
    delete query.publish;
    router.replace({ query });
  },
  { immediate: true },
);
</script>

<style scoped>
.publish-menu__btn {
  background: rgba(255, 255, 255, 0.14) !important;
  color: #ffffff !important;
}
</style>
