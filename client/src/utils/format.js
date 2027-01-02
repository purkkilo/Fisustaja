import { language } from "./language";

// Dates and numbers follow the app's language, not the browser's.

/** "24.12.2026" */
export function formatDate(date) {
  return new Date(date).toLocaleDateString(language.value);
}

/** "8.00" */
export function formatTime(date) {
  return new Date(date).toLocaleTimeString(language.value, {
    hour: "numeric",
    minute: "2-digit",
  });
}

/** "24.12.2026 8.00" */
export const formatDateTime = (date) =>
  `${formatDate(date)} ${formatTime(date)}`;

/** "15 425" */
export function formatNumber(n) {
  return Number(n || 0).toLocaleString(language.value);
}

/** "40 cm"; empty when a species has none ("0"). */
export function minSizeText(minsize) {
  return Number(minsize) > 0 ? `${minsize} cm` : "";
}

export function validateTime(input) {
  return /^([0-1]?[0-9]|2[0-4]):([0-5][0-9])(:[0-5][0-9])?$/.test(input);
}

// Capitalize all the words in given string. Takes account all the characters like "-", "'" etc.
export function capitalize_words(str) {
  return str.replace(
    /(?:^|\s|['`‘’.-])[^\x60^\x7B-\xDF](?!(\s|$))/g,
    function (txt) {
      return txt.toUpperCase();
    },
  );
}

// For naming the pdf, replace certain characters
export function replaceAll(string, search, replace) {
  return string.split(search).join(replace);
}

// Custom range function for for loop, with recursion which is more efficient
export function* range(start, end) {
  yield start;
  if (start === end) return;
  yield* range(start + 1, end);
}

export function sortBy(field, isAscending) {
  return function (a, b) {
    if (isAscending) {
      return (b[field] < a[field]) - (b[field] > a[field]);
    } else {
      return (b[field] > a[field]) - (b[field] < a[field]);
    }
  };
}
