const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const loginActivitySchema = new mongoose.Schema({
  ipAddress: String,
  userAgent: String,
  location: String,
  success: { type: Boolean, default: true },
  timestamp: { type: Date, default: Date.now },
}, { _id: false });

const userSchema = new mongoose.Schema({
  // Basic Info
  firstName: { type: String, required: true, trim: true, maxlength: 50 },
  lastName:  { type: String, required: true, trim: true, maxlength: 50 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password:  { type: String, required: true, minlength: 6, select: false },

  // Avatar
  avatar: {
    url:      { type: String, default: '' },
    publicId: { type: String, default: '' },
  },

  // Role & Status
  role:      { type: String, enum: ['user', 'moderator', 'admin'], default: 'user' },
  isActive:  { type: Boolean, default: true },
  isBanned:  { type: Boolean, default: false },
  banReason: { type: String, default: '' },

  // Email Verification
  isEmailVerified:        { type: Boolean, default: false },
  emailVerificationToken: { type: String, select: false },
  emailVerificationExpiry:{ type: Date,   select: false },

  // Password Reset
  passwordResetToken:  { type: String, select: false },
  passwordResetExpiry: { type: Date,   select: false },

  // 2FA
  twoFactorEnabled: { type: Boolean, default: false },
  twoFactorSecret:  { type: String,  select: false },
  twoFactorOTP:     { type: String,  select: false },
  twoFactorOTPExpiry: { type: Date,  select: false },

  // Session / Security
  lastLogin:           { type: Date },
  lastPasswordChange:  { type: Date },
  loginActivity: { type: [loginActivitySchema], default: [], select: false },

  // Profile
  bio:      { type: String, maxlength: 200, default: '' },
  phone:    { type: String, default: '' },
  location: { type: String, default: '' },
  website:  { type: String, default: '' },
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true },
});

// ─── Virtual ──────────────────────────────────────────────────────────────────
userSchema.virtual('fullName').get(function () {
  return `${this.firstName} ${this.lastName}`;
});

// ─── Indexes ──────────────────────────────────────────────────────────────────
userSchema.index({ role: 1 });
userSchema.index({ isActive: 1 });
userSchema.index({ createdAt: -1 });

// ─── Pre-save: Hash password ──────────────────────────────────────────────────
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 12);
  this.lastPasswordChange = Date.now();
});

// ─── Methods ──────────────────────────────────────────────────────────────────
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.addLoginActivity = function (data) {
  this.loginActivity.unshift({ ...data, timestamp: new Date() });
  // Keep only last 20 entries
  if (this.loginActivity.length > 20) {
    this.loginActivity = this.loginActivity.slice(0, 20);
  }
};

userSchema.methods.toSafeObject = function () {
  const obj = this.toObject();
  delete obj.password;
  delete obj.emailVerificationToken;
  delete obj.emailVerificationExpiry;
  delete obj.passwordResetToken;
  delete obj.passwordResetExpiry;
  delete obj.twoFactorSecret;
  delete obj.twoFactorOTP;
  delete obj.twoFactorOTPExpiry;
  delete obj.loginActivity;
  return obj;
};

module.exports = mongoose.model('User', userSchema);