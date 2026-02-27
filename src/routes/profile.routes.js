const express = require('express');
const router = express.Router();
const profileController = require('../controllers/profile.controller');
const { protect, requireEmailVerified } = require('../middleware/auth.middleware');
const upload = require('../middleware/upload.middleware');

router.use(protect);

router.get('/',              profileController.getProfile);
router.patch('/',            profileController.updateProfile);
router.post('/avatar',       upload.single('avatar'), profileController.uploadAvatar);
router.delete('/avatar',     profileController.deleteAvatar);
router.post('/email-change', requireEmailVerified, profileController.requestEmailUpdate);
router.get ('/confirm-email/:token', profileController.confirmEmailUpdate);
router.delete('/account',    profileController.deleteAccount);

module.exports = router;