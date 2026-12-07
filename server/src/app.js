const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const routes = require('./routes');
const errorHandler = require('./middleware/errorHandler');
const notFound = require('./middleware/notFound');

const app = express();
const env = require("./config/env");

// Middleware
app.set("trust proxy", env.TRUST_PROXY);
app.use(cors(require('./config/cors').corsOptions));
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(morgan(env.NODE_ENV === "production" ? ":method :status :response-time ms" : "dev"));
app.use(express.json());
app.use(cookieParser());

// Uploaded resumes and audio are private: they are NOT served statically.
// Resumes are available to the owning interviewer via GET /api/interviews/:id/resume/file.

// Routes
app.use('/api', routes);

// Error Handling
app.use(notFound);
app.use(errorHandler);

module.exports = app;