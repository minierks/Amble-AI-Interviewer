const test = require("node:test");
const assert = require("node:assert/strict");
const env = require("../../src/config/env");
const { isAllowedOrigin } = require("../../src/config/cors");

const validProductionConfig = {
  ...env,
  NODE_ENV: "production",
  CLIENT_URL: "https://interviews.example.com",
  CORS_ORIGINS: ["https://interviews.example.com"],
  DATABASE_URL: "postgresql://db.example.com/app",
  DATABASE_SSL: true,
  DATABASE_SSL_REJECT_UNAUTHORIZED: true,
  DB_AUTO_MIGRATE: false,
  TRUST_PROXY: 1,
  JWT_SECRET: "a".repeat(40),
  DEEPGRAM_API_KEY: "configured",
  GROQ_API_KEY: "configured",
  SMTP_USER: "mail@example.com",
  SMTP_PASS: "configured",
  CLOUDINARY_URL: "cloudinary://123456:secret@cloud-name",
  CLOUDINARY_CLOUD_NAME: "",
  CLOUDINARY_API_KEY: "",
  CLOUDINARY_API_SECRET: "",
};

test("production configuration rejects missing secrets and insecure database/client settings", () => {
  const config = {
    ...validProductionConfig,
    DATABASE_URL: "",
    JWT_SECRET: "weak",
    CLIENT_URL: "http://interviews.example.com",
    DATABASE_SSL: false,
    GROQ_API_KEY: "",
    DB_AUTO_MIGRATE: true,
  };

  assert.throws(
    () => env.validateProductionConfig(config),
    /DATABASE_URL is required.*GROQ_API_KEY is required.*JWT_SECRET.*CLIENT_URL.*DATABASE_SSL.*DB_AUTO_MIGRATE/
  );
});

test("production configuration accepts complete secure settings", () => {
  assert.doesNotThrow(() => env.validateProductionConfig(validProductionConfig));
});

test("production CORS accepts only explicitly configured origins", () => {
  const previousNodeEnv = env.NODE_ENV;
  const previousOrigins = env.CORS_ORIGINS;
  try {
    env.NODE_ENV = "production";
    env.CORS_ORIGINS = ["https://interviews.example.com"];
    assert.equal(isAllowedOrigin("https://interviews.example.com"), true);
    assert.equal(isAllowedOrigin("https://preview.vercel.app"), false);
    assert.equal(isAllowedOrigin("http://localhost:5173"), false);
    assert.equal(isAllowedOrigin(undefined), true);
  } finally {
    env.NODE_ENV = previousNodeEnv;
    env.CORS_ORIGINS = previousOrigins;
  }
});
