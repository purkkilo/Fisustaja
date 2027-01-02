<template>
  <!-- /privacy: what personal data is kept and why. When the app starts to
       keep, show or send something new, this page has to tell about it. -->
  <div class="fs-page privacy">
    <PageHead
      :title="$t('privacy-page.title')"
      :subtitle="$t('privacy-page.lead')"
    />
    <div class="fs-panel privacy__text">
      <section v-for="key in SECTIONS" :key="key">
        <h2>{{ $t(`privacy-page.${key}.title`) }}</h2>
        <p
          v-for="paragraph in $t(`privacy-page.${key}.text`).split('\n')"
          :key="paragraph"
        >
          {{ paragraph }}
        </p>
        <p v-if="key === 'who'">
          <template v-if="CONTACT">
            {{ $t("privacy-page.contact") }}
            <a :href="`mailto:${CONTACT}`">{{ CONTACT }}</a>
          </template>
          <template v-else>{{ $t("privacy-page.no-contact") }}</template>
        </p>
        <p v-if="key === 'rights'">
          <a
            href="https://tietosuoja.fi"
            target="_blank"
            rel="noopener noreferrer"
            >{{ $t("privacy-page.complaint")
            }}<v-icon
              icon="mdi-open-in-new"
              size="16"
              class="ml-1"
              :aria-label="$t('source.new-tab')"
              role="img"
          /></a>
        </p>
      </section>
      <p class="fs-muted">
        {{ $t("privacy-page.updated", { date: formatDate(UPDATED) }) }}
      </p>
    </div>
  </div>
</template>

<script setup>
import PageHead from "@/components/ui/PageHead.vue";
import { formatDate } from "@/utils/format";

defineOptions({ name: "Privacy" });

// change this with the text
const UPDATED = "2027-01-02T12:00:00";
// shown to everyone; empty: the page tells to ask the organizer
const CONTACT = import.meta.env.VITE_CONTACT_EMAIL;
const SECTIONS = [
  "who",
  "what",
  "from",
  "public",
  "why",
  "where",
  "long",
  "device",
  "rights",
];
</script>

<style scoped>
.privacy {
  max-width: 820px;
  margin: 0 auto;
}
.privacy__text {
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding: 24px;
  overflow-wrap: anywhere;
}
.privacy__text h2 {
  margin: 0 0 6px;
  font-size: 20px;
}
.privacy__text p {
  margin: 0;
  max-width: 70ch;
  line-height: 1.6;
}
.privacy__text p + p {
  margin-top: 8px;
}
.privacy__text a {
  font-weight: 700;
  color: rgb(var(--v-theme-results));
}
</style>
