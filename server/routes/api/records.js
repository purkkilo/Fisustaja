// The records and history of the public results, for all visitors.
const express = require("express");
const { ok } = require("../../utils/responses");
const { keptRecords } = require("../../utils/records");
const router = express.Router();

router.get("/", async (req, res, next) => {
  try {
    return ok(res, await keptRecords());
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
