const crypto = require('crypto');
const User = require('../models/user.model');
const AppError = require('../utils/AppError');
const { sendEmail, emailTemplates } = require('../utils/email.utils');
const { generateSecureToken, generateOTP, hashToken } = require('../utils/token.utils');
const {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  setTokenCookies,
  clearTokenCookies,
} = require('../utils/jwt.utils');
const { redisSet, redisGet, redisDel } = require('../config/redis');
const logger = require('../utils/logger');

// ─── Helper: correct frontend URL for email links ────────────────────────────
// Set APP_URL in .env to match whatever port you're using locally:
//   vite dev:     APP_URL=http://localhost:5173
//   vite preview: APP_URL=http://localhost:4173
// In production set CLIENT_URL to your Vercel URL (APP_URL takes priority if set)
const getClientUrl = () =>
  process.env.APP_URL || process.env.CLIENT_URL || 'http://localhost:5173';



// ─── Helper ───────────────────────────────────────────────────────────────────
const issueTokens = async (user, res) => {
  const payload = { userId: user._id.toString(), role: user.role };
  const accessToken = generateAccessToken(payload);
  const refreshToken = generateRefreshToken(payload);

  // Store refresh token in Redis (7 days)
  await redisSet(`refresh:${user._id}`, refreshToken, 7 * 24 * 60 * 60);

  setTokenCookies(res, accessToken, refreshToken);
  return { accessToken, refreshToken };
};

const getClientInfo = (req) => ({
  ipAddress: req.ip || req.connection.remoteAddress,
  userAgent: req.headers['user-agent'] || '',
});

// ─── Register ─────────────────────────────────────────────────────────────────
exports.register = async (req, res, next) => {
  try {
    const { firstName, lastName, email, password } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return next(new AppError('Email already registered', 409));
    }

    const verificationToken = generateSecureToken();
    const hashedToken = hashToken(verificationToken);

    const user = await User.create({
      firstName,
      lastName,
      email,
      password,
      emailVerificationToken: hashedToken,
      emailVerificationExpiry: Date.now() + 24 * 60 * 60 * 1000, // 24h
    });

    const verifyUrl = `${getClientUrl()}/verify-email/${verificationToken}`;

    await sendEmail({
      to: user.email,
      subject: 'Verify your email',
      html: emailTemplates.verification(user.firstName, verifyUrl),
    });

    res.status(201).json({
      success: true,
      message: 'Registration successful! Please check your email to verify your account.',
    });
  } catch (error) {
    next(error);
  }
};

// ─── Verify Email ─────────────────────────────────────────────────────────────
exports.verifyEmail = async (req, res, next) => {
  try {
    const { token } = req.params;
    const hashedToken = hashToken(token);

    const user = await User.findOne({
      emailVerificationToken: hashedToken,
      emailVerificationExpiry: { $gt: Date.now() },
    });

    if (!user) {
      return next(new AppError('Invalid or expired verification link', 400));
    }

    user.isEmailVerified = true;
    user.emailVerificationToken = undefined;
    user.emailVerificationExpiry = undefined;
    await user.save({ validateBeforeSave: false });

    res.json({ success: true, message: 'Email verified successfully! You can now log in.' });
  } catch (error) {
    next(error);
  }
};

// ─── Resend Verification ──────────────────────────────────────────────────────
exports.resendVerification = async (req, res, next) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email }).select('+emailVerificationToken +emailVerificationExpiry');

    if (!user) return next(new AppError('No account with that email', 404));
    if (user.isEmailVerified) return next(new AppError('Email already verified', 400));

    const verificationToken = generateSecureToken();
    user.emailVerificationToken = hashToken(verificationToken);
    user.emailVerificationExpiry = Date.now() + 24 * 60 * 60 * 1000;
    await user.save({ validateBeforeSave: false });

    const verifyUrl = `${getClientUrl()}/verify-email/${verificationToken}`;
    await sendEmail({
      to: user.email,
      subject: 'Verify your email',
      html: emailTemplates.verification(user.firstName, verifyUrl),
    });

    res.json({ success: true, message: 'Verification email sent' });
  } catch (error) {
    next(error);
  }
};

