const express = require("express");

const healthRoutes      = require("./health.routes");
const authRoutes        = require("./auth.routes");
const interviewRoutes   = require("./interview.routes");
const transcriptRoutes  = require("./transcript.routes");
const reportRoutes      = require("./report.routes");
const analyticsRoutes   = require("./analytics.routes");

const router = express.Router();

router.use("/health",              healthRoutes);
// Profession tracks + experience levels (public, used by the create-interview form)
router.get("/professions", (req, res) => {
  res.json({ success: true, data: require("../config/professions").getCatalog() });
});
router.use("/auth",                authRoutes);
router.use("/practice",            require("./practice.routes")); // AI mock interviews (students)
router.use("/interviews",          interviewRoutes);
// Mounted under /interviews/:id — all use mergeParams
router.use("/interviews/:id",      transcriptRoutes);
router.use("/interviews/:id",      reportRoutes);
router.use("/interviews/:id",      analyticsRoutes);
// Shareable candidate reports (owner creates/revokes; anyone with the link can view)
const shareRoutes = require("./share.routes");
router.use("/interviews/:id",      shareRoutes.ownerRouter);
router.use("/shared",              shareRoutes.publicRouter);

module.exports = router;