/**
 * Request body schemas (Zod). Used by the `validate` middleware, which replaces
 * req.body with the parsed, trimmed result or answers 400 with per-field errors.
 */
const { z } = require("zod");
const { checkEmailDomain } = require("../utils/emailDomain");

const requiredText = (label, max) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be at most ${max} characters`);

/** Email format only (used for login: never reveal whether a domain is "wrong"). */
const emailFormat = z
  .string({ error: "Email is required" })
  .trim()
  .toLowerCase()
  .min(1, "Email is required")
  .max(254, "Email is too long")
  .email({ message: "Enter a valid email address", abort: true });

/** Email format + the domain really accepts mail (not a typo or a throwaway inbox). */
const deliverableEmail = emailFormat.superRefine(async (email, ctx) => {
  const result = await checkEmailDomain(email);
  if (!result.ok) ctx.addIssue({ code: "custom", message: result.reason });
});

const register = z.object({
  name: requiredText("Name", 100).refine((v) => v.length >= 2, "Name must be at least 2 characters"),
  email: deliverableEmail,
  password: z
    .string({ error: "Password is required" })
    .min(6, "Password must be at least 6 characters")
    .max(128, "Password must be at most 128 characters"),
  role: z.enum(["interviewer", "candidate"]).optional(), // anything else (e.g. "admin") is rejected
});

const login = z.object({
  email: emailFormat,
  password: z.string({ error: "Password is required" }).min(1, "Password is required"),
});

const verifyEmail = z.object({
  code: z
    .string({ error: "Enter the 6-digit code" })
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code from the email"),
});

const interviewFields = {
  candidateName: requiredText("Candidate name", 100),
  candidateEmail: deliverableEmail,
  jobDescription: requiredText("Job description", 20000),
  profession: z.string().trim().optional(), // checked against the profession catalogue in the service
  experienceLevel: z.string().trim().optional(),
};

const createInterview = z.object({
  ...interviewFields,
  source: z.enum(["web", "extension"]).optional(),
});

// Every field optional when editing; only the ones sent are checked.
const updateInterview = z.object(interviewFields).partial();

module.exports = { register, login, verifyEmail, createInterview, updateInterview, deliverableEmail };