// ─── Resend Verification (for logged-in users from profile/security page) ─────
exports.resendVerificationLoggedIn = async (req, res, next) => {
  try {
    // req.user is set by the protect middleware
    const user = await User.findById(req.user._id);

    if (!user) return next(new AppError('User not found', 404));
    if (user.isEmailVerified) return next(new AppError('Your email is already verified', 400));

    // Rate limit: prevent resend more than once per 60 seconds using Redis
    const cooldownKey = `resend_verification:${user._id}`;
    const existing = await redisGet(cooldownKey);
    if (existing) {
      return next(new AppError('Please wait 60 seconds before requesting another verification email', 429));
    }

    // Set 60s cooldown
    await redisSet(cooldownKey, '1', 60);

    const verificationToken = generateSecureToken();
    user.emailVerificationToken = hashToken(verificationToken);
    user.emailVerificationExpiry = Date.now() + 24 * 60 * 60 * 1000;
    await user.save({ validateBeforeSave: false });

    const verifyUrl = `${getClientUrl()}/verify-email/${verificationToken}`;
    await sendEmail({
      to: user.email,
      subject: 'Verify your email — ' + user.firstName,
      html: emailTemplates.verification(user.firstName, verifyUrl),
    });

    res.json({ success: true, message: 'Verification email sent! Check your inbox.' });
  } catch (error) {
    next(error);
  }
};

// ─── Login ────────────────────────────────────────────────────────────────────
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const clientInfo = getClientInfo(req);

    const user = await User.findOne({ email }).select('+password +loginActivity');
    if (!user) {
      return next(new AppError('Invalid email or password', 401));
    }

    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      // Log failed attempt
      user.addLoginActivity({ ...clientInfo, success: false });
      await user.save({ validateBeforeSave: false });
      return next(new AppError('Invalid email or password', 401));
    }

    // Block login if email not verified
    if (!user.isEmailVerified) {
      return next(new AppError('Please verify your email before logging in. Check your inbox for the verification link.', 403));
    }

    if (!user.isActive || user.isBanned) {
      return next(new AppError('Account suspended. Contact support.', 403));
    }

    // If 2FA enabled, send OTP
    if (user.twoFactorEnabled) {
      const otp = generateOTP(6);
      user.twoFactorOTP = hashToken(otp);
      user.twoFactorOTPExpiry = Date.now() + 10 * 60 * 1000; // 10 min
      await user.save({ validateBeforeSave: false });

      await sendEmail({
        to: user.email,
        subject: 'Your login OTP',
        html: emailTemplates.otpEmail(user.firstName, otp),
      });

      // Store pending 2FA session in Redis
      const pendingToken = generateSecureToken(16);
      await redisSet(`2fa_pending:${pendingToken}`, user._id.toString(), 10 * 60);

      return res.json({
        success: true,
        requires2FA: true,
        pendingToken,
        message: 'OTP sent to your email',
      });
    }

    // Log successful login
    user.lastLogin = new Date();
    user.addLoginActivity({ ...clientInfo, success: true });
    await user.save({ validateBeforeSave: false });

    await issueTokens(user, res);

    res.json({
      success: true,
      message: 'Login successful',
      user: user.toSafeObject(),
    });
  } catch (error) {
    next(error);
  }
};

// ─── Verify 2FA OTP ───────────────────────────────────────────────────────────
exports.verify2FA = async (req, res, next) => {
  try {
    const { otp, pendingToken } = req.body;
    if (!otp || !pendingToken) return next(new AppError('OTP and pending token required', 400));

    const userId = await redisGet(`2fa_pending:${pendingToken}`);
    if (!userId) return next(new AppError('Session expired. Please login again.', 401));

    const user = await User.findById(userId).select('+twoFactorOTP +twoFactorOTPExpiry +loginActivity');
    if (!user) return next(new AppError('User not found', 404));

    const hashedOTP = hashToken(otp);
    if (user.twoFactorOTP !== hashedOTP || user.twoFactorOTPExpiry < Date.now()) {
      return next(new AppError('Invalid or expired OTP', 400));
    }

    // Clear OTP
    user.twoFactorOTP = undefined;
    user.twoFactorOTPExpiry = undefined;
    user.lastLogin = new Date();
    user.addLoginActivity({ ...getClientInfo(req), success: true });
    await user.save({ validateBeforeSave: false });

    await redisDel(`2fa_pending:${pendingToken}`);
    await issueTokens(user, res);

    res.json({ success: true, message: 'Login successful', user: user.toSafeObject() });
  } catch (error) {
    next(error);
  }
};

