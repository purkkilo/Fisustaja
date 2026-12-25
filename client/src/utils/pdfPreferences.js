// PDF options remembered in localStorage. Kept apart from the PDF code so
// dialogs can read them without loading jsPDF.

export function readPreferences() {
  try {
    return JSON.parse(localStorage.getItem("preferences") || "{}") || {};
  } catch {
    return {};
  }
}

function savePreference(key, value) {
  localStorage.setItem(
    "preferences",
    JSON.stringify({ ...readPreferences(), [key]: value }),
  );
}

/** Ink saver: black-and-white PDFs for printing. */
export const getPdfInkSaver = () => !!readPreferences().pdfInkSaver;
export const setPdfInkSaver = (value) => savePreference("pdfInkSaver", !!value);

/** Pages on their side: room for wide tables. */
export const getPdfLandscape = () => !!readPreferences().pdfLandscape;
export const setPdfLandscape = (value) =>
  savePreference("pdfLandscape", !!value);
