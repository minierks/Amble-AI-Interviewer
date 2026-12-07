require("dotenv").config();

const path = require("path");

const parseBoolean = (name, value, fallback) => {
  if (value === undefined || value === "") return fallback;
  if (value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  throw new Error(`${name} must be true or false.`);
};

const parseInteger = (name, value, fallback, min = 0, max = Number.MAX_SAFE_INTEGER) => {
  if (value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}.`);
  }
  return parsed;
};

const normalizeOrigin = (value, name) => {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must contain valid origins.`);
  }

  if (url.username || url.password || url.search || url.hash || (url.pathname && url.pathname !== "/")) {
    throw new Error(`${name} entries must be origins without credentials, paths, queries, or fragments.`);
  }
  if (url.protocol === "chrome-extension:" && url.hostname) {
    return `chrome-extension://${url.host}`;
  }
  if (!["http:", "https:"].includes(url.protocol) || !url.hostname) {
    throw new Error(`${name} entries must use HTTP(S) or chrome-extension origins.`);
  }
  return url.origin;
};

const nodeEnv = process.env.NODE_ENV || "development";
if (!["development", "test", "production"].includes(nodeEnv)) {
  throw new Error("NODE_ENV must be development, test, or production.");
}

const clientUrl = normalizeOrigin(process.env.CLIENT_URL || "http://localhost:5173", "CLIENT_URL");
const corsOrigins = [...new Set([
  clientUrl,
  ...(process.env.CORS_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map((origin) => normalizeOrigin(origin, "CORS_ORIGINS")),
])];
const cloudinaryFolder = process.env.CLOUDINARY_FOLDER || "amble";
if (!/^[A-Za-z0-9/_-]+$/.test(cloudinaryFolder) || cloudinaryFolder.startsWith("/") || cloudinaryFolder.endsWith("/")) {
  throw new Error("CLOUDINARY_FOLDER must contain only letters, numbers, slashes, underscores, and hyphens.");
}

const trustProxyValue = process.env.TRUST_PROXY;
const trustProxy = trustProxyValue === undefined
  ? nodeEnv === "production" ? 1 : false
  : trustProxyValue === "true"
    ? true
    : trustProxyValue === "false"
      ? false
      : parseInteger("TRUST_PROXY", trustProxyValue, 0);

const uploadsDir = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, "..", "uploads"));

