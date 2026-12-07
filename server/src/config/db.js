const { Pool, types } = require("pg");

// TIMESTAMP (without time zone) columns hold UTC values written by NOW() on the
// UTC database server. pg would read them as *local* time (IST = 5h30 off), which
// made the live timer start at 05:30:00. Read them as UTC instead.
types.setTypeParser(1114, (value) => (value === null ? null : new Date(`${value.replace(" ", "T")}Z`)));
const env = require("./env");

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  ssl: env.DATABASE_SSL
    ? {
        rejectUnauthorized: env.DATABASE_SSL_REJECT_UNAUTHORIZED,
        ...(env.DATABASE_SSL_CA ? { ca: env.DATABASE_SSL_CA } : {}),
      }
    : false,
  max: env.DB_POOL_MAX,
  idleTimeoutMillis: env.DB_IDLE_TIMEOUT_MS,
  connectionTimeoutMillis: env.DB_CONNECTION_TIMEOUT_MS,
});

pool.on("error", (error) => {
  console.error("[DB Pool] Unexpected idle PostgreSQL client error:", error.message);
});

let keepalive;

const connectDB = async () => {
  try {
    const client = await pool.connect();
    console.log("✅ PostgreSQL connected successfully!");
    client.release();

    if (env.DB_KEEPALIVE_INTERVAL_MS > 0) {
      keepalive = setInterval(async () => {
        try {
          await pool.query("SELECT 1");
        } catch (e) {
          console.warn("[DB Keepalive] ping failed:", e.message);
        }
      }, env.DB_KEEPALIVE_INTERVAL_MS);
      keepalive.unref();
    }

  } catch (error) {
    console.error("❌ Database connection failed");
    throw error;
  }
};

const stopKeepalive = () => {
  if (keepalive) clearInterval(keepalive);
};

module.exports = {
  pool,
  connectDB,
  stopKeepalive,
};