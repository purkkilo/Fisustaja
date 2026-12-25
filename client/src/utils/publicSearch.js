// The search on the public competition and cup pages: every typed word has to
// be found somewhere, in any order ("kerimäki 2025").

const wordsOf = (typed) =>
  String(typed ?? "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

/** Are all the typed words in the text? Nothing typed: yes. */
export function matchesSearch(text, typed) {
  const lower = String(text ?? "").toLowerCase();
  return wordsOf(typed).every((word) => lower.includes(word));
}

/**
 * The text in parts, so that what was typed can be marked in it.
 * @returns {{ text: string, hit: boolean }[]}
 */
export function markSearch(text, typed) {
  const whole = String(text ?? "");
  const lower = whole.toLowerCase();
  const hits = new Array(whole.length).fill(false);
  for (const word of wordsOf(typed)) {
    let at = lower.indexOf(word);
    while (at !== -1) {
      hits.fill(true, at, at + word.length);
      at = lower.indexOf(word, at + word.length);
    }
  }
  const parts = [];
  for (let i = 0; i < whole.length; i++) {
    const part = parts.at(-1);
    if (part?.hit === hits[i]) part.text += whole[i];
    else parts.push({ text: whole[i], hit: hits[i] });
  }
  return parts;
}
