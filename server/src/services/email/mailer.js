/**
 * Outgoing email through the platform's Gmail account (App Password).
 *
 * Invites go out "via" the platform but show the interviewer's name, and replies
 * go straight to the interviewer (Reply-To), like Calendly / Zoom invites.
 *
 * Without SMTP_USER / SMTP_PASS the email is printed to the console instead
 * (handy in development). Reserved test addresses (@example.com) are never mailed.
 */
const nodemailer = require("nodemailer");
const env = require("../../config/env");
const { isTestEmail } = require("../../utils/emailDomain");
const templates = require("./templates");

let transporter = null;
const getTransporter = () => {
  if (!env.SMTP_USER || !env.SMTP_PASS) return null;
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  return transporter;
};

const isConfigured = () => Boolean(env.SMTP_USER && env.SMTP_PASS);

// Strip characters that could break an email header display name.
const displayName = (name) => String(name || "").replace(/["<>\r\n]/g, "").trim().slice(0, 80);

/**
 * @returns {Promise<{ status: "sent" | "skipped" | "failed", error?: string }>}
 */
const send = async ({ to, subject, html, text, fromName, replyTo }) => {
  if (isTestEmail(to)) return { status: "skipped" };

  const transport = getTransporter();
  if (!transport) {
    console.log(`📧 [email not configured; would send] To: ${to} | ${subject}\n${text}\n`);
    return { status: "skipped", error: "Email sending isn't set up on the server." };
  }

  try {
    await transport.sendMail({
      from: { name: displayName(fromName) || env.MAIL_BRAND, address: env.SMTP_USER },
      to,
      replyTo: replyTo || undefined,
      subject,
      html,
      text,
    });
    console.log(`📧 Email sent to ${to}: ${subject}`);
    return { status: "sent" };
  } catch (error) {
    console.error(`📧 Email to ${to} failed: ${error.message}`);
    const friendly =
      error.code === "EAUTH"
        ? "The server's email login was rejected (check SMTP_USER / SMTP_PASS App Password)."
        : "The email couldn't be sent. Try again in a moment.";
    return { status: "failed", error: friendly };
  }
};

const sendVerificationCode = ({ to, name, code }) =>
  send({ to, fromName: env.MAIL_BRAND, ...templates.verificationCode({ name, code, brand: env.MAIL_BRAND }) });

const sendInterviewInvite = ({ to, candidateName, interviewerName, interviewerEmail, role, joinLink }) =>
  send({
    to,
    fromName: `${displayName(interviewerName)} via ${env.MAIL_BRAND}`,
    replyTo: interviewerEmail,
    ...templates.interviewInvite({ candidateName, interviewerName, role, joinLink, to, brand: env.MAIL_BRAND }),
  });

module.exports = { isConfigured, sendVerificationCode, sendInterviewInvite };
