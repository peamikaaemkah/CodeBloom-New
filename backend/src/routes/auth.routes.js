const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { prisma } = require("../db");
const { authenticateToken, JWT_SECRET } = require("../middleware/auth.middleware");
const { ensureInitialLearnerState } = require("../services/adaptive.service");
const { sendPasswordResetEmail } = require("../services/mail.service");

const router = express.Router();

const STUDENT_ROLE = "STUDENT";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-z0-9._-]{3,100}$/;
const INVALID_LOGIN = "ชื่อผู้ใช้/อีเมลหรือรหัสผ่านไม่ถูกต้อง";

// Forgot password settings
const RESET_TOKEN_MINUTES = Math.min(Math.max(Number(process.env.RESET_TOKEN_MINUTES) || 30, 5), 60);
const RESET_REQUEST_COOLDOWN_MS = 60 * 1000; // at most one email per account per minute
const APP_URL = (process.env.APP_URL || "http://localhost:4200").replace(/\/+$/, "");
const PLACEHOLDER_EMAIL_DOMAIN = "@codebloom.local"; // given to accounts registered without an email
const FORGOT_SENT_MESSAGE =
  "หากอีเมลนี้ผูกกับบัญชีในระบบ เราได้ส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ไปแล้ว กรุณาตรวจสอบกล่องจดหมาย (รวมถึงโฟลเดอร์สแปม)";
const RESET_LINK_INVALID = "ลิงก์ตั้งรหัสผ่านใหม่ไม่ถูกต้อง หมดอายุ หรือถูกใช้ไปแล้ว กรุณาขอลิงก์ใหม่อีกครั้ง";

function hashResetToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function findValidResetToken(token) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashResetToken(token) } });
  if (!record || record.usedAt || record.expiresAt <= new Date()) return null;
  return record;
}

function toPublicUser(user) {
  return {
    id: user.userId,
    username: user.username,
    name: user.name,
    email: user.email,
    role: user.role.roleName,
  };
}

function signToken(user) {
  return jwt.sign({ userId: user.userId, role: user.role.roleName }, JWT_SECRET, { expiresIn: "12h" });
}

function str(value) {
  return typeof value === "string" ? value.trim() : "";
}

async function generateUniqueUsername(email) {
  const base =
    email
      .split("@")[0]
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, "")
      .slice(0, 80) || "user";
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = `${base}_${Math.floor(1000 + Math.random() * 9000)}`;
    const taken = await prisma.user.findUnique({ where: { username: candidate } });
    if (!taken) return candidate;
  }
  throw new Error("Could not generate a unique username");
}

// UC-01: Register
// Accepts the Angular payload {username, fullName, password}
// and the old API payload {firstName, lastName, email, password, confirmPassword}.
router.post("/register", async (req, res, next) => {
  const body = req.body || {};
  const password = typeof body.password === "string" ? body.password : "";
  const confirmPassword = body.confirmPassword;
  let username = str(body.username).toLowerCase();
  let email = str(body.email).toLowerCase();
  const name = str(body.fullName) || str(body.name) || `${str(body.firstName)} ${str(body.lastName)}`.trim();

  if (!password || !name || (!username && !email)) {
    return res.status(400).json({ success: false, error: "กรุณากรอกข้อมูลให้ครบทุกช่อง" });
  }
  if (password.length < 8) {
    return res.status(400).json({ success: false, error: "รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร" });
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    return res.status(400).json({ success: false, error: "รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน" });
  }
  if (username && !USERNAME_REGEX.test(username)) {
    return res.status(400).json({
      success: false,
      error: "ชื่อผู้ใช้ต้องยาว 3 ตัวอักษรขึ้นไป และใช้ได้เฉพาะ a-z, 0-9, จุด, ขีดล่าง หรือขีดกลาง",
    });
  }
  if (name.length > 100) {
    return res.status(400).json({ success: false, error: "ชื่อต้องยาวไม่เกิน 100 ตัวอักษร" });
  }

  if (!email) email = `${username}@codebloom.local`;
  if (!EMAIL_REGEX.test(email) || email.length > 100) {
    return res.status(400).json({ success: false, error: "รูปแบบอีเมลไม่ถูกต้อง" });
  }

  try {
    if (username) {
      const usernameTaken = await prisma.user.findUnique({ where: { username } });
      if (usernameTaken) {
        return res.status(409).json({ success: false, error: "ชื่อผู้ใช้นี้ถูกใช้งานในระบบแล้ว" });
      }
    } else {
      username = await generateUniqueUsername(email);
    }

    const emailTaken = await prisma.user.findUnique({ where: { email } });
    if (emailTaken) {
      return res.status(409).json({ success: false, error: "อีเมลนี้ถูกใช้งานในระบบแล้ว" });
    }

    const studentRole = await prisma.role.findUnique({ where: { roleName: STUDENT_ROLE } });
    if (!studentRole) {
      throw new Error(`Role ${STUDENT_ROLE} is missing from the role table`);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { username, passwordHash, name, email, roleId: studentRole.roleId },
      include: { role: true },
    });

    await ensureInitialLearnerState(user.userId);

    res.status(201).json({
      success: true,
      message: "สมัครสมาชิกสำเร็จ",
      token: signToken(user),
      user: toPublicUser(user),
    });
  } catch (err) {
    // Unique constraint race (two registrations at the same time)
    if (err.code === "P2002") {
      return res.status(409).json({ success: false, error: "ชื่อผู้ใช้หรืออีเมลนี้ถูกใช้งานในระบบแล้ว" });
    }
    next(err);
  }
});

