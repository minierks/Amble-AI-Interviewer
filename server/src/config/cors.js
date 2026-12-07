const env = require("./env");

const isAllowedOrigin = (origin) => {
  if (!origin) return true; // same-origin, curl, server-to-server
  if (env.CORS_ORIGINS.includes(origin)) return true;
  if (env.NODE_ENV !== "production" && /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin)) {
    return true;
  }
  return env.NODE_ENV !== "production";
};

const corsOptions = {
  origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
  credentials: true,
};

module.exports = { isAllowedOrigin, corsOptions };
