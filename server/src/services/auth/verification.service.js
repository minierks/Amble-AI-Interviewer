/**
 * 6-digit email verification codes.
 * Only a SHA-256 hash is stored; codes expire after 10 minutes, allow 5 wrong
 * tries, and can be re-sent once a minute.
 */
const crypto = require("crypto");
const { pool } = require("../../config/db");
const ApiError = require("../../utils/ApiError");
const mailer = require("../email/mailer");
const { isTestEmail } = require("../../utils/emailDomain");
const env = require("../../config/env");

const CODE_TTL_MIN = 10;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_SEC = 60;

const hashCode = (userId, code) => crypto.createHash("sha256").update(`${userId}:${code}`).digest("hex");

const secondsUntilResend = (row) =>
  row ? Math.max(0, Math.ceil(RESEND_COOLDOWN_SEC - (Date.now() - new Date(row.last_sent_at).getTime()) / 1000)) : 0;

const getPending = async (userId) =>
  (await pool.query("SELECT * FROM email_verifications WHERE user_id = $1", [userId])).rows[0] || null;

/**
 * Create a fresh code for the user and email it.
 * @returns {Promise<{ emailStatus: string, retryAfter: number, devCode?: string }>}
 */
const issueCode = async (user, { force = false } = {}) => {
  const pending = await getPending(user.id);
  const wait = secondsUntilResend(pending);
  if (!force && wait > 0) {
    throw Object.assign(new ApiError(`Please wait ${wait}s before requesting another code.`, 429), { retryAfter: wait });
  }

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  await pool.query(
    `INSERT INTO email_verifications (user_id, code_hash, expires_at, attempts, last_sent_at)
     VALUES ($1, $2, NOW() + ($3 || ' minutes')::interval, 0, NOW())
     ON CONFLICT (user_id) DO UPDATE
       SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at, attempts = 0, last_sent_at = NOW()`,
    [user.id, hashCode(user.id, code), String(CODE_TTL_MIN)]
  );

  const sent = await mailer.sendVerificationCode({ to: user.email, name: user.name, code });
  const result = { emailStatus: sent.status, retryAfter: RESEND_COOLDOWN_SEC };
  if (sent.error) result.emailError = sent.error;
  // Automated tests use reserved @example.com addresses that are never mailed.
  if (env.NODE_ENV !== "production" && isTestEmail(user.email)) result.devCode = code;
  return result;
};

/** Send a new code if the user has none that is still usable (used at login). */
const ensureCode = async (user) => {
  const pending = await getPending(user.id);
  const usable = pending && new Date(pending.expires_at) > new Date() && pending.attempts < MAX_ATTEMPTS;
  if (usable || secondsUntilResend(pending) > 0) return null;
  return issueCode(user, { force: true });
};

/** Check a code; on success mark the user verified. */
const confirmCode = async (userId, code) => {
  const pending = await getPending(userId);
  if (!pending) throw ApiError.badRequest("No code is waiting for this account. Request a new code.");
  if (new Date(pending.expires_at) <= new Date()) {
    throw ApiError.badRequest("This code has expired. Request a new code.");
  }
  if (pending.attempts >= MAX_ATTEMPTS) {
    throw new ApiError("Too many wrong attempts. Request a new code.", 429);
  }

  const expected = Buffer.from(pending.code_hash, "hex");
  const given = Buffer.from(hashCode(userId, code), "hex");
  if (!crypto.timingSafeEqual(expected, given)) {
    const { rows } = await pool.query(
      "UPDATE email_verifications SET attempts = attempts + 1 WHERE user_id = $1 RETURNING attempts",
      [userId]
    );
    const left = MAX_ATTEMPTS - rows[0].attempts;
    throw ApiError.badRequest(
      left > 0 ? `That code isn't right. ${left} attempt${left === 1 ? "" : "s"} left.` : "Too many wrong attempts. Request a new code."
    );
  }

  await pool.query("UPDATE users SET email_verified = TRUE, updated_at = CURRENT_TIMESTAMP WHERE id = $1", [userId]);
  await pool.query("DELETE FROM email_verifications WHERE user_id = $1", [userId]);
};

module.exports = { issueCode, ensureCode, confirmCode, secondsUntilResend, getPending };
