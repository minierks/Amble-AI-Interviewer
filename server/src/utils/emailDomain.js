/**
 * Checks that the part of an email after "@" is a real domain that accepts mail.
 * Catches typos like "gmial.com" and throwaway inboxes like "mailinator.com".
 *
 * If DNS itself is unreachable (offline, timeout), the address is allowed:
 * a network hiccup must never stop a real user from signing up.
 */
const dns = require("dns").promises;
const env = require("../config/env");

const LOOKUP_TIMEOUT_MS = 3000;
const CACHE_MS = 60 * 60 * 1000;
const cache = new Map(); // domain -> { ok, reason, at }

// Common disposable-inbox providers.
const DISPOSABLE = new Set([
  "mailinator.com", "guerrillamail.com", "guerrillamail.net", "sharklasers.com", "10minutemail.com",
  "10minutemail.net", "tempmail.com", "temp-mail.org", "tempmail.net", "yopmail.com", "trashmail.com",
  "getnada.com", "nada.email", "dispostable.com", "maildrop.cc", "throwawaymail.com", "fakeinbox.com",
  "mintemail.com", "mohmal.com", "emailondeck.com", "tempinbox.com", "mailnesia.com", "spamgourmet.com",
  "burnermail.io", "moakt.com", "tempr.email", "discard.email", "mailpoof.com", "inboxkitten.com",
]);

// Popular providers: a domain one typo away from these is almost always a mistake
// (e.g. "gmial.com", "gmail.co", "yahooo.com"), even when the typo domain exists.
const POPULAR = [
  "gmail.com", "yahoo.com", "yahoo.in", "yahoo.co.in", "outlook.com", "hotmail.com", "live.com",
  "icloud.com", "rediffmail.com", "protonmail.com", "proton.me", "aol.com", "zoho.com",
];
// Real providers that happen to be one letter away from a popular one.
const KNOWN_GOOD = new Set([...POPULAR, "mail.com", "ymail.com", "gmx.com", "live.in", "outlook.in", "hotmail.co.uk", "zohomail.in"]);

// Edit distance where swapping two neighbouring letters counts as one typo.
const typoDistance = (a, b) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
};

const suggestDomain = (domain) =>
  KNOWN_GOOD.has(domain) ? null : POPULAR.find((p) => typoDistance(domain, p) === 1) || null;

// Domains reserved for testing (RFC 2606). Accepted outside production so the
// automated tests can create accounts; never mailed.
const TEST_DOMAIN = /(^|\.)(example\.(com|org|net)|test|invalid|localhost)$/i;
const isTestDomain = (domain) => TEST_DOMAIN.test(domain);
const isTestEmail = (email) => isTestDomain(String(email).split("@").pop() || "");

const withTimeout = (promise) =>
  Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(Object.assign(new Error("timeout"), { code: "ETIMEOUT" })), LOOKUP_TIMEOUT_MS)
    ),
  ]);

// "The domain does not exist / has no such record" (as opposed to "DNS is unreachable").
const NO_RECORD = new Set(["ENOTFOUND", "ENODATA", "NXDOMAIN"]);

const lookup = async (domain) => {
  try {
    const mx = await withTimeout(dns.resolveMx(domain));
    // A "null MX" (single record pointing at ".") means the domain refuses all mail.
    if (mx.length === 1 && (mx[0].exchange === "" || mx[0].exchange === ".")) {
      return { ok: false, reason: "This email domain doesn't accept emails." };
    }
    if (mx.length > 0) return { ok: true };
  } catch (error) {
    if (!NO_RECORD.has(error.code)) return { ok: true, unchecked: true };
  }
  // No MX record: mail falls back to the domain's own address (A/AAAA) if it has one.
  try {
    const a = await withTimeout(dns.resolve(domain));
    if (a.length > 0) return { ok: true };
  } catch (error) {
    if (!NO_RECORD.has(error.code)) return { ok: true, unchecked: true };
  }
  return { ok: false, reason: `"${domain}" doesn't look like a real email domain. Check for typos.` };
};

/**
 * @returns {Promise<{ ok: boolean, reason?: string }>}
 */
const checkEmailDomain = async (email) => {
  const domain = String(email).split("@").pop().toLowerCase();
  if (!domain) return { ok: false, reason: "Enter a valid email address." };

  if (isTestDomain(domain)) {
    return env.NODE_ENV === "production"
      ? { ok: false, reason: "Use a real email address." }
      : { ok: true };
  }
  if (DISPOSABLE.has(domain)) {
    return { ok: false, reason: "Temporary / disposable email addresses aren't allowed." };
  }

  const suggestion = suggestDomain(domain);
  if (suggestion) return { ok: false, reason: `Did you mean ${String(email).split("@")[0]}@${suggestion}?` };

  const hit = cache.get(domain);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit;

  const result = await lookup(domain);
  if (!result.unchecked) cache.set(domain, { ...result, at: Date.now() });
  return result;
};

module.exports = { checkEmailDomain, isTestEmail, suggestDomain, DISPOSABLE };
