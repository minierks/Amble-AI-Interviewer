const path = require("path");
const fs = require("fs");
const { v4: uuidv4 } = require("uuid");
const { PDFParse } = require("pdf-parse"); // pdf-parse v2 API

const interviewModel = require("../../models/interview.model");
const resumeModel = require("../../models/resume.model");
const audioModel = require("../../models/audio.model");
const roomService = require("../socket/room.service");
const { getIO } = require("../../sockets/socket");
const ApiError = require("../../utils/ApiError");
const professions = require("../../config/professions");
const userModel = require("../../models/user.model");
const mailer = require("../email/mailer");
const env = require("../../config/env");
const storage = require("../storage/cloudinary.storage");

/** Validate optional profession / level input; returns snake_case DB fields. */
const readTrack = ({ profession, experienceLevel }, { required = false } = {}) => {
  const out = {};
  if (profession !== undefined || required) {
    const p = profession ?? professions.DEFAULT_PROFESSION;
    if (!professions.isValidProfession(p)) throw ApiError.badRequest(`Unknown profession: ${p}`);
    out.profession = p;
  }
  if (experienceLevel !== undefined || required) {
    const l = experienceLevel ?? professions.DEFAULT_LEVEL;
    if (!professions.isValidLevel(l)) throw ApiError.badRequest(`Unknown experience level: ${l}`);
    out.experience_level = l;
  }
  return out;
};

/** Public join URL. Prefer the page the interviewer is using, unless that is localhost. */
const buildJoinLink = (joinToken, clientOrigin = null) => {
  let requestOrigin = null;
  try {
    requestOrigin = clientOrigin ? new URL(clientOrigin).origin : null;
  } catch {
    requestOrigin = null;
  }
  const isHttpOrigin = requestOrigin && ["http:", "https:"].includes(new URL(requestOrigin).protocol);
  const baseUrl = requestOrigin && (env.CORS_ORIGINS.includes(requestOrigin) || (env.NODE_ENV !== "production" && isHttpOrigin))
    ? requestOrigin
    : env.CLIENT_URL;
  return `${baseUrl.replace(/\/$/, "")}/interview/join/${joinToken}`;
};

const sameEmail = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

/** "mansi.sharma@gmail.com" -> "ma***@gmail.com" (shown on the public join page). */
const maskEmail = (email) => {
  const [local = "", domain = ""] = String(email || "").split("@");
  if (!domain) return "";
  return `${local.slice(0, Math.min(2, Math.max(1, local.length - 1)))}***@${domain}`;
};

/**
 * Email the join link to the candidate and record the outcome on the interview.
 * Never throws: a failed email must not undo creating the interview.
 */
const sendInvite = async (interview, clientOrigin = null) => {
  try {
    const interviewer = await userModel.findUserById(interview.interviewer_id);
    const result = await mailer.sendInterviewInvite({
      to: interview.candidate_email,
      candidateName: interview.candidate_name,
      interviewerName: interviewer?.name || "Your interviewer",
      interviewerEmail: interviewer?.email,
      role: interview.job_description,
      joinLink: buildJoinLink(interview.join_token, clientOrigin),
    });
    const saved = await interviewModel.setInviteStatus(interview.id, result.status, result.error || null);
    return { ...saved, invite_status: result.status, invite_error: result.error || null };
  } catch (error) {
    console.error(`📧 Invite for interview ${interview.id} failed: ${error.message}`);
    return { invite_status: "failed", invite_error: "The invite email couldn't be sent." };
  }
};

/**
 * Create a new interview (body validated by the `createInterview` Zod schema).
 * Interviews held in the built-in room email the join link to the candidate.
 */
const createInterview = async (interviewerId, body, clientOrigin = null) => {
  const { candidateName, candidateEmail, jobDescription } = body;

  // Validate input
  if (!candidateName || !candidateEmail || !jobDescription) {
    throw ApiError.badRequest("candidateName, candidateEmail, and jobDescription are required");
  }
  const track = readTrack(body, { required: true });
  const source = body.source === "extension" ? "extension" : "web";

  let interview = await interviewModel.createInterview({
    interviewer_id: interviewerId,
    candidate_name: candidateName,
    candidate_email: candidateEmail,
    job_description: jobDescription,
    join_token: uuidv4(),
    ...track,
    source,
  });

  // Google Meet / Zoom interviews (extension) have no join link to send.
  if (source === "web") {
    interview = { ...interview, ...(await sendInvite(interview, clientOrigin)) };
  }

  return { interview, joinLink: buildJoinLink(interview.join_token, clientOrigin) };
};

