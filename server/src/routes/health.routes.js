const express = require("express");
const { pool } = require("../config/db");

const router = express.Router();

router.get("/live", (req, res) => {
  res.status(200).json({ success: true, status: "live" });
});

router.get("/", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.status(200).json({ success: true, status: "ready" });
  } catch {
    res.status(503).json({ success: false, status: "not_ready" });
  }
});

module.exports = router;