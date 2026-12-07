const { Server } = require('socket.io');
const env = require('../config/env');
const logger = require('../config/logger');
const registerInterviewEvents = require("./interview.socket");
const { verifyToken } = require("../utils/jwt");

let io;

/**
 * Initialize Socket.IO
 */
const { isAllowedOrigin } = require("../config/cors");

const initializeSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: (origin, callback) => {
        if (isAllowedOrigin(origin)) {
          return callback(null, true);
        }
        logger.warn(`[Socket CORS] Origin rejected: ${origin}`);
        return callback(new Error(`CORS origin not allowed: ${origin}`), false);
      },
      methods: ["GET", "POST"],
      credentials: true,
    },
    maxHttpBufferSize: env.SOCKET_MAX_HTTP_BUFFER_SIZE,
  });

  // Every socket must present a valid JWT: io(url, { auth: { token } }).
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("Not authorized. Please sign in."));
    try {
      const decoded = verifyToken(token);
      if (decoded.verified === false) return next(new Error("Please verify your email address first."));
      socket.authUser = { id: decoded.id, email: decoded.email, role: decoded.role };
      return next();
    } catch {
      return next(new Error("Your session has expired. Please sign in again."));
    }
  });

  registerInterviewEvents(io);

  return io;
};

/**
 * Get Socket.IO instance
 */
const getIO = () => {
  if (!io) {
    throw new Error("Socket.IO has not been initialized.");
  }

  return io;
};

module.exports = {
  initializeSocket,
  getIO,
};