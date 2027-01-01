// Where a competition's or a cup's results are from: source_url and
// source_note, both optional.

const KINDS = [
  [/\.pdf$/i, "PDF"],
  [/\.(png|jpe?g|webp)$/i, "image"],
  [/\.(xlsx?|ods|csv)$/i, "table"],
];

/**
 * The link to show, or null if the address isn't one of a web page.
 * @param {string} [address]
 * @returns {{ href: string, site: string, kind: string } | null} `kind`:
 *   "PDF", "image", "table" or ""
 */
export function sourceLink(address) {
  const text = (address ?? "").trim();
  const url = URL.canParse(text) ? new URL(text) : null;
  if (!["http:", "https:"].includes(url?.protocol)) return null;
  return {
    href: url.href,
    site: url.hostname.replace(/^www\./, ""),
    kind: KINDS.find(([pattern]) => pattern.test(url.pathname))?.[1] ?? "",
  };
}

/** Only the source's fields, empty ones as "". */
export const sourceOf = (item) => ({
  source_url: item?.source_url ?? "",
  source_note: item?.source_note ?? "",
});
