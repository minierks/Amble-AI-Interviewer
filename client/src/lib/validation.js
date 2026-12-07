import { z } from "zod";

/**
 * Form checks in the browser (instant feedback). The server repeats them with
 * the same rules plus a check that the email domain really receives mail.
 */
const email = z
  .string()
  .trim()
  .min(1, "Email is required")
  .max(254, "Email is too long")
  .email({ message: "Enter a valid email address", abort: true });

const required = (label, max) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} must be at most ${max} characters`);

export const schemas = {
  register: z.object({
    name: required("Name", 100).refine((v) => v.length >= 2, "Name must be at least 2 characters"),
    email,
    password: z.string().min(1, "Password is required").min(6, "Use at least 6 characters").max(128, "Use at most 128 characters"),
  }),
  login: z.object({
    email,
    password: z.string().min(1, "Password is required"),
  }),
  interview: z.object({
    candidateName: required("Candidate name", 100),
    candidateEmail: email,
    jobDescription: required("Job description", 20000),
  }),
};

/** { field: message } for the first problem in each field, or {} when valid. */
export const fieldErrors = (schema, values) => {
  const result = schema.safeParse(values);
  if (result.success) return {};
  const errors = {};
  for (const issue of result.error.issues) {
    const field = issue.path.join(".");
    if (!errors[field]) errors[field] = issue.message;
  }
  return errors;
};

/** Per-field errors sent back by the server's validator (400 { errors }). */
export const serverFieldErrors = (error) => error?.response?.data?.errors || {};

/** Does a full email match the server's masked form ("ma***@gmail.com")? */
export const matchesMaskedEmail = (fullEmail, masked) => {
  if (!fullEmail || !masked) return true;
  const [prefix, domain] = masked.toLowerCase().split("***@");
  const [local, fullDomain] = fullEmail.toLowerCase().split("@");
  return fullDomain === domain && local.startsWith(prefix);
};
