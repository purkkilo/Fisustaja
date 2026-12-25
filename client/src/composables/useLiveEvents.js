import { onScopeDispose, ref, toValue, watch } from "vue";

const RETRY_MS = 30000;

/**
 * Listens to the server's "change" messages (Server-Sent Events) and calls
 * `onChange` right away. A hidden page doesn't listen: browsers allow only
 * a few open connections, shared by all the tabs. When the page is shown it
 * connects again and catches up.
 *
 * The browser reconnects by itself after a dropped connection. When the
 * server refuses (an expired login, for example) this tries again later;
 * keep a slower timed refresh (useLivePolling) as the backup.
 *
 * @param {import("vue").MaybeRefOrGetter<string | null>} url null: don't listen
 * @param {() => unknown} onChange
 * @returns {{ connected: import("vue").Ref<boolean> }}
 */
export function useLiveEvents(url, onChange) {
  const connected = ref(false);
  let source = null;
  let retry = null;

  function close() {
    clearTimeout(retry);
    source?.close();
    source = null;
    connected.value = false;
  }

  function open() {
    close();
    const address = toValue(url);
    if (!address || document.hidden || typeof EventSource === "undefined")
      return;
    const current = (source = new EventSource(address));
    current.onopen = () => {
      connected.value = true;
      onChange(); // something may have happened before the connection was up
    };
    current.addEventListener("change", onChange);
    current.onerror = () => {
      connected.value = false;
      if (current.readyState !== EventSource.CLOSED) return; // it reconnects
      clearTimeout(retry);
      retry = setTimeout(open, RETRY_MS);
    };
  }

  const onVisibilityChange = () => (document.hidden ? close() : open());

  watch(() => toValue(url), open, { immediate: true });
  document.addEventListener("visibilitychange", onVisibilityChange);

  onScopeDispose(() => {
    close();
    document.removeEventListener("visibilitychange", onVisibilityChange);
  });

  return { connected };
}
