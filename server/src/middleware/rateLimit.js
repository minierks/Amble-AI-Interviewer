/**
 * Tiny in-memory rate limiter (no extra dependency).
 * Good enough for a single server; use a shared store (Redis) if you run several.
 */
const createRateLimiter = ({ windowMs, max, key, message }) => {
  const hits = new Map(); // key -> { count, resetAt }

  // Drop expired entries now and then so the map can't grow forever.
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }, windowMs).unref();

  return (req, res, next) => {
    const k = key(req);
    const now = Date.now();
    let entry = hits.get(k);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(k, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      res.setHeader("Retry-After", Math.ceil((entry.resetAt - now) / 1000));
      return res.status(429).json({ success: false, message });
    }
    next();
  };
};

// 10 login attempts per email + IP every 15 minutes
const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  key: (req) => `${req.ip}|${String(req.body?.email || "").toLowerCase()}`,
  message: "Too many sign-in attempts. Please wait a few minutes and try again.",
});

// 20 new accounts per IP per hour in production (relaxed in development for testing)
const registerLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: require("../config/env").NODE_ENV === "production" ? 20 : 500,
  key: (req) => req.ip,
  message: "Too many accounts created from this network. Please try again later.",
});

module.exports = { createRateLimiter, loginLimiter, registerLimiter };