const env = {
  PORT: parseInteger("PORT", process.env.PORT, 5000, 1, 65535),
  NODE_ENV: nodeEnv,
  CLIENT_URL: clientUrl,
  CORS_ORIGINS: corsOrigins,
  TRUST_PROXY: trustProxy,

  DATABASE_URL: process.env.DATABASE_URL || "",
  DATABASE_SSL: parseBoolean("DATABASE_SSL", process.env.DATABASE_SSL, true),
  DATABASE_SSL_REJECT_UNAUTHORIZED: parseBoolean(
    "DATABASE_SSL_REJECT_UNAUTHORIZED",
    process.env.DATABASE_SSL_REJECT_UNAUTHORIZED,
    true
  ),
  DATABASE_SSL_CA: process.env.DATABASE_SSL_CA || "",
  DB_POOL_MAX: parseInteger("DB_POOL_MAX", process.env.DB_POOL_MAX, 10, 1),
  DB_IDLE_TIMEOUT_MS: parseInteger("DB_IDLE_TIMEOUT_MS", process.env.DB_IDLE_TIMEOUT_MS, 30000),
  DB_CONNECTION_TIMEOUT_MS: parseInteger("DB_CONNECTION_TIMEOUT_MS", process.env.DB_CONNECTION_TIMEOUT_MS, 10000, 1),
  DB_KEEPALIVE_INTERVAL_MS: parseInteger("DB_KEEPALIVE_INTERVAL_MS", process.env.DB_KEEPALIVE_INTERVAL_MS, 0),
  DB_AUTO_MIGRATE: parseBoolean(
    "DB_AUTO_MIGRATE",
    process.env.DB_AUTO_MIGRATE,
    nodeEnv !== "production"
  ),

  JWT_SECRET: process.env.JWT_SECRET || "",
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "1d",

  DEEPGRAM_API_KEY: process.env.DEEPGRAM_API_KEY || "",
  DEEPGRAM_LANGUAGE: process.env.DEEPGRAM_LANGUAGE || "en",
  GROQ_API_KEY: process.env.GROQ_API_KEY || "",
  GROQ_MODEL: process.env.GROQ_MODEL || "openai/gpt-oss-120b",

  CLOUDINARY_URL: process.env.CLOUDINARY_URL || "",
  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || "",
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY || "",
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET || "",
  CLOUDINARY_FOLDER: cloudinaryFolder,

  SMTP_HOST: process.env.SMTP_HOST || "smtp.gmail.com",
  SMTP_PORT: parseInteger("SMTP_PORT", process.env.SMTP_PORT, 465, 1, 65535),
  SMTP_SECURE: parseBoolean("SMTP_SECURE", process.env.SMTP_SECURE, true),
  SMTP_USER: process.env.SMTP_USER || "",
  SMTP_PASS: (process.env.SMTP_PASS || "").replace(/\s+/g, ""),
  MAIL_BRAND: process.env.MAIL_BRAND || "Amble",

  UPLOAD_DIR: uploadsDir,
  RESUME_UPLOAD_MAX_BYTES: parseInteger(
    "RESUME_UPLOAD_MAX_BYTES",
    process.env.RESUME_UPLOAD_MAX_BYTES,
    5 * 1024 * 1024,
    1
  ),
  AUDIO_UPLOAD_MAX_BYTES: parseInteger(
    "AUDIO_UPLOAD_MAX_BYTES",
    process.env.AUDIO_UPLOAD_MAX_BYTES,
    500 * 1024 * 1024,
    1
  ),
  PRACTICE_AUDIO_MAX_BYTES: parseInteger(
    "PRACTICE_AUDIO_MAX_BYTES",
    process.env.PRACTICE_AUDIO_MAX_BYTES,
    25 * 1024 * 1024,
    1
  ),
  SOCKET_MAX_HTTP_BUFFER_SIZE: parseInteger(
    "SOCKET_MAX_HTTP_BUFFER_SIZE",
    process.env.SOCKET_MAX_HTTP_BUFFER_SIZE,
    1 * 1024 * 1024,
    1024
  ),

  validateProductionConfig(config = env) {
    if (config.NODE_ENV !== "production") return;

    const errors = [];
    for (const key of [
      "DATABASE_URL",
      "DEEPGRAM_API_KEY",
      "GROQ_API_KEY",
      "SMTP_USER",
      "SMTP_PASS",
    ]) {
      if (!config[key]) errors.push(`${key} is required`);
    }
    const hasCloudinaryUrl = Boolean(config.CLOUDINARY_URL);
    const cloudinaryFields = [
      config.CLOUDINARY_CLOUD_NAME,
      config.CLOUDINARY_API_KEY,
      config.CLOUDINARY_API_SECRET,
    ];
    if (!hasCloudinaryUrl && !cloudinaryFields.every(Boolean)) {
      errors.push("CLOUDINARY_URL or all of CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are required");
    }
    if (hasCloudinaryUrl) {
      try {
        const cloudinaryUrl = new URL(config.CLOUDINARY_URL);
        if (
          cloudinaryUrl.protocol !== "cloudinary:" ||
          !cloudinaryUrl.hostname ||
          !cloudinaryUrl.username ||
          !cloudinaryUrl.password
        ) {
          throw new Error();
        }
      } catch {
        errors.push("CLOUDINARY_URL must be a valid cloudinary:// API URL");
      }
    }
    if (config.JWT_SECRET.length < 32 || /your_|replace_|placeholder/i.test(config.JWT_SECRET)) {
      errors.push("JWT_SECRET must be a non-placeholder secret of at least 32 characters");
    }
    if (!config.CLIENT_URL.startsWith("https://")) {
      errors.push("CLIENT_URL must use HTTPS");
    }
    if (!config.DATABASE_SSL || !config.DATABASE_SSL_REJECT_UNAUTHORIZED) {
      errors.push("DATABASE_SSL and DATABASE_SSL_REJECT_UNAUTHORIZED must both be true");
    }
    if (config.TRUST_PROXY === true) {
      errors.push("TRUST_PROXY must be a specific proxy hop count, not true");
    }
    if (config.DB_AUTO_MIGRATE) {
      errors.push("DB_AUTO_MIGRATE must be false in production; apply migrations before deployment");
    }
    if (config.CORS_ORIGINS.some((origin) => origin.startsWith("http://"))) {
      errors.push("CORS_ORIGINS must not include insecure HTTP origins in production");
    }

    if (errors.length) {
      throw new Error(`Invalid production configuration: ${errors.join("; ")}`);
    }
  },
};

module.exports = env;
