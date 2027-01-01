<template>
  <!-- The server can't be reached: how old the data on the page is -->
  <div class="kept" :class="{ 'kept--boxed': boxed }" role="status">
    <v-icon icon="mdi-cloud-off-outline" />
    <div class="kept__text">
      <strong>{{ $t("offline.title", { time }) }}</strong>
      <span>{{ $t(text) }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps({
  at: { type: Date, required: true },
  boxed: Boolean, // inside a page, not across it
  text: { type: String, default: "offline.text" }, // a translation key
});
const { locale } = useI18n();

// the day too, unless it is today
const time = computed(() => {
  const today = props.at.toDateString() === new Date().toDateString();
  return props.at.toLocaleString(locale.value === "fi" ? "fi-FI" : "en-GB", {
    ...(today ? {} : { day: "numeric", month: "numeric" }),
    hour: "2-digit",
    minute: "2-digit",
  });
});
</script>

<style scoped>
.kept {
  display: flex;
  align-items: center;
  gap: 12px 16px;
  padding: 14px 40px;
  background: rgb(var(--v-theme-results-soft));
}
.kept__text {
  display: flex;
  flex-direction: column;
}
@media (max-width: 959px) {
  .kept {
    padding: 14px 16px;
  }
}
.kept--boxed {
  padding: 14px 20px;
  border-radius: 12px;
}
</style>
