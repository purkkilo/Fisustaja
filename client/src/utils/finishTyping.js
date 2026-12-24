import { nextTick } from "vue";

/**
 * Leaves the field being typed in, so that an unfinished name in it (a
 * combobox adds it when left) is there when the form is saved.
 */
export async function finishTyping() {
  document.activeElement?.blur();
  await nextTick();
}