/** POST /interviews/:id/invite: send the invite email again. */
const resendInvite = async (interviewId, interviewerId, clientOrigin = null) => {
  const interview = await interviewModel.getInterviewById(interviewId);
  if (!interview) throw ApiError.notFound("Interview not found");
  if (interview.interviewer_id !== interviewerId) throw ApiError.forbidden("Access denied");
  if (interview.source === "extension") {
    throw ApiError.badRequest("This interview runs on Google Meet / Zoom, so there is no join link to email.");
  }
  if (interview.status !== "scheduled") {
    throw ApiError.badRequest("Invites can only be sent before the interview starts.");
  }
  const sentAt = interview.invite_sent_at ? new Date(interview.invite_sent_at).getTime() : 0;
  const wait = Math.ceil((60_000 - (Date.now() - sentAt)) / 1000);
  if (interview.invite_status === "sent" && wait > 0) {
    throw new ApiError(`The invite was just sent. You can resend it in ${wait}s.`, 429);
  }
  const result = await sendInvite(interview, clientOrigin);
  if (result.invite_status === "failed") throw new ApiError(result.invite_error, 502);
  return result;
};

/**
 * Get paginated & filtered interviews for logged-in user (role-aware)
 */
const getAllInterviews = async (user, options = {}) => {
  const userId = typeof user === "object" ? user.id : user;
  const role = typeof user === "object" ? user.role : "interviewer";
  const email = typeof user === "object" ? user.email : null;

  return await interviewModel.getPaginatedInterviews({
    userId,
    role,
    email,
    search: options.search || "",
    status: options.status || "all",
    reportStatus: options.reportStatus || "all",
    sort: options.sort || "newest",
    page: options.page || 1,
    limit: options.limit || 20,
  });
};

/**
 * Get single interview by ID — verifies authorization (Interviewer or Candidate)
 */
const getInterviewById = async (interviewId, user) => {
  const interview = await interviewModel.getInterviewById(interviewId);

  if (!interview) {
    throw ApiError.notFound("Interview not found");
  }

  if (!canAccessInterview(interview, user)) {
    throw ApiError.forbidden("Access denied");
  }

  return interview;
};

/**
 * True when the user is the interview's interviewer, or the student who claimed it.
 */
const canAccessInterview = (interview, user) => {
  if (!interview || !user) return false;
  if (user.role === "interviewer") return interview.interviewer_id === user.id;
  if (user.role === "candidate") return interview.candidate_id === user.id;
  return false;
};

/**
 * Update interview — verifies ownership before updating
 */
const updateInterview = async (interviewId, interviewerId, updates, clientOrigin = null) => {
  const interview = await interviewModel.getInterviewById(interviewId);

  if (!interview) {
    throw ApiError.notFound("Interview not found");
  }

  if (interview.interviewer_id !== interviewerId) {
    throw ApiError.forbidden("Access denied");
  }

  const emailChanged = updates.candidateEmail !== undefined && !sameEmail(updates.candidateEmail, interview.candidate_email);
  if (emailChanged && interview.status !== "scheduled") {
    throw ApiError.badRequest("The candidate email can't be changed after the interview has started.");
  }

  let updated = await interviewModel.updateInterview(interviewId, {
    candidate_name: updates.candidateName,
    candidate_email: updates.candidateEmail,
    job_description: updates.jobDescription,
    ...readTrack(updates),
  });

  // New email: the link now belongs to the new address, so unlink any student
  // who claimed it and send the invite to the new address.
  if (emailChanged) {
    if (updated.candidate_id) await interviewModel.clearCandidate(interviewId);
    updated = { ...updated, candidate_id: null };
    if (updated.source !== "extension") updated = { ...updated, ...(await sendInvite(updated, clientOrigin)) };
  }

  return updated;
};

/**
 * Delete interview — verifies ownership before deleting
 */
const deleteInterview = async (interviewId, interviewerId) => {
  const interview = await interviewModel.getInterviewById(interviewId);

  if (!interview) {
    throw ApiError.notFound("Interview not found");
  }

  if (interview.interviewer_id !== interviewerId) {
    throw ApiError.forbidden("Access denied");
  }

  const [resume, audio] = await Promise.all([
    resumeModel.getResumeByInterviewId(interviewId),
    audioModel.getAudioByInterviewId(interviewId),
  ]);
  await interviewModel.deleteInterview(interviewId);

  const assetLocators = [resume?.resume_file_url, audio?.file_path].filter((locator) => storage.decodeLocator(locator));
  const cleanupResults = await Promise.allSettled(assetLocators.map((locator) => storage.deleteAsset(locator)));
  cleanupResults.forEach((result, index) => {
    if (result.status === "rejected") {
      console.error(`[Storage] Could not delete Cloudinary asset for interview ${interviewId}: ${result.reason.message}`);
    }
  });
};