// UC-02: Login with {email, password} or {username, password}
router.post("/login", async (req, res, next) => {
  const body = req.body || {};
  const identifier = (str(body.email) || str(body.username) || str(body.identifier)).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";

  if (!identifier || !password) {
    return res.status(400).json({ success: false, error: "กรุณากรอกชื่อผู้ใช้หรืออีเมล และรหัสผ่าน" });
  }

  try {
    const user = await prisma.user.findFirst({
      where: { OR: [{ email: identifier }, { username: identifier }], deletedAt: null },
      include: { role: true },
    });

    const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!ok) {
      return res.status(401).json({ success: false, error: INVALID_LOGIN });
    }
    if (!user.isActive) {
      return res.status(403).json({ success: false, error: "บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ" });
    }

    if (user.role.roleName === STUDENT_ROLE) {
      await ensureInitialLearnerState(user.userId);
    }

    res.json({
      success: true,
      message: "เข้าสู่ระบบสำเร็จ",
      token: signToken(user),
      user: toPublicUser(user),
    });
  } catch (err) {
    next(err);
  }
});

// Forgot password, step 1: {email} -> email a single-use reset link.
// Always answers with the same message so it cannot be used to find out which emails have accounts.
router.post("/forgot-password", async (req, res, next) => {
  const email = str((req.body || {}).email).toLowerCase();
  if (!email || !EMAIL_REGEX.test(email) || email.length > 100) {
    return res.status(400).json({ success: false, error: "กรุณากรอกอีเมลให้ถูกต้อง" });
  }

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (user && user.isActive && !user.deletedAt && !email.endsWith(PLACEHOLDER_EMAIL_DOMAIN)) {
      const recent = await prisma.passwordResetToken.findFirst({
        where: { userId: user.userId, createdAt: { gt: new Date(Date.now() - RESET_REQUEST_COOLDOWN_MS) } },
      });
      if (!recent) {
        const token = crypto.randomBytes(32).toString("hex");
        const now = new Date();
        await prisma.$transaction([
          // a new link cancels any older unused link
          prisma.passwordResetToken.updateMany({
            where: { userId: user.userId, usedAt: null },
            data: { usedAt: now },
          }),
          prisma.passwordResetToken.create({
            data: {
              userId: user.userId,
              tokenHash: hashResetToken(token),
              expiresAt: new Date(now.getTime() + RESET_TOKEN_MINUTES * 60 * 1000),
            },
          }),
        ]);
        const resetUrl = `${APP_URL}/reset-password?token=${token}`;
        try {
          await sendPasswordResetEmail({ to: user.email, name: user.name, resetUrl, minutes: RESET_TOKEN_MINUTES });
        } catch (mailErr) {
          console.error("[Mail] Failed to send password reset email:", mailErr.message);
          return res.status(502).json({ success: false, error: "ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่อีกครั้งภายหลัง" });
        }
      }
    }
    res.json({ success: true, message: FORGOT_SENT_MESSAGE, expires_in_minutes: RESET_TOKEN_MINUTES });
  } catch (err) {
    next(err);
  }
});

// Forgot password: check a link before showing the new-password form
router.get("/reset-password/verify", async (req, res, next) => {
  try {
    const record = await findValidResetToken(str(req.query.token));
    if (!record) return res.status(400).json({ success: false, error: RESET_LINK_INVALID });
    res.json({ success: true, expires_at: record.expiresAt });
  } catch (err) {
    next(err);
  }
});

// Forgot password, step 2: {token, password, confirmPassword} -> set the new password
router.post("/reset-password", async (req, res, next) => {
  const body = req.body || {};
  const token = str(body.token);
  const password = typeof body.password === "string" ? body.password : "";
  const confirmPassword = typeof body.confirmPassword === "string" ? body.confirmPassword : "";

  if (password.length < 8) {
    return res.status(400).json({ success: false, error: "รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร" });
  }
  if (password !== confirmPassword) {
    return res.status(400).json({ success: false, error: "รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน" });
  }

  try {
    const record = await findValidResetToken(token);
    if (!record) return res.status(400).json({ success: false, error: RESET_LINK_INVALID });

    const passwordHash = await bcrypt.hash(password, 10);
    // Mark the token used only if it is still unused, so the same link cannot be used twice
    const used = await prisma.$transaction(async (tx) => {
      const claim = await tx.passwordResetToken.updateMany({
        where: { tokenId: record.tokenId, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (claim.count !== 1) return false;
      const owner = await tx.user.findUnique({ where: { userId: record.userId } });
      if (!owner || owner.deletedAt || !owner.isActive) return false;
      await tx.user.update({ where: { userId: record.userId }, data: { passwordHash } });
      await tx.passwordResetToken.updateMany({
        where: { userId: record.userId, usedAt: null },
        data: { usedAt: new Date() },
      });
      return true;
    });
    if (!used) return res.status(400).json({ success: false, error: RESET_LINK_INVALID });

    res.json({ success: true, message: "เปลี่ยนรหัสผ่านสำเร็จ กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่" });
  } catch (err) {
    next(err);
  }
});

// UC-03: Logout (stateless JWT: the client discards the token)
router.post("/logout", authenticateToken, (req, res) => {
  res.json({ success: true, message: "ออกจากระบบเรียบร้อยแล้ว" });
});

// Current user profile
router.get("/me", authenticateToken, (req, res) => {
  res.json({ success: true, user: req.user });
});

module.exports = router;
