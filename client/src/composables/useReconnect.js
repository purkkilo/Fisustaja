import { onBeforeUnmount, toValue } from "vue";
import { useLivePolling } from "@/composables/useLivePolling";

const RETRY_MS = 10000;

/**
 * The page shows a copy kept on this device: ask the server again until it
 * answers.
 * @param {() => Promise<unknown>} refresh
 * @param {import("vue").MaybeRefOrGetter<boolean>} active
 */
export function useReconnect(refresh, active) {
  const onOnline = () => toValue(active) && refresh();
  useLivePolling(refresh, { active, intervalMs: RETRY_MS });
  window.addEventListener("online", onOnline);
  onBeforeUnmount(() => window.removeEventListener("online", onOnline));
}
