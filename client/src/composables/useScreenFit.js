import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";

const ROWS = 10; // until the screen has been measured
const SIDE_ROWS = 4;

/**
 * How many rows like the list's fit in `space` pixels: each row is its
 * height plus the gap to the next (measured from two rows), and the last
 * row needs no gap below it.
 */
function rowsThatFit(list, selector, space) {
  // offsets, not rects: rows may be mid-animation (moved by a transform)
  const [first, second] = list.querySelectorAll(selector);
  const height = first.offsetHeight;
  const step = second ? second.offsetTop - first.offsetTop : height * 1.25;
  return Math.floor((space + (step - height)) / step);
}

/** A row's top on the page, without the transform of its animation. */
function rowTop(row) {
  const parent = row.offsetParent;
  return parent
    ? parent.getBoundingClientRect().top + row.offsetTop
    : row.getBoundingClientRect().top;
}

const textSize = (element) => parseFloat(getComputedStyle(element).fontSize);

/**
 * How much fits on the big screen. It measures what is marked in the page:
 * data-fit-area (the overview's list: data-fit-list, data-fit-row), data-side
 * (the lists next to it: data-side-list, data-side-after) and data-all-area
 * (every placement at once).
 * @param {import("vue").Ref<HTMLElement | null>} root the screen
 * @param {{ ready: () => boolean, onRows: () => void,
 *   again: import("vue").WatchSource[] }} options
 *   ready: there is something to measure; onRows: the number of rows on a
 *   page changed; again: measures again when one of these changes
 */
export function useScreenFit(root, { ready, onRows, again }) {
  const rows = ref(ROWS); // of the overview's list on a page
  const sideRows = ref(SIDE_ROWS); // of the latest weighings
  const listWidth = ref(0); // of the overview, in ems of its own text (0.9em)
  const allRoom = ref({ width: 0, height: 0, text: 16 }); // see fitColumns()
  // lists stay hidden until the first measurement, so the rows don't jump
  const measured = ref(false);
  const find = (selector) => root.value?.querySelector(selector);

  function measureList() {
    const area = find("[data-fit-area]");
    if (!area) return;
    listWidth.value = area.clientWidth / (textSize(root.value) * 0.9);
  }

  function measureRows() {
    const area = find("[data-fit-area]");
    // not a list that is fading out (a page or row count just changed)
    const list = area?.querySelector('[data-fit-list]:not([class*="-leave-"])');
    const row = list?.querySelector("[data-fit-row]");
    if (!area || !list || !row) {
      // nothing to fit: a view without a list, or one with no rows yet
      if (ready() && (!area || area.querySelector(".screen__none"))) {
        measured.value = true;
      }
      return;
    }
    // with breathing room above the footer
    const space = area.getBoundingClientRect().bottom - rowTop(row) - 4;
    const fits = Math.max(3, rowsThatFit(list, "[data-fit-row]", space));
    if (fits !== rows.value) {
      rows.value = fits;
      onRows();
      // shown once a measurement confirms the count (the first time the
      // unmeasured list is still fading away)
      return;
    }
    measured.value = true;
  }

  function measureSide() {
    const side = find("[data-side]");
    const list = side?.querySelector("[data-side-list]");
    if (!list?.querySelector("li")) return;
    const after = side.querySelector("[data-side-after]");
    const gap = parseFloat(getComputedStyle(side).rowGap) || 0;
    const space =
      side.getBoundingClientRect().bottom -
      list.getBoundingClientRect().top -
      (after ? after.getBoundingClientRect().height + gap : 0);
    sideRows.value = Math.min(6, Math.max(1, rowsThatFit(list, "li", space)));
  }

  function measureAllRoom() {
    const area = find("[data-all-area]");
    if (!area) return;
    allRoom.value = {
      width: area.clientWidth,
      height: area.clientHeight,
      text: textSize(root.value),
    };
  }

  const measure = () => {
    measureList();
    measureRows();
    measureSide();
    measureAllRoom();
  };
  // again after a new view has faded in (out-in transition)
  const remeasure = () => {
    nextTick(() => requestAnimationFrame(measure));
    setTimeout(measure, 900);
  };
  // rows too: check the new count once its page is in
  watch([rows, ...again], remeasure);

  let resizeObserver = null;
  onMounted(() => {
    resizeObserver = new ResizeObserver(remeasure);
    if (root.value) resizeObserver.observe(root.value);
    remeasure();
  });
  onBeforeUnmount(() => resizeObserver?.disconnect());

  return { rows, sideRows, listWidth, allRoom, measured };
}
