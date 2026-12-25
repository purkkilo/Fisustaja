import { nextTick, reactive } from "vue";

// One toast for the whole app, rendered by <AppToast> in App.vue. Any
// component or composable can show it:
//   toast.success("notification.updated")
//   toast.error("errors.in-saving")
//   toast.success("saved", { action: { text: "undo", onClick: undo } })
// `text` is a translation key (or plain text); `params` fill its {slots}.

const state = reactive({
  open: false,
  text: "",
  params: null,
  type: "success", // "success" | "error"
  action: null, // { text, onClick }
  timeout: 2800,
  id: 0, // changes on every show, so the same message can be shown again
});

/** Keys that read as errors (the old NotificationBar's guess). */
export function looksLikeError(text = "") {
  return (
    text.startsWith("errors.") ||
    text.includes("failed") ||
    text.includes("not-matching") ||
    text.includes("something-wrong")
  );
}

/**
 * Show a toast. Without `type` it is guessed from the key.
 * @param {string} text translation key or plain text
 * @param {{ type?: "success"|"error", params?: object, action?: { text: string, onClick: () => unknown }, timeout?: number }} [options]
 */
export function showToast(text, options = {}) {
  const type = options.type ?? (looksLikeError(text) ? "error" : "success");
  state.text = text;
  state.params = options.params ?? null;
  state.type = type;
  state.action = options.action ?? null;
  state.timeout =
    options.timeout ?? (options.action ? 6000 : type === "error" ? 6000 : 2800);
  state.id += 1;
  // close first so an open toast restarts its timer with the new message
  state.open = false;
  const id = state.id;
  nextTick(() => {
    if (state.id === id) state.open = true;
  });
}

export function hideToast() {
  state.open = false;
}

/** Did the server refuse a change because the competition is finished? */
export const isLockedError = (err) =>
  err?.response?.data?.code === "competition-locked";

/**
 * Translation key for a failed request: a known server message, or the
 * given fallback. Also logs the error for debugging.
 */
export function errorKey(err, fallback = "errors.in-saving") {
  if (err) console.error(err.response?.data?.error || err.message || err);
  if (!err?.response) return err ? "errors.network" : fallback;
  if (isLockedError(err)) return "lock.refused";
  // no longer shared with the user, or with a smaller role
  if (err.response.status === 403) return "people.refused";
  return fallback;
}

export const toast = {
  success: (text, options = {}) =>
    showToast(text, { ...options, type: "success" }),
  error: (text, options = {}) => showToast(text, { ...options, type: "error" }),
  /** Error toast for a failed request (network errors get their own text). */
  failed: (err, fallback = "errors.in-saving") =>
    showToast(errorKey(err, fallback), { type: "error" }),
};

export function useToast() {
  return { state, toast, showToast, hideToast };
}
