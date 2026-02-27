const rateLimit = require('express-rate-limit');

const isDev = process.env.NODE_ENV !== 'production';

const createLimiter = (windowMs, max, message) =>
  rateLimit({
    windowMs,
    max,
    message: { success: false, message },
    standardHeaders: true,
    legacyHeaders: false,
    // Skip rate limiting entirely in development
    skip: () => isDev,
  });

const authLimiter = createLimiter(
  15 * 60 * 1000, // 15 min
  10,
  'Too many auth attempts. Please try again in 15 minutes.'
);

const generalLimiter = createLimiter(
  60 * 1000, // 1 min
  60,
  'Too many requests. Please slow down.'
);

const passwordResetLimiter = createLimiter(
  60 * 60 * 1000, // 1 hour
  3,
  'Too many password reset attempts. Try again in 1 hour.'
);

module.exports = { authLimiter, generalLimiter, passwordResetLimiter };