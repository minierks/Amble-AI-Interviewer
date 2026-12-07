const fs = require("fs");
const http = require("http");
const path = require("path");

const app = require("./app");
const env = require("./config/env");
const logger = require("./config/logger");
const { initializeSocket } = require("./sockets/socket");
const { connectDB, pool, stopKeepalive } = require("./config/db");

const MIGRATIONS = [
  ["migration_phase3.sql", "Phase 3: audio and transcript"],
  ["migration_phase4.sql", "Phase 4: reports"],
  ["migration_phase5.sql", "Phase 5: analytics"],
  ["migration_phase6.sql", "Phase 6: candidate accounts"],
  ["migration_phase7.sql", "Phase 7: profession tracks"],
  ["migration_phase8.sql", "Phase 8: practice interviews"],
  ["migration_phase9.sql", "Phase 9: extension and share links"],
  ["migration_phase10.sql", "Phase 10: email verification and invites"],
];

const verifySchema = async () => {
  const requiredTables = [
    "users",
    "interviews",
    "resumes",
    "transcripts",
    "reports",
    "interview_audio",
    "candidate_reports",
    "interviewer_reports",
    "interview_analytics",
    "email_verifications",
  ];
  const requiredColumns = {
    users: ["role", "email_verified"],
    interviews: [
      "candidate_id",
      "profession",
      "experience_level",
      "mode",
      "practice_config",
      "source",
      "report_share_token",
      "invite_status",
    ],
    transcripts: ["speaker_type", "start_time", "end_time", "sequence_num"],
    interview_audio: ["file_path", "speaker_map"],
  };

  const { rows: tableRows } = await pool.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = current_schema()
       AND table_name = ANY($1::text[])`,
    [requiredTables]
  );
  const existingTables = new Set(tableRows.map(({ table_name }) => table_name));
  const missingTables = requiredTables.filter((table) => !existingTables.has(table));

  const { rows: columnRows } = await pool.query(
    `SELECT table_name, column_name
     FROM information_schema.columns
     WHERE table_schema = current_schema()
       AND table_name = ANY($1::text[])`,
    [Object.keys(requiredColumns)]
  );
  const existingColumns = new Set(columnRows.map(({ table_name, column_name }) => `${table_name}.${column_name}`));
  const missingColumns = Object.entries(requiredColumns).flatMap(([table, columns]) =>
    columns.filter((column) => !existingColumns.has(`${table}.${column}`)).map((column) => `${table}.${column}`)
  );

  if (missingTables.length || missingColumns.length) {
    const missing = [...missingTables, ...missingColumns];
    throw new Error(
      `Database schema is missing required items: ${missing.join(", ")}. Run "npm run db:setup" from the server directory before deploying.`
    );
  }
};

const runMigrations = async () => {
  for (const [file, label] of MIGRATIONS) {
    const sql = fs.readFileSync(path.join(__dirname, "..", "..", "database", file), "utf-8");
    await pool.query(sql);
    logger.info(`Database migration applied: ${label}`);
  }
};

const autoProcessUploadedAudio = async () => {
  const { processAudio } = require("./services/transcription/transcription.service");
  const result = await pool.query("SELECT interview_id FROM interview_audio WHERE status = 'uploaded'");
  if (result.rows.length > 0) {
    logger.info(`[Startup] Found ${result.rows.length} audio file(s) in 'uploaded' status. Starting background transcription...`);
    for (const row of result.rows) {
      processAudio(row.interview_id);
    }
  }
};

const closeServer = (io, signal) => {
  logger.info(`Received ${signal}; shutting down.`);
  const forceExit = setTimeout(() => {
    logger.error("Graceful shutdown timed out.");
    process.exit(1);
  }, 10000);
  forceExit.unref();

  io.close(async () => {
    stopKeepalive();
    try {
      await pool.end();
      clearTimeout(forceExit);
      logger.info("Server shutdown complete.");
      process.exitCode = 0;
    } catch (error) {
      logger.error("Failed to close the database pool:", error.message);
      process.exitCode = 1;
    }
  });
};

const startServer = async () => {
  try {
    env.validateProductionConfig();
    await connectDB();

    if (env.DB_AUTO_MIGRATE) {
      await runMigrations();
    }
    await verifySchema();
    await autoProcessUploadedAudio();

    const server = http.createServer(app);
    const io = initializeSocket(server);

    server.once("error", (error) => {
      if (error.code === "EADDRINUSE") {
        logger.error(`Port ${env.PORT} is already in use. Set a different PORT.`);
      } else {
        logger.error("Failed to start server:", error.message);
      }
      process.exit(1);
    });

    server.listen(env.PORT, "0.0.0.0", () => {
      logger.info(`Server running in ${env.NODE_ENV} mode on port ${env.PORT}`);
    });

    process.once("SIGTERM", () => closeServer(io, "SIGTERM"));
    process.once("SIGINT", () => closeServer(io, "SIGINT"));
  } catch (error) {
    logger.error("Failed to start server:", error.message);
    process.exit(1);
  }
};

startServer();
