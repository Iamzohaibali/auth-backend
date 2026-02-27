const nodemailer = require('nodemailer');
const logger = require('./logger');

const createTransporter = () => {
  return nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: parseInt(process.env.EMAIL_PORT) || 587,
    secure: process.env.EMAIL_PORT === '465',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });
};

const sendEmail = async ({ to, subject, html }) => {
  try {
    const transporter = createTransporter();
    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to,
      subject,
      html,
    });
    logger.info(`Email sent to ${to}: ${info.messageId}`);
    return true;
  } catch (error) {
    logger.error('Email send error:', error.message);
    throw new Error('Failed to send email');
  }
};

const emailTemplates = {
  verification: (name, url) => `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #f9f9f9; padding: 20px; border-radius: 8px;">
      <h2 style="color: #333;">Welcome, ${name}! 🎉</h2>
      <p style="color: #666;">Please verify your email address to activate your account.</p>
      <a href="${url}" style="display: inline-block; background: #4F46E5; color: white; padding: 12px 28px; border-radius: 6px; text-decoration: none; font-weight: bold; margin: 16px 0;">Verify Email</a>
      <p style="color: #999; font-size: 13px;">This link expires in 24 hours. If you didn't register, ignore this email.</p>
      <p style="color: #ccc; font-size: 11px;">Or copy: ${url}</p>
    </div>
  `,

  passwordReset: (name, url) => `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #f9f9f9; padding: 20px; border-radius: 8px;">
      <h2 style="color: #333;">Password Reset Request 🔑</h2>
      <p style="color: #666;">Hi ${name}, we received a request to reset your password.</p>
      <a href="${url}" style="display: inline-block; background: #DC2626; color: white; padding: 12px 28px; border-radius: 6px; text-decoration: none; font-weight: bold; margin: 16px 0;">Reset Password</a>
      <p style="color: #999; font-size: 13px;">This link expires in 1 hour. If you didn't request this, ignore this email.</p>
      <p style="color: #ccc; font-size: 11px;">Or copy: ${url}</p>
    </div>
  `,

  otpEmail: (name, otp) => `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #f9f9f9; padding: 20px; border-radius: 8px;">
      <h2 style="color: #333;">Your Verification Code 🔐</h2>
      <p style="color: #666;">Hi ${name}, use this OTP to complete your login:</p>
      <div style="background: #fff; border: 2px dashed #4F46E5; border-radius: 8px; padding: 20px; text-align: center; margin: 20px 0;">
        <span style="font-size: 36px; font-weight: bold; letter-spacing: 8px; color: #4F46E5;">${otp}</span>
      </div>
      <p style="color: #999; font-size: 13px;">This OTP expires in 10 minutes. Do not share it with anyone.</p>
    </div>
  `,

  passwordChanged: (name) => `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #f9f9f9; padding: 20px; border-radius: 8px;">
      <h2 style="color: #333;">Password Changed ✅</h2>
      <p style="color: #666;">Hi ${name}, your password was successfully changed.</p>
      <p style="color: #DC2626; font-size: 14px;">If you didn't do this, contact support immediately and reset your password.</p>
    </div>
  `,
};

module.exports = { sendEmail, emailTemplates };