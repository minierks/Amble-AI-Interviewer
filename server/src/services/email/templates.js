/**
 * Email bodies (HTML + plain text). Inline styles and tables only, so they render
 * the same in Gmail, Outlook and phone mail apps.
 */
const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const firstName = (name) => String(name || "").trim().split(/\s+/)[0] || "there";

// A job description can be long: the invite shows its first line only.
const roleTitle = (role) => {
  const line = String(role || "").trim().split(/\r?\n/)[0];
  return line.length > 90 ? `${line.slice(0, 87)}…` : line || "Interview";
};

const layout = ({ brand, preheader, body }) => `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#F4F2FB;font-family:Arial,Helvetica,sans-serif;color:#231F35;">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F2FB;padding:32px 12px;">
<tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #E6E2F3;">
    <tr><td style="background:#6E59E8;padding:18px 28px;color:#ffffff;font-size:18px;font-weight:bold;">${esc(brand)}</td></tr>
    <tr><td style="padding:28px;font-size:15px;line-height:1.6;">${body}</td></tr>
  </table>
  <p style="max-width:520px;margin:16px auto 0;font-size:12px;color:#8A85A0;text-align:center;">
    Sent by ${esc(brand)}, an AI interview platform. If you weren't expecting this email, you can ignore it.
  </p>
</td></tr></table></body></html>`;

const verificationCode = ({ name, code, brand }) => ({
  subject: `${code} is your ${brand} verification code`,
  text: `Hi ${firstName(name)},\n\nYour ${brand} verification code is: ${code}\n\nIt expires in 10 minutes. If you didn't create an account, ignore this email.`,
  html: layout({
    brand,
    preheader: `Your verification code is ${code}`,
    body: `
      <p style="margin:0 0 12px;">Hi ${esc(firstName(name))},</p>
      <p style="margin:0 0 20px;">Enter this code to confirm your email address:</p>
      <p style="margin:0 0 20px;text-align:center;">
        <span style="display:inline-block;padding:14px 24px;background:#F4F2FB;border-radius:12px;font-size:30px;font-weight:bold;letter-spacing:8px;color:#4B36C8;">${esc(code)}</span>
      </p>
      <p style="margin:0;color:#6B6680;font-size:13px;">The code expires in 10 minutes. If you didn't create an account, you can ignore this email.</p>`,
  }),
});

const interviewInvite = ({ candidateName, interviewerName, role, joinLink, to, brand }) => {
  const title = roleTitle(role);
  return {
    subject: `${interviewerName} invited you to an interview: ${title}`,
    text:
      `Hi ${firstName(candidateName)},\n\n${interviewerName} has invited you to a live video interview on ${brand}.\n\n` +
      `Role: ${title}\n\nJoin here: ${joinLink}\n\n` +
      `Sign in or create a student account with this email address (${to}) — the link only works for that account.\n` +
      `Use Chrome or Edge and allow camera and microphone access when asked.\n\n` +
      `Questions? Just reply to this email to reach ${interviewerName}.`,
    html: layout({
      brand,
      preheader: `${interviewerName} invited you to an interview for ${title}`,
      body: `
        <p style="margin:0 0 12px;">Hi ${esc(firstName(candidateName))},</p>
        <p style="margin:0 0 20px;"><strong>${esc(interviewerName)}</strong> has invited you to a live video interview.</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F2FB;border-radius:12px;margin:0 0 24px;">
          <tr><td style="padding:14px 18px;font-size:14px;"><span style="color:#6B6680;">Role</span><br><strong>${esc(title)}</strong></td></tr>
          <tr><td style="padding:0 18px 14px;font-size:14px;"><span style="color:#6B6680;">Interviewer</span><br><strong>${esc(interviewerName)}</strong></td></tr>
        </table>
        <p style="margin:0 0 24px;text-align:center;">
          <a href="${esc(joinLink)}" style="display:inline-block;padding:13px 28px;background:#6E59E8;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:bold;">Join interview</a>
        </p>
        <p style="margin:0 0 8px;font-size:13px;color:#4A4560;">
          <strong>Important:</strong> sign in or create a student account with <strong>${esc(to)}</strong>. The link only works for that email.
        </p>
        <p style="margin:0 0 8px;font-size:13px;color:#4A4560;">Use Chrome or Edge and allow camera and microphone access when asked.</p>
        <p style="margin:0 0 16px;font-size:13px;color:#4A4560;">Questions? Reply to this email to reach ${esc(interviewerName)}.</p>
        <p style="margin:0;font-size:12px;color:#8A85A0;word-break:break-all;">Button not working? Copy this link: ${esc(joinLink)}</p>`,
    }),
  };
};

module.exports = { verificationCode, interviewInvite };
