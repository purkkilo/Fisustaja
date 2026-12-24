import { watch } from "vue";
import { rememberSkeletonCount, skeletonCount } from "@/utils/skeletonCounts";

/**
 * How many placeholder rows a list gets while it loads: as many as it had
 * last time.
 * @param {string} key name of the list
 * @param {() => number | null} count its real length, null while loading
 * @param {{ fallback?: number, min?: number, max?: number }} options
 * @returns {number}
 */
export function useSkeletonCount(key, count, options) {
  const rows = skeletonCount(key, options);
  watch(
    count,
    (n) => {
      if (n !== null) rememberSkeletonCount(key, n);
    },
    { immediate: true },
  );
  return rows;
}
