const User = require('../models/user.model');
const AppError = require('../utils/AppError');
const cloudinary = require('../config/cloudinary');
const { sendEmail, emailTemplates } = require('../utils/email.utils');
const { generateSecureToken, hashToken } = require('../utils/token.utils');
const logger = require('../utils/logger');

// ─── Get Profile ──────────────────────────────────────────────────────────────
exports.getProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    res.json({ success: true, user: user.toSafeObject() });
  } catch (error) {
    next(error);
  }
};

// ─── Update Profile ───────────────────────────────────────────────────────────
exports.updateProfile = async (req, res, next) => {
  try {
    const allowedFields = ['firstName', 'lastName', 'bio', 'phone', 'location', 'website'];
    const updates = {};
    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    });

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    res.json({ success: true, message: 'Profile updated', user: user.toSafeObject() });
  } catch (error) {
    next(error);
  }
};

// ─── Upload Avatar ────────────────────────────────────────────────────────────
exports.uploadAvatar = async (req, res, next) => {
  try {
    if (!req.file) return next(new AppError('No image provided', 400));

    const user = await User.findById(req.user._id);

    // Delete old avatar from Cloudinary
    if (user.avatar?.publicId) {
      await cloudinary.uploader.destroy(user.avatar.publicId);
    }

    // Upload to Cloudinary
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'mern-auth/avatars',
          transformation: [{ width: 200, height: 200, crop: 'fill', gravity: 'face' }],
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      );
      stream.end(req.file.buffer);
    });

    user.avatar = { url: result.secure_url, publicId: result.public_id };
    await user.save({ validateBeforeSave: false });

    res.json({ success: true, message: 'Avatar uploaded', avatar: user.avatar });
  } catch (error) {
    logger.error('Avatar upload error:', error);
    next(new AppError('Avatar upload failed', 500));
  }
};

// ─── Delete Avatar ────────────────────────────────────────────────────────────
exports.deleteAvatar = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (user.avatar?.publicId) {
      await cloudinary.uploader.destroy(user.avatar.publicId);
    }
    user.avatar = { url: '', publicId: '' };
    await user.save({ validateBeforeSave: false });

    res.json({ success: true, message: 'Avatar removed' });
  } catch (error) {
    next(error);
  }
};

// ─── Update Email (sends verification to new email) ───────────────────────────
exports.requestEmailUpdate = async (req, res, next) => {
  try {
    const { newEmail } = req.body;
    if (!newEmail) return next(new AppError('New email required', 400));

    const existing = await User.findOne({ email: newEmail });
    if (existing) return next(new AppError('Email already in use', 409));

    const token = generateSecureToken();
    // Store pending email change in Redis (24h)
    const { redisSet } = require('../config/redis');
    await redisSet(`email_change:${hashToken(token)}`, JSON.stringify({
      userId: req.user._id.toString(),
      newEmail,
    }), 24 * 60 * 60);

    const verifyUrl = `${getClientUrl()}/confirm-email-change/${token}`;
    await sendEmail({
      to: newEmail,
      subject: 'Confirm Email Change',
      html: emailTemplates.verification(req.user.firstName, verifyUrl),
    });

    res.json({ success: true, message: 'Confirmation email sent to new address' });
  } catch (error) {
    next(error);
  }
};

exports.confirmEmailUpdate = async (req, res, next) => {
  try {
    const { token } = req.params;
    const { redisGet, redisDel } = require('../config/redis');

    const data = await redisGet(`email_change:${hashToken(token)}`);
    if (!data) return next(new AppError('Invalid or expired token', 400));

    const { userId, newEmail } = data;
    await User.findByIdAndUpdate(userId, { email: newEmail, isEmailVerified: true });
    await redisDel(`email_change:${hashToken(token)}`);

    res.json({ success: true, message: 'Email updated successfully' });
  } catch (error) {
    next(error);
  }
};

// ─── Delete Account ───────────────────────────────────────────────────────────
exports.deleteAccount = async (req, res, next) => {
  try {
    const { password } = req.body;

    const user = await User.findById(req.user._id).select('+password');
    const isValid = await user.comparePassword(password);
    if (!isValid) return next(new AppError('Incorrect password', 400));

    // Delete avatar from Cloudinary
    if (user.avatar?.publicId) {
      await cloudinary.uploader.destroy(user.avatar.publicId);
    }

    const { clearTokenCookies } = require('../utils/jwt.utils');
    const { redisDel } = require('../config/redis');

// Use production URL for emails — never localhost in production
const getClientUrl = () => process.env.CLIENT_URL || 'http://localhost:5173';


    await redisDel(`refresh:${user._id}`);

    await User.findByIdAndDelete(req.user._id);
    clearTokenCookies(res);

    res.json({ success: true, message: 'Account deleted' });
  } catch (error) {
    next(error);
  }
};