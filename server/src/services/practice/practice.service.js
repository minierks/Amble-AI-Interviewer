/**
 * AI Mock Interview (practice mode)
 *
 * A practice session is an `interviews` row with mode = 'practice', no interviewer,
 * and the student as candidate_id. Each AI question and each answer is stored as a
 * transcript segment, so the normal candidate report + analytics + PDF pipeline
 * runs unchanged when the session finishes.
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const { v4: uuidv4 } = require("uuid");

const { pool } = require("../../config/db");
const ApiError = require("../../utils/ApiError");
const professions = require("../../config/professions");
const transcriptModel = require("../../models/transcript.model");
const interviewModel = require("../../models/interview.model");
const { findUserById } = require("../../models/user.model");
const groqService = require("../ai/groq.service");
const { transcribeAudioFile } = require("../transcription/deepgram.provider");
const { buildPracticeSystemPrompt, buildPracticeTurnPrompt } = require("./practice.prompt");

const QUESTION_COUNTS = [3, 5, 8];
const MAX_ANSWER_CHARS = 4000;

// ── helpers ─────────────────────────────────────────────────────────────

const elapsedSeconds = (session) =>
  Math.max(0, Math.round(((Date.now() - new Date(session.started_at).getTime()) / 1000) * 10) / 10);

const loadOwnSession = async (id, userId) => {
  if (!/^[0-9a-f-]{36}$/i.test(id || "")) throw ApiError.notFound("Practice session not found");
  const session = await interviewModel.getInterviewById(id);
  if (!session || session.mode !== "practice") throw ApiError.notFound("Practice session not found");
  if (session.candidate_id !== userId) throw ApiError.forbidden("Access denied");
  return session;
};

const toHistory = (segments) =>
  segments.map((s) => ({ role: s.speaker === "interviewer" ? "interviewer" : "candidate", text: s.text }));

const savePracticeConfig = async (id, config) => {
  await pool.query(
    "UPDATE interviews SET practice_config = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2",
    [config, id]
  );
};

/** Public shape returned to the client. */
const toView = (session, segments, config) => ({
  id: session.id,
  status: session.status,
  profession: session.profession,
  experienceLevel: session.experience_level,
  jobDescription: session.job_description,
  startedAt: session.started_at,
  endedAt: session.ended_at,
  questionCount: config.questionCount,
  mainAsked: config.mainAsked,
  finished: Boolean(config.finished),
  messages: segments.map((s) => ({
    id: s.id,
    role: s.speaker === "interviewer" ? "interviewer" : "candidate",
    text: s.text,
    at: s.start_time != null ? Number(s.start_time) : null,
  })),
});

/**
 * Ask the AI for its next turn, store it, update counters.
 * Returns the stored turn { action, message, isFollowUp, topic }.
 */
const nextAiTurn = async (session, config, segments) => {
  // Once every main question has been asked and answered, the next turn is the closing.
  const mustEnd = config.mainAsked >= config.questionCount;
  const history = toHistory(segments);

  let turn;
  try {
    turn = await groqService.generateStructuredResponse({
      systemPrompt: buildPracticeSystemPrompt({
        professionId: session.profession,
        levelId: session.experience_level,
        jobDescription: config.customRole,
        questionCount: config.questionCount,
      }),
      userPrompt: buildPracticeTurnPrompt({
        candidateName: session.candidate_name,
        history,
        mainAsked: config.mainAsked,
        questionCount: config.questionCount,
        mustEnd,
        lastWasFollowUp: config.lastWasFollowUp,
      }),
      maxTokens: 1024,
      temperature: 0.6,
    });
  } catch (err) {
    throw new ApiError(`The AI interviewer could not respond: ${err.message}`, 502);
  }

  const message = String(turn?.message || "").trim();
  if (!message) throw new ApiError("The AI interviewer returned an empty turn. Please try again.", 502);

  // The server, not the model, decides when the interview is over
  // and allows at most one follow-up in a row.
  const action = mustEnd ? "end" : "ask";
  const isFollowUp = !mustEnd && Boolean(turn.isFollowUp) && !config.lastWasFollowUp && config.mainAsked > 0;

  if (action === "ask" && !isFollowUp) config.mainAsked += 1;
  config.lastWasFollowUp = isFollowUp;
  config.turns = (config.turns || 0) + 1;
  if (action === "end") config.finished = true;

  // Spoken length of the question (~2.5 words/second) so talk-time analytics make sense.
  const last = segments[segments.length - 1];
  const at = Math.max(elapsedSeconds(session), Number(last?.end_time ?? 0) + 0.5);
  const speakSeconds = Math.max(2, Math.round((message.split(/\s+/).length / 2.5) * 10) / 10);
  await transcriptModel.insertSegments(session.id, [
    {
      speaker: "interviewer",
      speaker_type: "interviewer",
      text: message,
      start_time: at,
      end_time: at + speakSeconds,
      sequence_num: segments.length + 1,
    },
  ]);
  await savePracticeConfig(session.id, config);

  return { action, message, isFollowUp, topic: turn.topic || null };
};

// ── public API ──────────────────────────────────────────────────────────

