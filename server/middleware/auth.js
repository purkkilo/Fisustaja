const passport = require("passport");
const { fail } = require("../utils/responses");

function authenticate(req, res, next, onResult) {
  passport.authenticate("jwt", { session: false }, (err, user) => {
    if (err) return next(err);
    onResult(user || null);
  })(req, res, next);
}

function requireAuth(req, res, next) {
  authenticate(req, res, next, (user) => {
    if (!user) {
      return fail(res, 401, "Unauthorized access");
    }
    req.user = user;
    return next();
  });
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (!req.user?.is_admin) {
      return fail(res, 403, "Admin access required");
    }
    return next();
  });
}

/** Sets req.user when a valid session exists; never rejects. */
function optionalAuth(req, res, next) {
  authenticate(req, res, next, (user) => {
    if (user) req.user = user;
    return next();
  });
}

/** Auth required unless the request is explicitly for public data. */
function requireAuthUnlessPublic(req, res, next) {
  if (req.query.isPublic === "true") return optionalAuth(req, res, next);
  return requireAuth(req, res, next);
}

module.exports = {
  requireAuth,
  requireAdmin,
  optionalAuth,
  requireAuthUnlessPublic,
};
