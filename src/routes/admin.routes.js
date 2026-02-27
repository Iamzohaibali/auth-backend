const express = require('express');
const router = express.Router();
const adminController = require('../controllers/admin.controller');
const { protect, restrictTo } = require('../middleware/auth.middleware');

// All admin routes require authentication + admin or moderator role
router.use(protect);

// Moderator can access user listing + read operations
router.get('/users',          restrictTo('admin', 'moderator'), adminController.getAllUsers);
router.get('/users/:userId',  restrictTo('admin', 'moderator'), adminController.getUserById);
router.get('/stats',          restrictTo('admin', 'moderator'), adminController.getStats);

// Only admin can modify
router.patch('/users/:userId/ban',            restrictTo('admin'), adminController.banUser);
router.patch('/users/:userId/unban',          restrictTo('admin'), adminController.unbanUser);
router.patch('/users/:userId/role',           restrictTo('admin'), adminController.updateUserRole);
router.patch('/users/:userId/reset-password', restrictTo('admin'), adminController.adminResetPassword);
router.delete('/users/:userId',               restrictTo('admin'), adminController.deleteUser);

module.exports = router;