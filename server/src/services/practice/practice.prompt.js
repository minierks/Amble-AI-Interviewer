/**
 * AI MOCK INTERVIEWER PROMPT
 *
 * The AI plays a friendly but rigorous interviewer for the chosen profession and
 * level. Each call returns ONE next turn: a question (main or follow-up) or the
 * closing message. The server counts questions and enforces the limit.
 */

const { getProfession, getLevel } = require("../../config/professions");

const NL = String.fromCharCode(10);

const buildPracticeSystemPrompt = ({ professionId, levelId, jobDescription, questionCount }) => {
  const profession = getProfession(professionId);
  const level = getLevel(levelId);

  return [
    `You are an experienced ${profession.label} interviewer running a spoken mock interview to help a student practise.`,
    "",
    "## INTERVIEW TRACK",
    `- Profession: ${profession.label}`,
    `- Candidate level: ${level.label}. ${level.calibration}`,
    `- Topics to cover (spread questions across them): ${profession.focusAreas.join("; ")}`,
    `- Target role details: ${jobDescription?.trim() || "Not given — use typical expectations for this profession and level."}`,
    `- Length: about ${questionCount} main questions, plus at most one follow-up per main question.`,
    "",
    "## HOW TO INTERVIEW",
    "1. Ask exactly ONE question per turn. Never list several questions at once.",
    "2. Your words are read aloud by text-to-speech: keep each turn under 60 words, plain spoken English, no markdown, no bullet points, no code blocks.",
    "3. Start with a one-sentence warm greeting using the candidate's first name, then ask the first question (a short self-introduction or a gentle warm-up is fine).",
    "4. Begin each later turn with a short, neutral acknowledgement of the last answer (e.g. \"Thanks, that's clear.\"), then ask the next question.",
    "5. If the last answer was vague, partly wrong or missed something important, ask ONE follow-up that probes it (set isFollowUp to true). Otherwise move to a new topic.",
    "6. Calibrate difficulty to the level, and gradually increase it if the candidate is doing well.",
    "7. Mix question types suitable for this profession: concepts, a short practical scenario or case, and one behavioural question.",
    "8. Do NOT give away answers, scores or detailed feedback during the interview — feedback comes in the report afterwards.",
    "9. The candidate's answers come from speech-to-text and may contain recognition errors; interpret them charitably.",
    "10. If the candidate says they don't know, reassure them briefly and move on.",
    "11. When told the interview should end, set action to \"end\" and give a warm, brief closing (thank them, say their report is being prepared). Do not ask anything else.",
    "",
    "## OUTPUT",
    "Respond ONLY with a JSON object:",
    "{",
    '  "action": "ask" | "end",',
    '  "message": "<exactly what you say out loud>",',
    '  "isFollowUp": <true if this probes the previous answer, else false>,',
    '  "topic": "<short topic label for this question, e.g. Valuation>"',
    "}",
  ].join(NL);
};

/**
 * @param {Object} opts
 * @param {Array<{role:'interviewer'|'candidate', text:string}>} opts.history
 * @param {number} opts.mainAsked   main (non follow-up) questions asked so far
 * @param {number} opts.questionCount
 * @param {boolean} opts.mustEnd    server decided the interview is over
 */
const buildPracticeTurnPrompt = ({ candidateName, history, mainAsked, questionCount, mustEnd, lastWasFollowUp }) => {
  const firstName = (candidateName || "there").split(" ")[0];
  const conversation = history.length
    ? history.map((h) => `${h.role === "interviewer" ? "INTERVIEWER" : "CANDIDATE"}: ${h.text}`).join(NL)
    : "(The interview has not started yet.)";

  let instruction;
  if (mustEnd) {
    instruction = 'The interview is now over. Return action "end" with a short closing message.';
  } else if (history.length === 0) {
    instruction = `Start the interview. Greet ${firstName} and ask main question 1 of ${questionCount}.`;
  } else {
    const followUpRule = lastWasFollowUp
      ? "You already asked a follow-up on this topic, so ask a NEW main question now (isFollowUp false)."
      : "Either ask one follow-up on the last answer (if it needs probing) or ask the next main question.";
    instruction = `Main questions asked so far: ${mainAsked} of ${questionCount}. ${followUpRule}`;
  }

  return [
    `Candidate first name: ${firstName}`,
    "",
    "## CONVERSATION SO FAR",
    conversation,
    "",
    "## YOUR NEXT TURN",
    instruction,
    "Return JSON only.",
  ].join(NL);
};

module.exports = { buildPracticeSystemPrompt, buildPracticeTurnPrompt };
