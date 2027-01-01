// Where a competition's or a cup's results come from: a link (source_url)
// and a remark (source_note), for the ones collected from elsewhere. Both are
// optional and shown on the public pages.
const { requireAuth } = require("../middleware/auth");
const { inTurn } = require("./inTurn");
const { ok, fail } = require("./responses");

// changed only through PUT /:id/source, which checks them
const SOURCE_FIELDS = ["source_url", "source_note"];
const MAX_URL = 500;
const MAX_NOTE = 300;

/** The address if it is a web page; "javascript:" and such are not. */
function webAddress(text) {
  const url = URL.canParse(text) ? new URL(text) : null;
  return ["http:", "https:"].includes(url?.protocol) ? url.href : null;
}

/**
 * @param {{ source_url?: string, source_note?: string }} body missing and
 *   empty are the same: none
 * @returns {{ source?: object, error?: string }}
 */
function cleanSource(body) {
  const { source_url = "", source_note = "" } = body ?? {};
  if (typeof source_url !== "string" || typeof source_note !== "string") {
    return { error: "source_url and source_note must be text" };
  }
  const link = source_url.trim();
  const note = source_note.trim();
  if (note.length > MAX_NOTE) return { error: "The note is too long" };
  const url = link && webAddress(link);
  if (url === null || url.length > MAX_URL) {
    return { error: "source_url must be a web address" };
  }
  return { source: { source_url: url, source_note: note } };
}

/** A copy without the source, for the routes that don't check it. */
function withoutSource(item) {
  const copy = { ...item };
  for (const field of SOURCE_FIELDS) delete copy[field];
  return copy;
}

/**
 * PUT /:id/source { source_url, source_note }: for the organizers, and also
 * when the competition is locked, as the results don't change. Answers with
 * what was saved.
 * @param {Function} requireAccess requireCupAccess or
 *   requireCompetitionAccess
 * @param {(id: unknown) => void} [onChange]
 */
function addSourceRoute(router, Model, requireAccess, onChange = () => {}) {
  router.put("/:id/source", requireAuth, (req, res, next) =>
    inTurn(req.params.id, async () => {
      const doc = await requireAccess(req, res, req.params.id);
      if (!doc) return;
      const { source, error } = cleanSource(req.body);
      if (error) return fail(res, 400, error);
      await Model.updateOne({ _id: doc._id }, { $set: source });
      onChange(doc._id);
      return ok(res, source);
    }).catch(next),
  );
}

module.exports = {
  SOURCE_FIELDS,
  cleanSource,
  withoutSource,
  addSourceRoute,
};
