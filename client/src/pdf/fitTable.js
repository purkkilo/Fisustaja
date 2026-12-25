// Makes wide tables (a cup with many competitions) fit on the page.

// 8.5 pt text becomes 6 pt: smaller is hard to read on paper
const SMALLEST = 0.7;

/**
 * How much smaller must the text be so that no word or number is split?
 * Names wrap between words, so each column needs room for its longest word.
 * @param {string[]} head the column titles
 * @param {Array[]} body the rows
 * @param {number} width room for the table
 * @param {number} padding of a cell, left and right together
 * @param {(word: string, bold: boolean) => number} measure width of a word
 * @returns {{ scale: number, split: boolean }} split: too wide even when
 *   small, the last columns must go to another page
 */
export function fitTable(head, body, width, padding, measure) {
  const longest = (value, bold) =>
    Math.max(
      ...String(value ?? "")
        .split(/[ \n]+/)
        .map((word) => measure(word, bold)),
    );
  const needed = head.reduce(
    (sum, title, i) =>
      sum +
      padding +
      Math.max(longest(title, true), ...body.map((r) => longest(r[i], false))),
    0,
  );
  const scale = Math.min(1, (width * 0.99) / needed);
  return scale < SMALLEST ? { scale: 1, split: true } : { scale, split: false };
}
