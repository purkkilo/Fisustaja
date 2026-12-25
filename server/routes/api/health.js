const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

/**
 * Is the server ready? The host asks this before it lets visitors in, and
 * restarts a server that keeps answering no. `ip` is the caller's own address
 * as the login limiter sees it, for checking TRUST_PROXY.
 */
router.get("/", (req, res) => {
  const ok = mongoose.connection.readyState === mongoose.STATES.connected;
  res.set("Cache-Control", "no-store");
  res.status(ok ? 200 : 503).json({ ok, ip: req.ip });
});

module.exports = router;
