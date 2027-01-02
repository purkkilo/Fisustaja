/** Consistent JSON responses for every route. */

function ok(res, data, status = 200) {
  if (data === undefined) {
    return res.status(status).json({ success: true });
  }
  return res.status(status).json(data);
}

function created(res, data) {
  return res.status(201).json({ success: true, data });
}

function mutated(res) {
  return res.status(200).json({ success: true });
}

/**
 * A refused request. The error is for developers; the app shows its own text
 * by the status or by `code`.
 * @param {{ code?: string }} [details] sent along with the error
 */
function fail(res, status, error, details) {
  return res.status(status).json({ success: false, error, ...details });
}

module.exports = { ok, created, mutated, fail };