/**
 * Public join — find interview by token
 */
const joinInterview = async (token) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token || "")) {
    const error = new Error("This interview link is invalid or the interview no longer exists.");
    error.status = 404;
    throw error;
  }

  const interview = await interviewModel.getInterviewByToken(token);

  if (!interview) {
    const error = new Error("This interview link is invalid or the interview no longer exists.");
    error.status = 404;
    throw error;
  }

  return interview;
};

/** What the public join page may see (no candidate email or account ids). */
const getJoinPreview = async (token) => {
  const { candidate_email, candidate_id, mode, ...preview } = await joinInterview(token);
  return { ...preview, invited_email: maskEmail(candidate_email) };
};

/**
 * A logged-in student claims the interview behind a join link.
 * The first student to open the link owns it; nobody else can join afterwards.
 */
const claimInterview = async (token, candidateId) => {
  const interview = await joinInterview(token); // validates token format + existence
  if (interview.status === "cancelled") {
    throw new ApiError("This interview has been cancelled.", 409);
  }
  // Only the student the interviewer invited may take the interview.
  // (A student who already claimed it keeps access, e.g. interviews from before this rule.)
  if (interview.candidate_id !== candidateId) {
    const student = await userModel.findUserById(candidateId);
    if (!student || !sameEmail(student.email, interview.candidate_email)) {
      throw ApiError.forbidden(
        `This interview invite was sent to ${maskEmail(interview.candidate_email)}. ` +
          "Sign in with that email address, or ask the interviewer to update the candidate email."
      );
    }
  }
  const claimed = await interviewModel.claimInterviewByToken(token, candidateId);
  if (!claimed) {
    throw ApiError.forbidden(
      "This interview link is already linked to another student account. Ask the interviewer for a new link."
    );
  }
  return claimed;
};

const regenerateJoinLink = async (interviewId, interviewerId, clientOrigin = null) => {
  const interview = await interviewModel.getInterviewById(interviewId);
  if (!interview) {
    const error = new Error("Interview not found.");
    error.status = 404;
    throw error;
  }
  if (interview.interviewer_id !== interviewerId) {
    const error = new Error("Access denied.");
    error.status = 403;
    throw error;
  }
  // After the interview starts the link is only used to view the report; replacing it
  // would break the candidate's access for no benefit.
  if (interview.status !== "scheduled") {
    const error = new Error("A new link can only be created before the interview starts.");
    error.status = 400;
    throw error;
  }

  const updated = await interviewModel.updateJoinToken(interviewId, uuidv4());
  if (!updated) {
    throw new Error("Could not create a new candidate join link.");
  }
  // The emailed link no longer works: send the new one.
  if (updated.source !== "extension" && updated.status === "scheduled") {
    return { ...updated, ...(await sendInvite(updated, clientOrigin)) };
  }
  return updated;
};

/**
 * Upload and parse resume PDF
 */
