// Language and dark theme, remembered in localStorage "preferences".
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useMainStore } from "@/store";
import { readPreferences } from "@/utils/pdfPreferences";

export function usePreferences() {
  const store = useMainStore();
  const { locale } = useI18n();

  function save() {
    localStorage.setItem(
      "preferences",
      JSON.stringify({
        ...readPreferences(), // the PDF settings are there too
        isDark: store.isDark,
        lang: locale.value,
      }),
    );
  }

  function setLocale(lang) {
    locale.value = lang;
    save();
  }

  function setDark(isDark) {
    store.isDark = isDark;
    save();
  }

  const toggleLocale = () => setLocale(locale.value === "en" ? "fi" : "en");
  const toggleDark = () => setDark(!store.isDark);

  return {
    locale,
    isDark: computed(() => store.isDark),
    setLocale,
    setDark,
    toggleLocale,
    toggleDark,
  };
}
