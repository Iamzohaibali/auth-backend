const User = require('../models/user.model');
const AppError = require('../utils/AppError');
const bcrypt = require('bcryptjs');
const { redisDel } = require('../config/redis');

// ─── Get All Users ─────────────────────────────────────────────────────────────
exports.getAllUsers = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search, role, isActive, isBanned } = req.query;

    const query = {};
    if (search) {
      query.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName:  { $regex: search, $options: 'i' } },
        { email:     { $regex: search, $options: 'i' } },
      ];
    }
    if (role) query.role = role;
    if (isActive !== undefined) query.isActive = isActive === 'true';
    if (isBanned !== undefined) query.isBanned = isBanned === 'true';

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [users, total] = await Promise.all([
      User.find(query).select('-__v').sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)),
      User.countDocuments(query),
    ]);

    res.json({
      success: true,
      data: users,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── Get Single User ───────────────────────────────────────────────────────────
exports.getUserById = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.userId).select('-__v');
    if (!user) return next(new AppError('User not found', 404));
    res.json({ success: true, user });
  } catch (error) {
    next(error);
  }
};

// ─── Ban / Unban User ──────────────────────────────────────────────────────────
exports.banUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { reason = 'Violation of terms' } = req.body;

    if (userId === req.user._id.toString()) {
      return next(new AppError('Cannot ban yourself', 400));
    }

    const user = await User.findById(userId);
    if (!user) return next(new AppError('User not found', 404));

    user.isBanned = true;
    user.banReason = reason;
    user.isActive = false;
    await user.save({ validateBeforeSave: false });

    // Invalidate all sessions
    await redisDel(`refresh:${userId}`);

    res.json({ success: true, message: `User ${user.email} banned`, user: user.toSafeObject() });
  } catch (error) {
    next(error);
  }
};

exports.unbanUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId);
    if (!user) return next(new AppError('User not found', 404));

    user.isBanned = false;
    user.banReason = '';
    user.isActive = true;
    await user.save({ validateBeforeSave: false });

    res.json({ success: true, message: `User ${user.email} unbanned`, user: user.toSafeObject() });
  } catch (error) {
    next(error);
  }
};

// ─── Update User Role ──────────────────────────────────────────────────────────
exports.updateUserRole = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { role } = req.body;

    if (!['user', 'moderator', 'admin'].includes(role)) {
      return next(new AppError('Invalid role', 400));
    }

    if (userId === req.user._id.toString()) {
      return next(new AppError('Cannot change your own role', 400));
    }

    const user = await User.findByIdAndUpdate(userId, { role }, { new: true });
    if (!user) return next(new AppError('User not found', 404));

    res.json({ success: true, message: `Role updated to ${role}`, user: user.toSafeObject() });
  } catch (error) {
    next(error);
  }
};

// ─── Reset User Password (Admin) ───────────────────────────────────────────────
exports.adminResetPassword = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { newPassword } = req.body;

    if (!newPassword || newPassword.length < 6) {
      return next(new AppError('Password must be at least 6 characters', 400));
    }

    const user = await User.findById(userId);
    if (!user) return next(new AppError('User not found', 404));

    user.password = newPassword;
    await user.save();

    await redisDel(`refresh:${userId}`);

    res.json({ success: true, message: 'User password reset successfully' });
  } catch (error) {
    next(error);
  }
};

// ─── Delete User ───────────────────────────────────────────────────────────────
exports.deleteUser = async (req, res, next) => {
  try {
    const { userId } = req.params;
    if (userId === req.user._id.toString()) {
      return next(new AppError('Cannot delete your own account via admin panel', 400));
    }

    const user = await User.findByIdAndDelete(userId);
    if (!user) return next(new AppError('User not found', 404));

    await redisDel(`refresh:${userId}`);

    res.json({ success: true, message: 'User deleted' });
  } catch (error) {
    next(error);
  }
};

// ─── Statistics ────────────────────────────────────────────────────────────────
exports.getStats = async (req, res, next) => {
  try {
    const [
      totalUsers,
      activeUsers,
      bannedUsers,
      verifiedUsers,
      roleCounts,
      recentUsers,
      usersThisMonth,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isActive: true, isBanned: false }),
      User.countDocuments({ isBanned: true }),
      User.countDocuments({ isEmailVerified: true }),
      User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
      User.find().sort({ createdAt: -1 }).limit(5).select('firstName lastName email role createdAt avatar'),
      User.countDocuments({
        createdAt: { $gte: new Date(new Date().setDate(1)) },
      }),
    ]);

    res.json({
      success: true,
      stats: {
        totalUsers,
        activeUsers,
        bannedUsers,
        verifiedUsers,
        unverifiedUsers: totalUsers - verifiedUsers,
        usersThisMonth,
        roleBreakdown: roleCounts.reduce((acc, r) => ({ ...acc, [r._id]: r.count }), {}),
        recentUsers,
      },
    });
  } catch (error) {
    next(error);
  }
};