const createSession = async (authUser, body = {}) => {
  // The JWT only carries id/email/role — load the profile for the student's name.
  const user = await findUserById(authUser.id);
  if (!user) throw ApiError.unauthorized("Account not found. Please sign in again.");
  const profession = body.profession || professions.DEFAULT_PROFESSION;
  const level = body.experienceLevel || professions.DEFAULT_LEVEL;
  if (!professions.isValidProfession(profession)) throw ApiError.badRequest(`Unknown profession: ${profession}`);
  if (!professions.isValidLevel(level)) throw ApiError.badRequest(`Unknown experience level: ${level}`);
  const questionCount = QUESTION_COUNTS.includes(Number(body.questionCount)) ? Number(body.questionCount) : 5;
  const customRole = String(body.jobDescription || "").trim().slice(0, 2000);

  const track = professions.getProfession(profession);
  const { rows } = await pool.query(
    `INSERT INTO interviews
       (interviewer_id, candidate_id, candidate_name, candidate_email, job_description,
        join_token, profession, experience_level, mode, status, started_at, practice_config)
     VALUES (NULL, $1, $2, $3, $4, $5, $6, $7, 'practice', 'live', CURRENT_TIMESTAMP, $8)
     RETURNING *`,
    [
      user.id,
      user.name,
      user.email,
      customRole || `AI mock interview — ${track.label}`,
      uuidv4(),
      profession,
      level,
      { questionCount, mainAsked: 0, lastWasFollowUp: false, turns: 0, customRole },
    ]
  );
  const session = rows[0];
  const config = session.practice_config;

  const first = await nextAiTurn(session, config, []);
  const segments = await transcriptModel.getSegmentsByInterviewId(session.id);
  return { session: toView(session, segments, config), turn: first };
};

const getSession = async (id, userId) => {
  const session = await loadOwnSession(id, userId);
  const segments = await transcriptModel.getSegmentsByInterviewId(id);
  return toView(session, segments, session.practice_config || {});
};

/** Speech-to-text for one recorded answer. Not stored — the student reviews it first. */
const transcribeAnswer = async (id, userId, file) => {
  await loadOwnSession(id, userId);
  if (!file?.buffer?.length) throw ApiError.badRequest("No audio received. Record your answer and try again.");

  const ext = (file.mimetype || "").includes("ogg") ? ".ogg" : (file.mimetype || "").includes("mp4") ? ".mp4" : ".webm";
  const tmp = path.join(os.tmpdir(), `practice-${uuidv4()}${ext}`);
  fs.writeFileSync(tmp, file.buffer);
  try {
    const segments = await transcribeAudioFile(tmp, file.mimetype);
    const text = segments.map((s) => s.text).join(" ").replace(/\s+/g, " ").trim();
    return { text };
  } catch (err) {
    if (/empty transcript/i.test(err.message)) return { text: "" };
    throw new ApiError(`Could not transcribe your answer: ${err.message}`, 502);
  } finally {
    fs.unlink(tmp, () => {});
  }
};

/** Store the student's answer and get the AI's next turn. */
const submitAnswer = async (id, userId, rawText) => {
  const session = await loadOwnSession(id, userId);
  const config = session.practice_config || {};
  if (session.status !== "live" || config.finished) {
    throw new ApiError("This practice interview has already ended.", 409);
  }
  const text = String(rawText || "").trim().slice(0, MAX_ANSWER_CHARS);
  if (!text) throw ApiError.badRequest("Your answer is empty. Speak or type an answer first.");

  let segments = await transcriptModel.getSegmentsByInterviewId(id);
  const last = segments[segments.length - 1];
  if (!last || last.speaker !== "interviewer") {
    throw new ApiError("Wait for the next question before answering.", 409);
  }

  const lastAt = Number(last.end_time ?? last.start_time ?? 0);
  const now = Math.max(lastAt + 1, elapsedSeconds(session));
  await transcriptModel.insertSegments(id, [
    {
      speaker: "candidate",
      speaker_type: "candidate",
      text,
      start_time: lastAt + 0.5,
      end_time: now,
      sequence_num: segments.length + 1,
    },
  ]);

  segments = await transcriptModel.getSegmentsByInterviewId(id);
  const turn = await nextAiTurn(session, config, segments);
  segments = await transcriptModel.getSegmentsByInterviewId(id);
  return { session: toView(session, segments, config), turn };
};

/** Close the session and generate the candidate report + analytics in the background. */
const finishSession = async (id, userId) => {
  const session = await loadOwnSession(id, userId);
  const segments = await transcriptModel.getSegmentsByInterviewId(id);
  const answers = segments.filter((s) => s.speaker === "candidate").length;
  if (answers === 0) {
    throw new ApiError("Answer at least one question before finishing.", 409);
  }

  if (session.status === "live") {
    await pool.query(
      `UPDATE interviews
       SET status = 'completed', ended_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP,
           practice_config = COALESCE(practice_config, '{}'::jsonb) || '{"finished": true}'::jsonb
       WHERE id = $1`,
      [id]
    );
    const { generateReports } = require("../report/report.service");
    generateReports(id, "candidate"); // fire-and-forget; the report page polls
  } else {
    // Already finished: calling again retries a failed report (students have no interviewer to ask).
    const reportModel = require("../../models/report.model");
    const existing = await reportModel.getCandidateReport(id);
    if (existing?.status === "failed") {
      const { generateReports } = require("../report/report.service");
      generateReports(id, "candidate", { force: true });
    }
  }
  return { id, status: "completed" };
};

module.exports = {
  QUESTION_COUNTS,
  createSession,
  getSession,
  transcribeAnswer,
  submitAnswer,
  finishSession,
};