// ─── Logout ───────────────────────────────────────────────────────────────────
exports.logout = async (req, res, next) => {
  try {
    const accessToken = req.cookies?.accessToken;
    const refreshToken = req.cookies?.refreshToken;

    // Blacklist access token in Redis (15 min TTL)
    if (accessToken) {
      await redisSet(`blacklist:at:${accessToken}`, '1', 15 * 60);
    }

    // Delete refresh token from Redis
    if (req.user) {
      await redisDel(`refresh:${req.user._id}`);
    }

    clearTokenCookies(res);
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
};

// ─── Refresh Token ────────────────────────────────────────────────────────────
exports.refreshToken = async (req, res, next) => {
  try {
    const refreshToken = req.cookies?.refreshToken;
    if (!refreshToken) return next(new AppError('No refresh token', 401));

    const decoded = verifyRefreshToken(refreshToken);

    // Validate against Redis
    const storedToken = await redisGet(`refresh:${decoded.userId}`);
    if (!storedToken || storedToken !== refreshToken) {
      return next(new AppError('Invalid refresh token', 401));
    }

    const user = await User.findById(decoded.userId);
    if (!user || !user.isActive) return next(new AppError('User not found', 401));

    const newAccessToken = generateAccessToken({ userId: user._id.toString(), role: user.role });
    res.cookie('accessToken', newAccessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      maxAge: 15 * 60 * 1000,
      path: '/',
    });

    res.json({ success: true, message: 'Token refreshed' });
  } catch (error) {
    next(new AppError('Invalid refresh token', 401));
  }
};

// ─── Forgot Password ──────────────────────────────────────────────────────────
exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });

    // Always return success to prevent email enumeration
    if (!user) {
      return res.json({ success: true, message: 'If that email exists, a reset link has been sent.' });
    }

    const resetToken = generateSecureToken();
    user.passwordResetToken = hashToken(resetToken);
    user.passwordResetExpiry = Date.now() + 60 * 60 * 1000; // 1 hour
    await user.save({ validateBeforeSave: false });

    const resetUrl = `${getClientUrl()}/reset-password/${resetToken}`;

    await sendEmail({
      to: user.email,
      subject: 'Password Reset Request',
      html: emailTemplates.passwordReset(user.firstName, resetUrl),
    });

    res.json({ success: true, message: 'If that email exists, a reset link has been sent.' });
  } catch (error) {
    next(error);
  }
};

// ─── Reset Password ───────────────────────────────────────────────────────────
exports.resetPassword = async (req, res, next) => {
  try {
    const { token } = req.params;
    const { password } = req.body;

    const hashedToken = hashToken(token);
    const user = await User.findOne({
      passwordResetToken: hashedToken,
      passwordResetExpiry: { $gt: Date.now() },
    });

    if (!user) return next(new AppError('Invalid or expired reset token', 400));

    user.password = password;
    user.passwordResetToken = undefined;
    user.passwordResetExpiry = undefined;

    // Invalidate all sessions
    await redisDel(`refresh:${user._id}`);
    await user.save();

    await sendEmail({
      to: user.email,
      subject: 'Password Changed',
      html: emailTemplates.passwordChanged(user.firstName),
    });

    clearTokenCookies(res);
    res.json({ success: true, message: 'Password reset successful. Please log in.' });
  } catch (error) {
    next(error);
  }
};

// ─── Get Me ───────────────────────────────────────────────────────────────────
exports.getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    res.json({ success: true, user: user.toSafeObject() });
  } catch (error) {
    next(error);
  }
};

// ─── Change Password ──────────────────────────────────────────────────────────
exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    const user = await User.findById(req.user._id).select('+password');
    const isValid = await user.comparePassword(currentPassword);
    if (!isValid) return next(new AppError('Current password is incorrect', 400));

    user.password = newPassword;
    await user.save();

    // Invalidate all sessions
    await redisDel(`refresh:${user._id}`);
    clearTokenCookies(res);

    await sendEmail({
      to: user.email,
      subject: 'Password Changed',
      html: emailTemplates.passwordChanged(user.firstName),
    });

    res.json({ success: true, message: 'Password changed. Please log in again.' });
  } catch (error) {
    next(error);
  }
};

// ─── Toggle 2FA ───────────────────────────────────────────────────────────────
exports.toggle2FA = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    user.twoFactorEnabled = !user.twoFactorEnabled;
    await user.save({ validateBeforeSave: false });

    res.json({
      success: true,
      message: `Two-factor authentication ${user.twoFactorEnabled ? 'enabled' : 'disabled'}`,
      twoFactorEnabled: user.twoFactorEnabled,
    });
  } catch (error) {
    next(error);
  }
};

// ─── Login History ────────────────────────────────────────────────────────────
exports.getLoginHistory = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('+loginActivity');
    res.json({ success: true, loginActivity: user.loginActivity });
  } catch (error) {
    next(error);
  }
};