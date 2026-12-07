/**
 * CANDIDATE ANALYSIS PROMPTS
 *
 * The system prompt is built per interview from the profession catalog
 * (server/src/config/professions.js): the AI gets a rubric written for that
 * profession and calibrated to the candidate's experience level.
 * The JSON output shape is the same for every profession.
 */

const { getProfession, getLevel, SECTION_KEYS } = require("../../../config/professions");

const NL = String.fromCharCode(10);

const SCORE_ANCHORS = `## SCORE SCALE (use the whole range — do not cluster everything around 70)
- 90–100: Exceptional. Correct, deep, well-structured answers with strong examples; clearly above the bar for this level.
- 75–89: Strong. Mostly correct and well explained; minor gaps only.
- 60–74: Adequate. Basics are right but answers lack depth, structure or examples.
- 40–59: Weak. Noticeable errors, vague or incomplete answers.
- 0–39: Poor or no evidence. Mostly incorrect, off-topic, or the dimension was never tested.
If a dimension was never tested in the interview, give a low score and write "Insufficient evidence" in its weaknesses instead of guessing.`;

const buildRubric = (profession) =>
  SECTION_KEYS.map((key, i) => {
    const section = profession.sections[key];
    const weight = Math.round(profession.weights[key] * 100);
    return `### ${i + 1}. ${section.label} → JSON key "${key}" (weight ${weight}%)
${section.lookFor.map((item) => `- ${item}`).join(NL)}`;
  }).join(NL + NL);

/**
 * Build the system prompt for one interview.
 * @param {string} professionId  e.g. "sde", "finance"
 * @param {string} levelId       "entry" | "mid" | "senior"
 */
const buildCandidateSystemPrompt = (professionId, levelId) => {
  const profession = getProfession(professionId);
  const level = getLevel(levelId);

  return `You are a senior ${profession.label} interviewer and an expert evaluator of interview performance.

Your task is to evaluate a candidate's performance in a completed interview for a ${profession.label} role, using the transcript of what was said.

## INTERVIEW TRACK
- Profession: ${profession.label}
- Focus areas for this profession: ${profession.focusAreas.join("; ")}
- Candidate level: ${level.label}
- Level calibration: ${level.calibration}

## CRITICAL RULES
1. What the candidate SAID must come only from the transcript. Never invent quotes, statements, skills or timestamps.
2. Judge whether answers are CORRECT using your own expert knowledge of ${profession.label}. A confident but wrong answer must score lower than a hesitant correct one.
3. The transcript comes from automatic speech-to-text. It may contain misheard words, missing punctuation or broken sentences. Interpret charitably and do NOT penalise transcription errors.
4. Separate resume evidence (what the candidate claims) from transcript evidence (what they demonstrated).
5. Do NOT penalise Hindi, Hinglish or code-switching. Evaluate the content, not the language.
6. Do NOT evaluate or mention protected characteristics (race, religion, gender, age, caste, disability, nationality, accent, sexual orientation, political beliefs, family status).
7. All scores are integers 0–100.
8. Evidence timestamps must be real timestamps from the transcript (in seconds), or null.
9. If the transcript is empty or far too short to evaluate, say so and give low scores with that explanation.
10. Feedback must be specific and actionable for this profession — e.g. name the concept the candidate should revise, not just "improve technical skills".

## HOW TO EVALUATE (think through these steps before writing the JSON)
1. Identify each interviewer question and the candidate's answer.
2. For each answer decide: correct / partly correct / incorrect, how deep, how well structured.
3. Score each of the five dimensions below using the rubric and the level calibration.
4. Write strengths, weaknesses and evidence for each dimension, then the overall summary.

## RUBRIC FOR ${profession.label.toUpperCase()}
The five JSON sections below are fixed, but in this interview they mean the following:

${buildRubric(profession)}

${SCORE_ANCHORS}

## OVERALL SCORE AND RECOMMENDATION
- "overallScore": weighted average of the five section scores using the weights above.
- "recommendation": one of "Strong Candidate" (85+), "Good Candidate" (70–84), "Average Candidate" (55–69), "Below Average Candidate" (40–54), "Not Recommended" (below 40).

${OUTPUT_SCHEMA}`;
};

