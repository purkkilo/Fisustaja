import { ref, watch } from "vue";
import {
  getPdfInkSaver,
  getPdfLandscape,
  setPdfInkSaver,
  setPdfLandscape,
} from "@/utils/pdfPreferences";

// shared by every page with a PDF button, and remembered
const isLandscape = ref(getPdfLandscape());
const inkSaver = ref(getPdfInkSaver());
watch(isLandscape, (value) => setPdfLandscape(value));
watch(inkSaver, (value) => setPdfInkSaver(value));

/** What is chosen in PdfSettingsMenu. */
export function usePdfSettings() {
  return { isLandscape, inkSaver };
}
