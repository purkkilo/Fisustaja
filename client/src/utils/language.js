import { ref } from "vue";

/**
 * The app's language in the form dates and numbers are written with.
 * i18n.js keeps it up to date; use it instead of the browser's language.
 */
export const language = ref("fi-FI");

/**
 * The language the app opens in: Finnish until the user picks another one.
 * Earlier versions saved "en" on the first visit without asking, so English
 * counts only when it has been picked.
 * @param {{ lang?: string, langPicked?: boolean }} preferences
 */
export const openingLanguage = ({ lang, langPicked }, fallback = "fi") =>
  lang && (langPicked || lang === "fi") ? lang : fallback;
