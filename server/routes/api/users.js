const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const User = require("../../models/User");
const Competition = require("../../models/Competition");
const Cup = require("../../models/Cup");
const { parseObjectId } = require("../../utils/query");
const { ok, mutated, fail } = require("../../utils/responses");
const { requireAuth, requireAdmin } = require("../../middleware/auth");
const { isDuplicateKeyError } = require("../../utils/boatNumbers");
const loginLimiter = require("../../utils/loginLimiter");
const { sameName, userByName } = require("../../utils/userByName");
const {
  ACCESS,
  ACCESS_COOKIE,
  REFRESH,
  REFRESH_COOKIE,
  publicUser,
  hasSession,
  startSession,
  extendSession,
  endSession,
  setAuthCookies,
  clearAuthCookies,
  verifyToken,
} = require("../../utils/authCookies");

const MAX_FIELD_LENGTH = 200;
const MIN_PASSWORD_LENGTH = 8;

/** Trimmed string, or null when missing, not a string or too long. */
function text(value, { trim = true } = {}) {
  if (typeof value !== "string") return null;
  const result = trim ? value.trim() : value;
  return result && result.length <= MAX_FIELD_LENGTH ? result : null;
}

const tooShort = (password) => password.length < MIN_PASSWORD_LENGTH;
const failTooShort = (res) =>
  res.status(400).json({
    success: false,
    msg: `The password needs at least ${MIN_PASSWORD_LENGTH} characters`,
    code: "password-too-short",
  });

const unauthorized = (res) =>
  res.status(401).json({ error: "Unauthorized access", success: false });

/**
 * @route POST api/users/register
 * @desc Register a user (admin only)
 */
router.post("/register", requireAdmin, async (req, res, next) => {
  try {
    const name = text(req.body?.name);
    const email = text(req.body?.email);
    const password = text(req.body?.password, { trim: false });
    if (!name || !email || !password) {
      return res
        .status(400)
        .json({ success: false, msg: "Name, email and password are required" });
    }
    if (tooShort(password)) return failTooShort(res);

    if (await User.exists({ email })) {
      return res.status(409).json({ msg: "Email is already in use!" });
    }
    if (await User.exists({ name: sameName(name) })) {
      return res.status(409).json({ msg: "Username is already taken!" });
    }

    const hash = await bcrypt.hash(password, 10);
    await User.create({
      name,
      email,
      password: hash,
      is_admin: req.body.is_admin === true || req.body.is_admin === "true",
    });
    return res
      .status(201)
      .json({ success: true, msg: "User is now registered." });
  } catch (err) {
    // registered twice at the same moment
    if (isDuplicateKeyError(err)) {
      const msg = err.keyPattern?.email
        ? "Email is already in use!"
        : "Username is already taken!";
      return res.status(409).json({ msg });
    }
    return next(err);
  }
});

/**
 * @route POST api/users/login
 * @desc Login; sets HttpOnly access + refresh cookies
 */
