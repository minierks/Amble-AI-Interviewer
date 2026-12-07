/**
 * Shareable candidate reports.
 *
 *  POST   /api/interviews/:id/share   (interviewer) → create the share link (or return the existing one)
 *  DELETE /api/interviews/:id/share   (interviewer) → revoke it
 *  GET    /api/shared/:token          (public)      → read-only candidate report
 *  GET    /api/shared/:token/pdf      (public)      → candidate report PDF
 */
const express = require("express");
const { v4: uuidv4 } = require("uuid");
const { protect, requireRole } = require("../middleware/auth.middleware");
const interviewModel = require("../models/interview.model");
const reportModel = require("../models/report.model");
const ApiError = require("../utils/ApiError");

const ownerRouter = express.Router({ mergeParams: true });
const publicRouter = express.Router();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const loadOwned = async (req) => {
  const interview = UUID_RE.test(req.params.id) ? await interviewModel.getInterviewById(req.params.id) : null;
  if (!interview) throw ApiError.notFound("Interview not found.");
  if (interview.interviewer_id !== req.user.id) throw ApiError.forbidden("Access denied.");
  return interview;
};

ownerRouter.post("/share", protect, requireRole("interviewer"), async (req, res, next) => {
  try {
    const interview = await loadOwned(req);
    const token = interview.report_share_token
      || (await interviewModel.setReportShareToken(interview.id, uuidv4())).report_share_token;
    res.json({ success: true, data: { token, path: `/shared/${token}` } });
  } catch (err) {
    next(err);
  }
});

ownerRouter.delete("/share", protect, requireRole("interviewer"), async (req, res, next) => {
  try {
    const interview = await loadOwned(req);
    await interviewModel.setReportShareToken(interview.id, null);
    res.json({ success: true, data: { revoked: true } });
  } catch (err) {
    next(err);
  }
});

const loadShared = async (token) => {
  const interview = UUID_RE.test(token || "") ? await interviewModel.getInterviewByShareToken(token) : null;
  if (!interview) throw ApiError.notFound("This shared report link is invalid or has been revoked.");
  return interview;
};

publicRouter.get("/:token", async (req, res, next) => {
  try {
    const interview = await loadShared(req.params.token);
    const report = await reportModel.getCandidateReport(interview.id);
    res.json({
      success: true,
      data: {
        candidateName: interview.candidate_name,
        interviewerName: interview.interviewer_name,
        profession: interview.profession,
        experienceLevel: interview.experience_level,
        date: interview.ended_at || interview.created_at,
        report: report
          ? {
              status: report.status,
              overallScore: report.overall_score != null ? parseFloat(report.overall_score) : null,
              recommendation: report.recommendation,
              reportJson: report.report_json,
              errorMessage: report.status === "failed" ? "The report could not be generated." : report.error_message,
            }
          : { status: "not_started", reportJson: null },
      },
    });
  } catch (err) {
    next(err);
  }
});

publicRouter.get("/:token/pdf", async (req, res, next) => {
  try {
    const interview = await loadShared(req.params.token);
    const report = await reportModel.getCandidateReport(interview.id);
    if (!report || report.status !== "completed") throw new ApiError("The report is not ready yet.", 409);
    const { getCandidateReportPdf } = require("../services/pdf/pdf.service");
    const { pdfBuffer, filename } = await getCandidateReportPdf(interview.id);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Length", pdfBuffer.length);
    res.status(200).send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

module.exports = { ownerRouter, publicRouter };