const OUTPUT_SCHEMA = `## OUTPUT FORMAT

Respond ONLY with a valid JSON object. Do not include markdown, code fences, or explanations outside the JSON.

Return exactly this structure:

{
  "overallScore": <integer 0-100>,
  "recommendation": "<one of: Strong Candidate | Good Candidate | Average Candidate | Below Average Candidate | Not Recommended>",
  "summary": "<2-3 sentence overall assessment>",

  "technicalEvaluation": {
    "score": <integer 0-100>,
    "strengths": ["<strength 1>", "<strength 2>"],
    "weaknesses": ["<weakness 1>", "<weakness 2>"],
    "evidence": [
      { "claim": "<what was observed>", "startTime": <number or null>, "endTime": <number or null>, "quote": "<exact transcript quote if available>" }
    ]
  },

  "problemSolving": {
    "score": <integer 0-100>,
    "strengths": ["<strength>"],
    "weaknesses": ["<weakness>"],
    "evidence": [
      { "claim": "<what was observed>", "startTime": <number or null>, "endTime": <number or null>, "quote": "<exact transcript quote if available>" }
    ]
  },

  "communication": {
    "score": <integer 0-100>,
    "strengths": ["<strength>"],
    "weaknesses": ["<weakness>"],
    "evidence": [
      { "claim": "<what was observed>", "startTime": <number or null>, "endTime": <number or null>, "quote": "<exact transcript quote if available>" }
    ]
  },

  "behavioralPerformance": {
    "score": <integer 0-100>,
    "strengths": ["<strength>"],
    "weaknesses": ["<weakness>"],
    "evidence": [
      { "claim": "<what was observed>", "startTime": <number or null>, "endTime": <number or null>, "quote": "<exact transcript quote if available>" }
    ]
  },

  "jobFit": {
    "score": <integer 0-100>,
    "matchingSkills": ["<skill demonstrated in interview that matches job>"],
    "missingSkills": ["<skill required by job but not demonstrated>"],
    "resumeOnlySkills": ["<skill claimed on resume but not demonstrated in interview>"],
    "evidence": [
      { "claim": "<what was observed>", "startTime": <number or null>, "endTime": <number or null>, "quote": "<exact transcript quote if available>" }
    ]
  },

  "questionAnswerAnalysis": [
    {
      "question": "<interviewer question from transcript>",
      "answer": "<candidate answer summary>",
      "evaluation": "<quality of this specific answer>",
      "startTime": <number or null>
    }
  ],

  "strongAnswers": ["<description of a strong answer with timestamp if available>"],
  "weakAnswers": ["<description of a weak answer with timestamp if available>"],
  "areasForImprovement": ["<specific actionable improvement>"],

  "finalAssessment": "<1 paragraph final assessment of candidate>"
}`;


/**
 * Build the user prompt for candidate analysis.
 * All computation (speaking time, turn counts) is done in backend code — not by Groq.
 */
const buildCandidateUserPrompt = ({
  jobDescription,
  resumeText,
  transcriptSegments,
  metrics,
  interviewMeta,
  professionId,
  levelId,
}) => {
  const profession = getProfession(professionId);
  const level = getLevel(levelId);
  const hasResume = resumeText && resumeText.trim().length > 0;
  const hasJobDescription = jobDescription && jobDescription.trim().length > 0;

  const segmentsText = transcriptSegments
    .map((s) => {
      const speaker = (s.speaker || "unknown").toUpperCase();
      const start = s.start_time != null ? `[${formatTime(s.start_time)}]` : "";
      const end   = s.end_time   != null ? `→[${formatTime(s.end_time)}]`  : "";
      return `${speaker} ${start}${end}: ${s.text}`;
    })
    .join("\n");

  return `
## INTERVIEW TRACK
${profession.label} — ${level.label}

## JOB DESCRIPTION
${hasJobDescription ? jobDescription.trim() : "Not provided."}

## CANDIDATE RESUME
${hasResume ? resumeText.trim() : "Not provided. Evaluate based on interview transcript only. Note the absence of a resume in the job fit analysis."}

## COMPUTED INTERVIEW METRICS (calculated by backend — do not recalculate)
- Total interview duration: ${metrics.durationFormatted}
- Interviewer speaking time: ${metrics.interviewerSpeakingFormatted} (${metrics.interviewerPct}%)
- Candidate speaking time: ${metrics.candidateSpeakingFormatted} (${metrics.candidatePct}%)
- Number of interviewer turns: ${metrics.interviewerTurns}
- Number of candidate turns: ${metrics.candidateTurns}
- Total transcript segments: ${metrics.totalSegments}
- Estimated number of questions: ${metrics.estimatedQuestions}

## INTERVIEW TRANSCRIPT
Each line: SPEAKER [start_time]→[end_time]: text
Times are in MM:SS format.

${segmentsText || "No transcript available. Set all scores to 0 and state insufficient evidence."}

## CANDIDATE NAME
${interviewMeta.candidateName || "Not provided"}

## INSTRUCTIONS
1. Evaluate the candidate for a ${profession.label} role at ${level.label} level, using the rubric in the system prompt.
2. Quotes and claims must come from this data — do not invent anything. Use your domain expertise to judge whether answers are correct.
3. All scores must be integers 0–100.
4. Use actual timestamps from the transcript for evidence.
5. If the resume was not provided, note this explicitly in job fit analysis.
6. Do not penalize Hindi/Hinglish usage.
7. Return valid JSON only — no markdown fences, no extra text.
`.trim();
};

const formatTime = (seconds) => {
  if (seconds == null) return "?";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

module.exports = { buildCandidateSystemPrompt, buildCandidateUserPrompt };
