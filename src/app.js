require('dotenv').config();
const express = require('express');
const helmet  = require('helmet');
const cors    = require('cors');
const cookieParser = require('cookie-parser');
const morgan  = require('morgan');
const { globalErrorHandler, notFound } = require('./middleware/errorHandler');
const logger  = require('./utils/logger');

const app = express();

// ─── Security ─────────────────────────────────────────────────────────────────
app.use(helmet());

// ─── CORS ─────────────────────────────────────────────────────────────────────
// Covers: exact CLIENT_URL, all *.vercel.app preview deployments, localhost dev
const isAllowedOrigin = (origin) => {
  if (!origin) return true;                                      // Postman / curl / mobile
  if (origin === process.env.CLIENT_URL) return true;            // production frontend
  if (process.env.APP_URL && origin === process.env.APP_URL) return true; // local override
  if (/\.vercel\.app$/.test(origin)) return true;                // ALL Vercel preview URLs
  if (/^http:\/\/localhost(:\d+)?$/.test(origin)) return true;   // any localhost port (5173 dev, 4173 preview, etc)
  if (/^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin)) return true;
  return false;
};

app.use(cors({
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin)) return callback(null, true);
    logger.warn(`CORS blocked: ${origin}`);
    callback(new Error(`CORS blocked: ${origin}`));
  },
  credentials: true,
  methods:  ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
}));

// ✅ Manual OPTIONS safety net — handles preflight for ALL routes including wildcards
app.options('/{*path}', (req, res) => {
  const origin = req.headers.origin;
  if (isAllowedOrigin(origin)) {
    res.header('Access-Control-Allow-Origin',      origin || '*');
    res.header('Access-Control-Allow-Credentials', 'true');
    res.header('Access-Control-Allow-Methods',     'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.header('Access-Control-Allow-Headers',     'Content-Type,Authorization,X-Requested-With');
  }
  res.sendStatus(200);
});

// ─── Body Parsing ─────────────────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// ─── Logging ──────────────────────────────────────────────────────────────────
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined', {
    stream: { write: (message) => logger.info(message.trim()) },
  }));
}

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString(), env: process.env.NODE_ENV });
});

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use('/api/auth',    require('./routes/auth.routes'));
app.use('/api/users',   require('./routes/user.routes'));
app.use('/api/admin',   require('./routes/admin.routes'));
app.use('/api/profile', require('./routes/profile.routes'));

// ─── Error Handling ───────────────────────────────────────────────────────────
app.use(notFound);
app.use(globalErrorHandler);

module.exports = app;