const uploadResume = async (interviewId, interviewerId, file) => {
  // Verify interview exists and belongs to interviewer
  const interview = await interviewModel.getInterviewById(interviewId);

  if (!interview) {
    throw ApiError.notFound("Interview not found");
  }

  if (interview.interviewer_id !== interviewerId) {
    throw ApiError.forbidden("Access denied");
  }

  if (!file) {
    throw ApiError.badRequest("No file uploaded");
  }

  // Parse PDF text before storing it so invalid PDFs don't leave orphaned assets.
  const fileBuffer = file.buffer;
  const parser = new PDFParse({ data: fileBuffer });
  let resume_text;
  try {
    const parsed = await parser.getText();
    // Drop the "-- 1 of 2 --" page markers pdf-parse v2 inserts between pages.
    resume_text = parsed.text
      .replace(/^\s*-- \d+ of \d+ --\s*$/gm, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  } catch (err) {
    throw ApiError.badRequest("Could not read this PDF. Upload a text-based (not scanned) PDF resume.");
  } finally {
    await Promise.resolve(parser.destroy?.()).catch(() => {});
  }

  let resume_file_url;
  let storedCloudinaryAsset = false;
  let localFilePath;
  try {
    if (storage.cloudinaryConfigured) {
      const uploaded = await storage.uploadBuffer(fileBuffer, {
        resourceType: "raw",
        subfolder: "resumes",
        extension: ".pdf",
      });
      resume_file_url = uploaded.locator;
      storedCloudinaryAsset = true;
    } else {
      const resumesDir = path.resolve(env.UPLOAD_DIR, "resumes");
      fs.mkdirSync(resumesDir, { recursive: true });
      const filename = `${uuidv4()}.pdf`;
      localFilePath = path.join(resumesDir, filename);
      fs.writeFileSync(localFilePath, fileBuffer, { flag: "wx" });
      resume_file_url = `uploads/resumes/${filename}`;
    }

    await resumeModel.createResume({
      interview_id: interviewId,
      resume_file_url,
      resume_text,
    });
  } catch (error) {
    if (storedCloudinaryAsset) {
      try {
        await storage.deleteAsset(resume_file_url);
      } catch (cleanupError) {
        console.error(`[Resume] Could not remove unreferenced Cloudinary asset: ${cleanupError.message}`);
      }
    }
    if (localFilePath) {
      try {
        fs.unlinkSync(localFilePath);
      } catch (cleanupError) {
        if (cleanupError.code !== "ENOENT") {
          console.error(`[Resume] Could not remove unreferenced local file: ${cleanupError.message}`);
        }
      }
    }
    throw error;
  }

  // Reports already written without this resume: redo them so they use it.
  if (interview.status === "completed") {
    const reportService = require("../report/report.service");
    reportService
      .generateReports(interviewId, "both", { force: true })
      .catch((err) => console.error(`[Resume] Report regeneration failed for ${interviewId}:`, err.message));
    return { ...resume, reports_regenerating: true };
  }

  return resume;
};

/**
 * Parsed resume for an interview (owner only). Returns null when none was uploaded.
 */
const getResume = async (interviewId, user) => {
  const interview = await getInterviewById(interviewId, user);
  if (interview.interviewer_id !== user.id) throw ApiError.forbidden("Access denied");
  const resume = await resumeModel.getResumeByInterviewId(interviewId);
  if (!resume) return null;
  const { id, resume_text, uploaded_at } = resume;
  return { id, resume_text, uploaded_at, has_file: true };
};

/**
 * Absolute path of the stored resume PDF, confined to the uploads/resumes folder.
 */
const getResumeFile = async (interviewId, user) => {
  const interview = await getInterviewById(interviewId, user);
  if (interview.interviewer_id !== user.id) throw ApiError.forbidden("Access denied");
  const resume = await resumeModel.getResumeByInterviewId(interviewId);
  if (!resume) throw ApiError.notFound("No resume uploaded for this interview");
  if (storage.decodeLocator(resume.resume_file_url)) {
    return { type: "cloudinary", locator: resume.resume_file_url };
  }
  const resumesDir = path.resolve(env.UPLOAD_DIR, "resumes");
  const filePath = path.resolve(resumesDir, path.basename(resume.resume_file_url));
  if (!filePath.startsWith(resumesDir + path.sep) || !fs.existsSync(filePath)) {
    throw ApiError.notFound("The resume file is no longer available");
  }
  return { type: "local", filePath };
};

/**
 * Get dashboard stats for logged-in user (role-aware: interviewer or candidate)
 */
const getDashboard = async (user) => {
  const userId = typeof user === "object" ? user.id : user;
  const role = typeof user === "object" ? user.role : "interviewer";
  const email = typeof user === "object" ? user.email : null;

  return await interviewModel.getDashboardStats({ userId, role, email });
};

/**
 * Start an interview session.
 * Only the interviewer who owns the interview may start it.
 * Interview must be in 'scheduled' status.
 */
const startInterview = async (interviewId, interviewerId) => {
  // 1. Fetch + verify ownership
  const interview = await interviewModel.getInterviewById(interviewId);
  if (!interview) {
    const err = new Error("Interview not found");
    err.statusCode = 404;
    throw err;
  }
  if (interview.interviewer_id !== interviewerId) {
    const err = new Error("You are not authorized to start this interview");
    err.statusCode = 403;
    throw err;
  }

  // 2. Guard invalid state transitions
  if (interview.status === "live") {
    const err = new Error("Interview is already live");
    err.statusCode = 409;
    throw err;
  }
  if (interview.status === "completed") {
    const err = new Error("Interview is already completed and cannot be restarted");
    err.statusCode = 409;
    throw err;
  }
  if (interview.status === "cancelled") {
    const err = new Error("Interview has been cancelled");
    err.statusCode = 409;
    throw err;
  }

  // 3. Conditional UPDATE (only succeeds if still 'scheduled' — prevents races)
  const updated = await interviewModel.startInterview(interviewId);
  if (!updated) {
    // Another request won the race or status changed between fetch and update
    const err = new Error("Interview could not be started. It may have already changed status.");
    err.statusCode = 409;
    throw err;
  }

  // 4. Broadcast to all room participants via Socket.IO
  try {
    const io = getIO();
    io.to(interviewId).emit("interview-started", {
      interviewId,
      startedAt: updated.started_at,
      status: updated.status,
    });
  } catch (socketErr) {
    console.error("[Socket] Failed to emit interview-started:", socketErr.message);
  }

  return updated;
};

/**
 * End a live interview session.
 * Only the interviewer who owns the interview may end it.
 * Interview must be in 'live' status.
 */
const endInterview = async (interviewId, interviewerId) => {
  // 1. Fetch + verify ownership
  const interview = await interviewModel.getInterviewById(interviewId);
  if (!interview) {
    const err = new Error("Interview not found");
    err.statusCode = 404;
    throw err;
  }
  if (interview.interviewer_id !== interviewerId) {
    const err = new Error("You are not authorized to end this interview");
    err.statusCode = 403;
    throw err;
  }

  // 2. Guard: must be live to end
  if (interview.status !== "live") {
    const err = new Error(
      interview.status === "completed"
        ? "Interview is already completed"
        : `Interview cannot be ended because its status is '${interview.status}'`
    );
    err.statusCode = 409;
    throw err;
  }

  // 3. Conditional UPDATE (live → completed)
  const updated = await interviewModel.endInterview(interviewId);
  if (!updated) {
    const err = new Error("Interview could not be ended. Status may have changed.");
    err.statusCode = 409;
    throw err;
  }

  // 4. Calculate duration in seconds (authoritative)
  const durationSeconds =
    updated.started_at && updated.ended_at
      ? Math.round((new Date(updated.ended_at) - new Date(updated.started_at)) / 1000)
      : null;

  // 5. Broadcast to all room participants
  try {
    const io = getIO();
    io.to(interviewId).emit("interview-ended", {
      interviewId,
      endedAt: updated.ended_at,
      startedAt: updated.started_at,
      durationSeconds,
      status: updated.status,
    });
    // The interview is over: close the room so nobody shows as still connected.
    // Sockets keep their interview context so they can still stop transcription.
    roomService.closeRoom(interviewId);
    io.in(interviewId).socketsLeave(interviewId);
  } catch (socketErr) {
    console.error("[Socket] Failed to emit interview-ended:", socketErr.message);
  }

  return { ...updated, durationSeconds };
};

/**
 * Get session state: DB timestamps + in-memory participant presence.
 * Used by the frontend on page load/refresh to restore live state.
 */
const getSession = async (interviewId, interviewerId) => {
  const interview = await interviewModel.getInterviewById(interviewId);
  if (!interview) {
    const err = new Error("Interview not found");
    err.statusCode = 404;
    throw err;
  }
  if (interview.interviewer_id !== interviewerId) {
    const err = new Error("Access denied");
    err.statusCode = 403;
    throw err;
  }

  const session = await interviewModel.getSessionById(interviewId);

  // Merge in-memory presence from Socket.IO room
  const participants = roomService.getParticipants(interviewId);
  const interviewerConnected = participants.some((p) => p.role === "interviewer");
  const candidateConnected = participants.some((p) => p.role === "candidate");

  return {
    interviewId: session.id,
    status: session.status,
    startedAt: session.started_at,
    endedAt: session.ended_at,
    durationSeconds: session.duration_seconds,
    interviewer: { connected: interviewerConnected },
    candidate: { connected: candidateConnected },
  };
};

module.exports = {
  createInterview,
  getAllInterviews,
  getInterviewById,
  updateInterview,
  deleteInterview,
  joinInterview,
  claimInterview,
  getJoinPreview,
  resendInvite,
  buildJoinLink,
  canAccessInterview,
  regenerateJoinLink,
  uploadResume,
  getResume,
  getResumeFile,
  getDashboard,
  startInterview,
  endInterview,
  getSession,
};