router.post("/login", async (req, res, next) => {
  try {
    const name = text(req.body?.name);
    const password = text(req.body?.password, { trim: false });
    if (!name || !password) {
      return res
        .status(400)
        .json({ msg: "Username and password are required", success: false });
    }

    // asked first: a database that doesn't answer isn't a failed login
    const user = await userByName(name);
    const wait = loginLimiter.attempt(req, name);
    if (wait) {
      res.set("Retry-After", String(wait));
      return res
        .status(429)
        .json({ msg: "Too many login attempts", success: false });
    }

    const isMatch = user
      ? await bcrypt.compare(password, user.password)
      : false;
    if (!isMatch) {
      // Same answer for unknown user and wrong password
      return res
        .status(401)
        .json({ msg: "Incorrect username or password", success: false });
    }

    loginLimiter.reset(req, name);
    const sid = await startSession(user);
    setAuthCookies(res, user, sid);
    return res.status(200).json({
      success: true,
      user: publicUser(user),
      msg: "You are now logged in!",
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * @route POST api/users/logout
 * @desc End this browser's session and clear the cookies
 */
router.post("/logout", async (req, res, next) => {
  try {
    const payload =
      verifyToken(req.cookies?.[REFRESH_COOKIE], REFRESH) ||
      verifyToken(req.cookies?.[ACCESS_COOKIE], ACCESS);
    if (payload?.sid) await endSession(payload._id, payload.sid);
    clearAuthCookies(res);
    return res.status(200).json({ success: true, msg: "Logged out" });
  } catch (err) {
    clearAuthCookies(res);
    return next(err);
  }
});

/**
 * @route GET api/users/me
 * @desc Current user from access cookie
 */
router.get("/me", requireAuth, (req, res) => {
  res.json({ success: true, user: publicUser(req.user) });
});

/**
 * @route POST api/users/refresh
 * @desc New cookies from a valid refresh cookie; is_admin always from DB
 */
router.post("/refresh", async (req, res, next) => {
  try {
    const payload = verifyToken(req.cookies?.[REFRESH_COOKIE], REFRESH);
    const user = payload && (await User.findById(payload._id));
    if (
      !user ||
      !hasSession(user, payload.sid) ||
      !(await extendSession(user, payload.sid))
    ) {
      clearAuthCookies(res);
      return unauthorized(res);
    }

    setAuthCookies(res, user, payload.sid);
    return res.status(200).json({
      success: true,
      user: publicUser(user),
      msg: "Token refreshed!",
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * @route GET api/users/
 * @desc List users (admin only)
 */
router.get("/", requireAdmin, async (req, res, next) => {
  try {
    const users = await User.find({});
    return res.json({ users: users.map(publicUser) });
  } catch (err) {
    return next(err);
  }
});

/**
 * Is it the logged-in user's password? Sends the response when it isn't.
 * Guessing it is limited like logging in.
 */
async function confirmPassword(req, res, password) {
  const { user } = req;
  const wait = loginLimiter.attempt(req, user.name);
  if (wait) {
    res.set("Retry-After", String(wait));
    fail(res, 429, "Too many attempts");
    return false;
  }
  if (!(await bcrypt.compare(password, user.password))) {
    res.status(400).json({
      success: false,
      error: "The current password is wrong",
      code: "wrong-password",
    });
    return false;
  }
  loginLimiter.reset(req, user.name);
  return true;
}

/**
 * @route PUT api/users/me/email
 * @desc Change your own email: { current, email }. Answers { success, user }.
 */
router.put("/me/email", requireAuth, async (req, res, next) => {
  const failUsed = () =>
    res.status(409).json({
      success: false,
      error: "Email is already in use",
      code: "email-used",
    });
  try {
    const { user } = req;
    const current = text(req.body?.current, { trim: false });
    const email = text(req.body?.email);
    if (!current || !email) {
      return fail(res, 400, "The password and the email are required");
    }
    if (!/^[^\s@]+@[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        error: "The email isn't an address",
        code: "invalid-email",
      });
    }
    if (!(await confirmPassword(req, res, current))) return;
    if (await User.exists({ email, _id: { $ne: user._id } })) return failUsed();
    await User.updateOne({ _id: user._id }, { $set: { email } });
    return ok(res, {
      success: true,
      user: publicUser(await User.findById(user._id)),
    });
  } catch (err) {
    // taken by another user at the same moment
    return isDuplicateKeyError(err) ? failUsed() : next(err);
  }
});

/**
 * @route PUT api/users/me/password
 * @desc Change your own password: { current, password }. Logs out the
 *   user's other browsers.
 */
router.put("/me/password", requireAuth, async (req, res, next) => {
  try {
    const { user } = req;
    const current = text(req.body?.current, { trim: false });
    const password = text(req.body?.password, { trim: false });
    if (!current || !password) {
      return fail(res, 400, "The current and the new password are required");
    }
    if (tooShort(password)) return failTooShort(res);

    if (!(await confirmPassword(req, res, current))) return;

    const session = verifyToken(req.cookies?.[ACCESS_COOKIE], ACCESS);
    await User.updateOne(
      { _id: user._id },
      {
        $set: { password: await bcrypt.hash(password, 10) },
        $pull: { sessions: { sid: { $ne: session?.sid ?? "" } } },
      },
    );
    return mutated(res);
  } catch (err) {
    return next(err);
  }
});

/** Another user, or null after sending the response. */
async function requireOtherUser(req, res) {
  const id = parseObjectId(req.params.id);
  if (!id) {
    fail(res, 400, "Invalid id");
    return null;
  }
  if (String(id) === String(req.user._id)) {
    fail(res, 400, "You can't do this to yourself");
    return null;
  }
  const user = await User.findById(id);
  if (!user) fail(res, 404, "Not found");
  return user;
}

/**
 * @route PUT api/users/:id/password
 * @desc Give a user a new password: { password } (admin only). Logs the user
 *   out everywhere.
 */
router.put("/:id/password", requireAdmin, async (req, res, next) => {
  try {
    const user = await requireOtherUser(req, res);
    if (!user) return;
    const password = text(req.body?.password, { trim: false });
    if (!password) return fail(res, 400, "The password is required");
    if (tooShort(password)) return failTooShort(res);

    await User.updateOne(
      { _id: user._id },
      { $set: { password: await bcrypt.hash(password, 10), sessions: [] } },
    );
    return mutated(res);
  } catch (err) {
    return next(err);
  }
});

/**
 * @route DELETE api/users/:id
 * @desc Remove a user (admin only). The user's competitions and cups move
 *   to the admin, and the ones shared with the user are no longer. Answers { success, competitions, cups }: how many moved.
 */
router.delete("/:id", requireAdmin, async (req, res, next) => {
  try {
    const user = await requireOtherUser(req, res);
    if (!user) return;
    // logged out first, so nothing new is made while moving the old ones
    await User.updateOne({ _id: user._id }, { $set: { sessions: [] } });
    const owned = { user_id: String(user._id) };
    const moved = { $set: { user_id: String(req.user._id) } };
    const [competitions, cups] = await Promise.all([
      Competition.updateMany(owned, moved),
      Cup.updateMany(owned, moved),
    ]);
    const shared = { "members.user_id": owned.user_id };
    const without = { $pull: { members: owned } };
    await Promise.all([
      Competition.updateMany(shared, without),
      Cup.updateMany(shared, without),
    ]);
    await User.deleteOne({ _id: user._id });
    return ok(res, {
      success: true,
      competitions: competitions.matchedCount,
      cups: cups.matchedCount,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
