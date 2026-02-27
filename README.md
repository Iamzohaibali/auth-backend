# 🔐 MERN Auth Backend — Thunder Client Testing Guide

> **Server:** `http://localhost:5000`  
> **Start server:** `cd D:\auth\backend && npm run dev`  
> **Email used:** `cloudmainservice@gmail.com`

---

## ⚡ HOW COOKIES WORK (READ FIRST)

This backend uses **HTTP-only cookies** — NOT Authorization headers.

- After login, Thunder Client **automatically stores** `accessToken` + `refreshToken` cookies
- All protected routes **automatically send** these cookies — you do NOT need to copy tokens manually
- To confirm cookies are saved: after login, click the **"Cookies"** tab in Thunder Client response panel

---

## 📋 TABLE OF CONTENTS

1. [Health Check](#1-health-check)
2. [Auth Routes — Register, Login, Logout](#2-auth-routes)
3. [Profile Routes](#3-profile-routes)
4. [Admin Routes](#4-admin-routes)
5. [Testing Order & Flows](#5-testing-order)
6. [Error Reference](#6-error-reference)
7. [All Routes Quick Reference](#7-quick-reference)

---

## 1. Health Check

### ✅ Check if server is running

```
GET http://localhost:5000/health
```

**No body needed.**

**Expected Response:**
```json
{
  "status": "OK",
  "timestamp": "2025-01-01T00:00:00.000Z",
  "env": "development"
}
```

---

## 2. Auth Routes

Base: `http://localhost:5000/api/auth`

---

### 2.1 Register

```
POST http://localhost:5000/api/auth/register
```

**Body (JSON):**
```json
{
  "firstName": "John",
  "lastName": "Doe",
  "email": "cloudmainservice@gmail.com",
  "password": "Test1234"
}
```

**Expected Response (201):**
```json
{
  "success": true,
  "message": "Registration successful! Please check your email to verify your account."
}
```

> 📧 **After this:** Check `cloudmainservice@gmail.com` inbox. You will get a verification email.  
> The link looks like: `http://localhost:5173/verify-email/TOKEN_HERE`  
> **Copy the TOKEN** from the URL — you need it for the next step.

---

### 2.2 Verify Email

```
GET http://localhost:5000/api/auth/verify-email/PASTE_TOKEN_HERE 
```

**Example:**
```
GET http://localhost:5000/api/auth/verify-email/a3f9b2c1d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1
```

**No body needed.**

**Expected Response (200):**
```json
{
  "success": true,
  "message": "Email verified successfully! You can now log in."
}
```

---

### 2.3 Resend Verification Email

```
POST http://localhost:5000/api/auth/resend-verification
```

**Body (JSON):**
```json
{
  "email": "cloudmainservice@gmail.com"
}
```

**Expected Response:**
```json
{
  "success": true,
  "message": "Verification email sent"
}
```

---

### 2.4 Login (User Role)

```
POST http://localhost:5000/api/auth/login
```

**Body (JSON):**
```json
{
  "email": "cloudmainservice@gmail.com",
  "password": "Test1234"
}
```

**Expected Response (200) — without 2FA:**
```json
{
  "success": true,
  "message": "Login successful",
  "user": {
    "_id": "64abc123def456789",
    "firstName": "John",
    "lastName": "Doe",
    "email": "cloudmainservice@gmail.com",
    "role": "user",
    "isEmailVerified": true,
    "twoFactorEnabled": false,
    "lastLogin": "2025-01-01T00:00:00.000Z"
  }
}
```

> 🍪 **Cookies are now stored automatically in Thunder Client.**  
> All protected routes below will work without any manual token copying.

**If 2FA is enabled, you get this instead:**
```json
{
  "success": true,
  "requires2FA": true,
  "pendingToken": "abc123def456...",
  "message": "OTP sent to your email"
}
```
> Copy the `pendingToken` and use it in **2.6 Verify 2FA** below.

---

### 2.5 Get Current User 🔒

```
GET http://localhost:5000/api/auth/me
```

**No body needed. Cookies sent automatically.**

**Expected Response (200):**
```json
{
  "success": true,
  "user": {
    "_id": "64abc123def456789",
    "firstName": "John",
    "lastName": "Doe",
    "email": "cloudmainservice@gmail.com",
    "role": "user",
    "isEmailVerified": true,
    "twoFactorEnabled": false,
    "avatar": { "url": "", "publicId": "" },
    "bio": "",
    "lastLogin": "2025-01-01T00:00:00.000Z"
  }
}
```

---

### 2.6 Toggle 2FA On/Off 🔒

```
POST http://localhost:5000/api/auth/toggle-2fa
```

**No body needed. Cookies sent automatically.**

> ⚠️ Only works if your email is verified.

**Expected Response — turning ON:**
```json
{
  "success": true,
  "message": "Two-factor authentication enabled",
  "twoFactorEnabled": true
}
```

**Expected Response — turning OFF (call same route again):**
```json
{
  "success": true,
  "message": "Two-factor authentication disabled",
  "twoFactorEnabled": false
}
```

---

### 2.7 Verify 2FA OTP

```
POST http://localhost:5000/api/auth/verify-2fa
```

**Body (JSON):**
```json
{
  "otp": "123456",
  "pendingToken": "PASTE_pendingToken_FROM_LOGIN_RESPONSE_HERE"
}
```

> 📧 OTP is sent to `cloudmainservice@gmail.com` — check inbox.  
> OTP expires in **10 minutes**.

**Expected Response (200):**
```json
{
  "success": true,
  "message": "Login successful",
  "user": {
    "email": "cloudmainservice@gmail.com",
    "role": "user"
  }
}
```

---

### 2.8 Refresh Token

```
POST http://localhost:5000/api/auth/refresh-token
```

**No body needed. Uses refreshToken cookie automatically.**

> Call this if your access token expired (after 15 minutes). Returns a new access token cookie.

**Expected Response:**
```json
{
  "success": true,
  "message": "Token refreshed"
}
```

---

### 2.9 Login History 🔒

```
GET http://localhost:5000/api/auth/login-history
```

**No body needed. Cookies sent automatically.**

**Expected Response:**
```json
{
  "success": true,
  "loginActivity": [
    {
      "ipAddress": "::1",
      "userAgent": "Thunder Client (https://www.thunderclient.com)",
      "success": true,
      "timestamp": "2025-01-01T00:00:00.000Z"
    }
  ]
}
```

---

### 2.10 Forgot Password

```
POST http://localhost:5000/api/auth/forgot-password
```

**Body (JSON):**
```json
{
  "email": "cloudmainservice@gmail.com"
}
```

**Expected Response (always success — prevents email guessing):**
```json
{
  "success": true,
  "message": "If that email exists, a reset link has been sent."
}
```

> 📧 Check `cloudmainservice@gmail.com` inbox for the reset link.  
> Link format: `http://localhost:5173/reset-password/TOKEN_HERE`  
> **Copy the TOKEN** from the URL for the next step.

---

### 2.11 Reset Password

```
POST http://localhost:5000/api/auth/reset-password/PASTE_TOKEN_HERE
```

**Example:**
```
POST http://localhost:5000/api/auth/reset-password/a3f9b2c1d4e5f6a7b8c9d0e1f2a3b4c5
```

**Body (JSON):**
```json
{
  "password": "NewPass123"
}
```

**Expected Response (200):**
```json
{
  "success": true,
  "message": "Password reset successful. Please log in."
}
```

> 📧 You will also get a "Password Changed" confirmation email.  
> After this, log in again with the new password.

---

### 2.12 Change Password 🔒

```
POST http://localhost:5000/api/auth/change-password
```

**Body (JSON):**
```json
{
  "currentPassword": "Test1234",
  "newPassword": "NewPass456"
}
```

**Expected Response (200):**
```json
{
  "success": true,
  "message": "Password changed. Please log in again."
}
```

> ⚠️ This logs you out of ALL sessions. You must login again with `NewPass456`.

---

### 2.13 Logout 🔒

```
POST http://localhost:5000/api/auth/logout
```

**No body needed. Cookies sent automatically.**

**Expected Response (200):**
```json
{
  "success": true,
  "message": "Logged out successfully"
}
```

> Cookies are cleared. Access token is blacklisted in Redis. You must login again to access protected routes.

---

## 3. Profile Routes

Base: `http://localhost:5000/api/profile`  
> 🔒 **All routes require login** — cookies sent automatically after login.

---

### 3.1 Get Profile 🔒

```
GET http://localhost:5000/api/profile
```

**No body needed.**

**Expected Response (200):**
```json
{
  "success": true,
  "user": {
    "_id": "64abc123def456789",
    "firstName": "John",
    "lastName": "Doe",
    "email": "cloudmainservice@gmail.com",
    "bio": "",
    "phone": "",
    "location": "",
    "website": "",
    "avatar": { "url": "", "publicId": "" },
    "role": "user",
    "isEmailVerified": true
  }
}
```

---

### 3.2 Update Profile 🔒

```
PATCH http://localhost:5000/api/profile
```

**Body (JSON):**
```json
{
  "firstName": "Ali",
  "lastName": "Khan",
  "bio": "Full stack MERN developer from Pakistan",
  "phone": "+92 300 1234567",
  "location": "Lahore, Pakistan",
  "website": "https://myportfolio.com"
}
```

**Expected Response (200):**
```json
{
  "success": true,
  "message": "Profile updated",
  "user": {
    "firstName": "Ali",
    "lastName": "Khan",
    "bio": "Full stack MERN developer from Pakistan",
    "phone": "+92 300 1234567",
    "location": "Lahore, Pakistan"
  }
}
```

---

### 3.3 Upload Avatar 🔒

```
POST http://localhost:5000/api/profile/avatar
```

> ⚠️ **IMPORTANT — Use Form Data, NOT JSON:**
> 1. In Thunder Client → click **Body** tab
> 2. Select **"Form"** (NOT Json)
> 3. Add field: Key = `avatar`, click the type dropdown → select **File**
> 4. Click **Choose File** → select any image from your computer
> 5. Send

**Expected Response (200):**
```json
{
  "success": true,
  "message": "Avatar uploaded",
  "avatar": {
    "url": "https://res.cloudinary.com/dtx2eyouv/image/upload/...",
    "publicId": "mern-auth/avatars/abc123"
  }
}
```

---

### 3.4 Delete Avatar 🔒

```
DELETE http://localhost:5000/api/profile/avatar
```

**No body needed.**

**Expected Response (200):**
```json
{
  "success": true,
  "message": "Avatar removed"
}
```

---

### 3.5 Delete Account 🔒

```
DELETE http://localhost:5000/api/profile/account
```

**Body (JSON):**
```json
{
  "password": "Test1234"
}
```

**Expected Response (200):**
```json
{
  "success": true,
  "message": "Account deleted"
}
```

> ⚠️ **Test this last!** Account is permanently deleted. You will need to register again.

---

## 4. Admin Routes

Base: `http://localhost:5000/api/admin`

---

### 🛠️ SETUP: Make Yourself Admin First

Before testing admin routes, you need to change your role in MongoDB:

1. Open **MongoDB Compass**
2. Connect using: `mongodb+srv://cloudmainservice_db_user:W2TfD2ccLcQzCIcR@cluster0.esk6fsk.mongodb.net/`
3. Click database: **`mern-auth`** → collection: **`users`**
4. Find your user document (search by email)
5. Click **Edit** → find `"role": "user"` → change to `"role": "admin"` → click **Update**
6. In Thunder Client: **logout** (Route 2.13) → **login again** (Route 2.4)
7. Now your cookies contain the admin role ✅

---

### 🧪 Testing All 3 Roles

To test all roles, create 3 separate accounts:

| Account | Email to Use | Role to Set in MongoDB |
|---------|-------------|----------------------|
| Admin | `cloudmainservice@gmail.com` | `admin` |
| Moderator | `cloudmainservice+mod@gmail.com` | `moderator` |
| User | `cloudmainservice+user@gmail.com` | `user` (default) |

> 💡 Gmail trick: `+mod` and `+user` are aliases — emails still arrive at `cloudmainservice@gmail.com`!

**Steps:**
1. Register all 3 accounts (Route 2.1) using the 3 emails above
2. Verify all 3 emails (all arrive at `cloudmainservice@gmail.com`)
3. In MongoDB Compass, set the moderator account role to `moderator`
4. The admin account stays as `admin` (you set this above)
5. Log in as each to test what they can/cannot access

---

### 4.1 Get Statistics 🔒 (Admin + Moderator)

```
GET http://localhost:5000/api/admin/stats
```

**No body needed.**

**Expected Response (200):**
```json
{
  "success": true,
  "stats": {
    "totalUsers": 3,
    "activeUsers": 2,
    "bannedUsers": 1,
    "verifiedUsers": 2,
    "unverifiedUsers": 1,
    "usersThisMonth": 3,
    "roleBreakdown": {
      "user": 1,
      "moderator": 1,
      "admin": 1
    },
    "recentUsers": [
      {
        "firstName": "John",
        "email": "cloudmainservice@gmail.com",
        "role": "admin",
        "createdAt": "2025-01-01T00:00:00.000Z"
      }
    ]
  }
}
```

---

### 4.2 Get All Users 🔒 (Admin + Moderator)

```
GET http://localhost:5000/api/admin/users
```

**No body needed.**

**With filters (add to URL):**
```
GET http://localhost:5000/api/admin/users?page=1&limit=10
GET http://localhost:5000/api/admin/users?search=john
GET http://localhost:5000/api/admin/users?role=admin
GET http://localhost:5000/api/admin/users?role=moderator
GET http://localhost:5000/api/admin/users?role=user
GET http://localhost:5000/api/admin/users?isBanned=true
GET http://localhost:5000/api/admin/users?isActive=true
```

**Expected Response (200):**
```json
{
  "success": true,
  "data": [
    {
      "_id": "64abc123def456789",
      "firstName": "John",
      "lastName": "Doe",
      "email": "cloudmainservice@gmail.com",
      "role": "admin",
      "isActive": true,
      "isBanned": false,
      "isEmailVerified": true,
      "createdAt": "2025-01-01T00:00:00.000Z"
    }
  ],
  "pagination": {
    "total": 3,
    "page": 1,
    "limit": 10,
    "pages": 1
  }
}
```

> 📋 **Copy a `_id` value** from this response — you need it for Routes 4.3 through 4.8 below.  
> Replace `USER_ID_HERE` in all routes below with the actual `_id`.

---

### 4.3 Get Single User 🔒 (Admin + Moderator)

```
GET http://localhost:5000/api/admin/users/USER_ID_HERE
```

**Example:**
```
GET http://localhost:5000/api/admin/users/64abc123def456789012345a
```

**No body needed.**

**Expected Response (200):**
```json
{
  "success": true,
  "user": {
    "_id": "64abc123def456789012345a",
    "firstName": "John",
    "email": "cloudmainservice@gmail.com",
    "role": "admin",
    "isActive": true,
    "isBanned": false
  }
}
```

---

### 4.4 Ban a User 🔒 (Admin only)

```
PATCH http://localhost:5000/api/admin/users/USER_ID_HERE/ban
```

**Example:**
```
PATCH http://localhost:5000/api/admin/users/64abc123def456789012345b/ban
```

> ⚠️ Use the `_id` of the **moderator or regular user** — not your own admin account!

**Body (JSON):**
```json
{
  "reason": "Spamming other users"
}
```

**Expected Response (200):**
```json
{
  "success": true,
  "message": "User cloudmainservice+mod@gmail.com banned",
  "user": {
    "isBanned": true,
    "banReason": "Spamming other users",
    "isActive": false
  }
}
```

---

### 4.5 Unban a User 🔒 (Admin only)

```
PATCH http://localhost:5000/api/admin/users/USER_ID_HERE/unban
```

**Example:**
```
PATCH http://localhost:5000/api/admin/users/64abc123def456789012345b/unban
```

**No body needed.**

**Expected Response (200):**
```json
{
  "success": true,
  "message": "User cloudmainservice+mod@gmail.com unbanned",
  "user": {
    "isBanned": false,
    "banReason": "",
    "isActive": true
  }
}
```

---

### 4.6 Change User Role 🔒 (Admin only)

```
PATCH http://localhost:5000/api/admin/users/USER_ID_HERE/role
```

**Body (JSON):**
```json
{
  "role": "moderator"
}
```

> Valid values: `"user"`, `"moderator"`, `"admin"`

**Expected Response (200):**
```json
{
  "success": true,
  "message": "Role updated to moderator",
  "user": {
    "role": "moderator"
  }
}
```

---

### 4.7 Admin Reset User Password 🔒 (Admin only)

```
PATCH http://localhost:5000/api/admin/users/USER_ID_HERE/reset-password
```

**Body (JSON):**
```json
{
  "newPassword": "TempPass123"
}
```

**Expected Response (200):**
```json
{
  "success": true,
  "message": "User password reset successfully"
}
```

---

### 4.8 Delete User 🔒 (Admin only)

```
DELETE http://localhost:5000/api/admin/users/USER_ID_HERE
```

**No body needed.**

> ⚠️ Use the `_id` of the **regular user** (`cloudmainservice+user@gmail.com`) — not your admin!

**Expected Response (200):**
```json
{
  "success": true,
  "message": "User deleted"
}
```

---

## 5. Testing Order

### 🟢 Full Flow — Step by Step

Follow this exact order to test everything:

```
STEP 1  → Health Check
         GET http://localhost:5000/health

STEP 2  → Register 3 accounts:
         POST /api/auth/register  (email: cloudmainservice@gmail.com, pass: Test1234)
         POST /api/auth/register  (email: cloudmainservice+mod@gmail.com, pass: Test1234)
         POST /api/auth/register  (email: cloudmainservice+user@gmail.com, pass: Test1234)

STEP 3  → Check cloudmainservice@gmail.com inbox
         3 verification emails arrive (all to same inbox)
         GET /api/auth/verify-email/TOKEN1
         GET /api/auth/verify-email/TOKEN2
         GET /api/auth/verify-email/TOKEN3

STEP 4  → Open MongoDB Compass
         Set cloudmainservice@gmail.com → role: "admin"
         Set cloudmainservice+mod@gmail.com → role: "moderator"
         (cloudmainservice+user@gmail.com stays as "user")

STEP 5  → Login as Admin
         POST /api/auth/login (email: cloudmainservice@gmail.com)

STEP 6  → Test protected routes as Admin
         GET  /api/auth/me
         GET  /api/auth/login-history
         GET  /api/profile
         PATCH /api/profile  (update bio etc)
         GET  /api/admin/stats
         GET  /api/admin/users  ← COPY a userId here

STEP 7  → Test admin-only actions (use userId from step 6)
         PATCH /api/admin/users/ID/ban
         PATCH /api/admin/users/ID/unban
         PATCH /api/admin/users/ID/role  {"role": "moderator"}
         PATCH /api/admin/users/ID/reset-password

STEP 8  → Logout as Admin
         POST /api/auth/logout

STEP 9  → Login as Moderator
         POST /api/auth/login (email: cloudmainservice+mod@gmail.com)

STEP 10 → Test moderator access (should work)
         GET /api/admin/stats     ✅ works
         GET /api/admin/users     ✅ works

STEP 11 → Test moderator CANNOT do admin-only (should get 403)
         PATCH /api/admin/users/ID/ban    ❌ 403 Forbidden
         PATCH /api/admin/users/ID/role   ❌ 403 Forbidden
         DELETE /api/admin/users/ID       ❌ 403 Forbidden

STEP 12 → Logout as Moderator
         POST /api/auth/logout

STEP 13 → Login as User
         POST /api/auth/login (email: cloudmainservice+user@gmail.com)

STEP 14 → Test user CANNOT access admin routes (should get 403)
         GET /api/admin/stats    ❌ 403 Forbidden
         GET /api/admin/users    ❌ 403 Forbidden

STEP 15 → Test 2FA flow (logged in as any user)
         POST /api/auth/toggle-2fa        ← enables 2FA
         POST /api/auth/logout
         POST /api/auth/login             ← returns requires2FA: true + pendingToken
         Check email for OTP
         POST /api/auth/verify-2fa        ← use OTP + pendingToken
         POST /api/auth/toggle-2fa        ← disable 2FA again

STEP 16 → Test password reset flow
         POST /api/auth/logout
         POST /api/auth/forgot-password   ← sends email
         Check email → copy token from link
         POST /api/auth/reset-password/TOKEN  {"password": "NewPass123"}
         POST /api/auth/login             ← login with new password

STEP 17 → Test avatar upload (logged in)
         POST /api/profile/avatar         ← use Form Data with File

STEP 18 → Test delete account (do this LAST)
         DELETE /api/profile/account      {"password": "Test1234"}
```

---

## 6. Error Reference

| Status | Error | Cause | Fix |
|--------|-------|-------|-----|
| `401` | You are not logged in | No cookies / expired | Call `/api/auth/login` first |
| `401` | Session expired | Access token expired | Call `/api/auth/refresh-token` |
| `401` | Token invalidated | Already logged out | Login again |
| `403` | Email not verified | Skipped verification | Call `/api/auth/verify-email/TOKEN` |
| `403` | No permission | Wrong role | Login with admin account |
| `403` | Account suspended | User is banned | Unban via admin route |
| `409` | Email already registered | Duplicate email | Use different email or login |
| `400` | Invalid or expired token | Token expired (24h/1h) | Request a new token/link |
| `400` | Invalid or expired OTP | OTP expired (10 min) | Login again to get fresh OTP |
| `400` | Current password incorrect | Wrong password | Check the password |
| `404` | User not found | Wrong userId | Get fresh userId from admin/users |
| `429` | Too many requests | Rate limit hit | Wait 15 minutes |
| `500` | Email send failed | Bad Gmail config | Check EMAIL_PASS in .env |

---

## 7. Quick Reference

| # | Method | URL | Auth |
|---|--------|-----|------|
| 1 | `GET` | `/health` | Public |
| 2 | `POST` | `/api/auth/register` | Public |
| 3 | `GET` | `/api/auth/verify-email/:token` | Public |
| 4 | `POST` | `/api/auth/resend-verification` | Public |
| 5 | `POST` | `/api/auth/login` | Public |
| 6 | `POST` | `/api/auth/verify-2fa` | Public |
| 7 | `GET` | `/api/auth/me` | 🔒 Auth |
| 8 | `POST` | `/api/auth/toggle-2fa` | 🔒 Auth + Verified |
| 9 | `POST` | `/api/auth/refresh-token` | Cookie |
| 10 | `GET` | `/api/auth/login-history` | 🔒 Auth |
| 11 | `POST` | `/api/auth/forgot-password` | Public |
| 12 | `POST` | `/api/auth/reset-password/:token` | Public |
| 13 | `POST` | `/api/auth/change-password` | 🔒 Auth |
| 14 | `POST` | `/api/auth/logout` | 🔒 Auth |
| 15 | `GET` | `/api/profile` | 🔒 Auth |
| 16 | `PATCH` | `/api/profile` | 🔒 Auth |
| 17 | `POST` | `/api/profile/avatar` | 🔒 Auth (Form Data) |
| 18 | `DELETE` | `/api/profile/avatar` | 🔒 Auth |
| 19 | `DELETE` | `/api/profile/account` | 🔒 Auth |
| 20 | `GET` | `/api/admin/stats` | 🔒 Admin/Mod |
| 21 | `GET` | `/api/admin/users` | 🔒 Admin/Mod |
| 22 | `GET` | `/api/admin/users/:id` | 🔒 Admin/Mod |
| 23 | `PATCH` | `/api/admin/users/:id/ban` | 🔒 Admin only |
| 24 | `PATCH` | `/api/admin/users/:id/unban` | 🔒 Admin only |
| 25 | `PATCH` | `/api/admin/users/:id/role` | 🔒 Admin only |
| 26 | `PATCH` | `/api/admin/users/:id/reset-password` | 🔒 Admin only |
| 27 | `DELETE` | `/api/admin/users/:id` | 🔒 Admin only |

---

## 📌 Your Project Info

| Key | Value |
|-----|-------|
| Backend URL | `http://localhost:5000` |
| MongoDB | `cluster0.esk6fsk.mongodb.net` → db: `mern-auth` |
| Redis | `patient-arachnid-62107.upstash.io` |
| Cloudinary | `dtx2eyouv` |
| Email | `cloudmainservice@gmail.com` |
| Admin account | `cloudmainservice@gmail.com` / `Test1234` |
| Moderator account | `cloudmainservice+mod@gmail.com` / `Test1234` |
| User account | `cloudmainservice+user@gmail.com` / `Test1234` |