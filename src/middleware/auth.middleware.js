const { verifyAccessToken, verifyRefreshToken, generateAccessToken, setTokenCookies } = require('../utils/jwt.utils');
const User = require('../models/user.model');
const AppError = require('../utils/AppError');
const { redisGet } = require('../config/redis');
const logger = require('../utils/logger');

// ─── Protect: Verify JWT ──────────────────────────────────────────────────────
const protect = async (req, res, next) => {
  try {
    let token = req.cookies?.accessToken;

    // Also support Bearer token (for mobile clients)
    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return next(new AppError('You are not logged in. Please log in.', 401));
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch (err) {
      // Try refresh token rotation
      const refreshToken = req.cookies?.refreshToken;
      if (!refreshToken) {
        return next(new AppError('Session expired. Please log in again.', 401));
      }

      try {
        const refreshDecoded = verifyRefreshToken(refreshToken);

        // Check if refresh token is blacklisted in Redis
        const isBlacklisted = await redisGet(`blacklist:${refreshToken}`);
        if (isBlacklisted) {
          return next(new AppError('Session invalidated. Please log in again.', 401));
        }

        // Issue new access token
        const newAccessToken = generateAccessToken({ userId: refreshDecoded.userId, role: refreshDecoded.role });
        res.cookie('accessToken', newAccessToken, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
          maxAge: 15 * 60 * 1000,
          path: '/',
        });
        decoded = refreshDecoded;
      } catch (refreshErr) {
        return next(new AppError('Session expired. Please log in again.', 401));
      }
    }

    // Check if token is blacklisted (logout)
    const isBlacklisted = await redisGet(`blacklist:at:${token}`);
    if (isBlacklisted) {
      return next(new AppError('Token invalidated. Please log in again.', 401));
    }

    const user = await User.findById(decoded.userId).select('+loginActivity');
    if (!user) {
      return next(new AppError('User no longer exists.', 401));
    }

    if (!user.isActive || user.isBanned) {
      return next(new AppError('Account suspended. Contact support.', 403));
    }

    req.user = user;
    next();
  } catch (error) {
    logger.error('Auth middleware error:', error);
    next(new AppError('Authentication failed.', 401));
  }
};

// ─── Restrict to roles ────────────────────────────────────────────────────────
const restrictTo = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to perform this action.', 403));
    }
    next();
  };
};

// ─── Optional auth (for public routes that benefit from user context) ─────────
const optionalAuth = async (req, res, next) => {
  try {
    const token = req.cookies?.accessToken;
    if (token) {
      const decoded = verifyAccessToken(token);
      req.user = await User.findById(decoded.userId);
    }
  } catch {
    // Silent fail - optional auth
  }
  next();
};

// ─── Email verified guard ─────────────────────────────────────────────────────
const requireEmailVerified = (req, res, next) => {
  if (!req.user.isEmailVerified) {
    return next(new AppError('Please verify your email first.', 403));
  }
  next();
};

module.exports = { protect, restrictTo, optionalAuth, requireEmailVerified };