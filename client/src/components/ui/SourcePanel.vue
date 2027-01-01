<template>
  <!-- The link to where a competition's or a cup's results are from, and a
       remark about it. Saved by itself: it can change when the competition
       is locked. -->
  <FsSection icon="mdi-file-document-outline" :title="$t('source.title')">
    <span class="fs-muted">{{ $t("source.help") }}</span>
    <form class="source-form" novalidate @submit.prevent="save">
      <v-text-field
        v-model="form.source_url"
        :label="$t('source.link')"
        placeholder="https://"
        type="url"
        inputmode="url"
        maxlength="500"
        autocomplete="off"
        :error-messages="badLink ? $t('source.bad-link') : ''"
        hide-details="auto"
        @update:model-value="badLink = false"
      />
      <v-textarea
        v-model="form.source_note"
        :label="$t('source.note')"
        :hint="$t('source.note-hint')"
        persistent-hint
        maxlength="300"
        counter="300"
        rows="2"
        auto-grow
      />
      <v-btn
        type="submit"
        color="signing"
        variant="tonal"
        prepend-icon="mdi-check"
        :disabled="!changed"
        :loading="saving"
        >{{ $t("source.save") }}</v-btn
      >
    </form>
  </FsSection>
</template>

<script setup>
import { computed, reactive, ref, watch } from "vue";
import SourceService from "@/services/SourceService";
import { toast } from "@/composables/useToast";
import { useUnsavedChanges } from "@/composables/useUnsavedChanges";
import { sourceLink, sourceOf } from "@/utils/source";
import FsSection from "./FsSection.vue";

const props = defineProps({
  // "competitions" or "cups"
  kind: { type: String, required: true },
  item: { type: Object, required: true },
});
/** saved: { source_url, source_note } as the server has them */
const emit = defineEmits(["saved"]);

const form = reactive(sourceOf(null));
const saving = ref(false);
const badLink = ref(false);

const changed = computed(() => {
  const now = sourceOf(props.item);
  return Object.keys(now).some((key) => (form[key] ?? "").trim() !== now[key]);
});
useUnsavedChanges(changed);

watch(
  () => props.item._id,
  () => {
    Object.assign(form, sourceOf(props.item));
    badLink.value = false;
  },
  { immediate: true },
);

async function save() {
  if (saving.value || !changed.value) return;
  badLink.value = !!form.source_url?.trim() && !sourceLink(form.source_url);
  if (badLink.value) return;
  saving.value = true;
  try {
    const source = await SourceService.save(props.kind, props.item._id, form);
    emit("saved", source);
    Object.assign(form, source);
    toast.success("notification.updated");
  } catch (err) {
    toast.failed(err, "errors.save-failed");
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.source-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
</style>
