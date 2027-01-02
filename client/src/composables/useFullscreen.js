import { onBeforeUnmount, onMounted, ref } from "vue";

const REST_MS = 3000;

/**
 * Showing an element in fullscreen. The controls hide when the mouse rests.
 * @param {import("vue").Ref<HTMLElement | null>} root
 * @param {{ inUse: () => boolean }} options inUse: the controls stay
 */
export function useFullscreen(root, { inUse }) {
  const isFullscreen = ref(false);
  const controlsVisible = ref(true);
  let hideTimer = null;

  function showControls() {
    controlsVisible.value = true;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (!inUse()) controlsVisible.value = false;
    }, REST_MS);
  }
  function onChange() {
    isFullscreen.value = !!document.fullscreenElement;
    showControls();
  }
  async function enterFullscreen() {
    try {
      await (root.value ?? document.documentElement).requestFullscreen();
    } catch (err) {
      console.error(err.message);
    }
  }

  onMounted(() => document.addEventListener("fullscreenchange", onChange));
  onBeforeUnmount(() => {
    clearTimeout(hideTimer);
    document.removeEventListener("fullscreenchange", onChange);
  });

  return { isFullscreen, controlsVisible, showControls, enterFullscreen };
}
