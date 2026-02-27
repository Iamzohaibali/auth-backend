const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const { protect, requireEmailVerified } = require('../middleware/auth.middleware');
const { authLimiter, passwordResetLimiter } = require('../middleware/rateLimiter');
const {
  registerValidator,
  loginValidator,
  changePasswordValidator,
  resetPasswordValidator,
} = require('../validators/auth.validators');

// Public routes
router.post('/register',        authLimiter, registerValidator, authController.register);
router.post('/login',           authLimiter, loginValidator,    authController.login);
router.post('/verify-2fa',      authLimiter,                    authController.verify2FA);
router.get ('/verify-email/:token',                             authController.verifyEmail);
router.post('/resend-verification', authLimiter,                authController.resendVerification);
router.post('/forgot-password', passwordResetLimiter,           authController.forgotPassword);
router.post('/reset-password/:token', resetPasswordValidator,   authController.resetPassword);
router.post('/refresh-token',                                   authController.refreshToken);

// Protected routes
router.use(protect);

router.post('/logout',                          authController.logout);
router.get ('/me',                              authController.getMe);
router.post('/resend-verification-loggedin',    authController.resendVerificationLoggedIn);
router.post('/change-password', requireEmailVerified, changePasswordValidator, authController.changePassword);
router.post('/toggle-2fa',      requireEmailVerified, authController.toggle2FA);
router.get ('/login-history',                   authController.getLoginHistory);

module.exports = router;