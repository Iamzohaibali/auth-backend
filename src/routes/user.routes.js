const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth.middleware');

// Placeholder for user-facing endpoints
router.use(protect);

// Can be extended for public profiles, etc.
router.get('/me', (req, res) => {
  res.json({ success: true, user: req.user.toSafeObject() });
});

module.exports = router;