const nodemailer = require("nodemailer");

// SMTP settings come from backend/.env. Without SMTP_HOST no email is sent: the message
// (including the reset link) is printed to the server console instead, for local development.
const SMTP_HOST = process.env.SMTP_HOST || "";
const SMTP_PORT = Number(process.env.SMTP_PORT || 587);
const SMTP_SECURE = String(process.env.SMTP_SECURE || "").toLowerCase() === "true" || SMTP_PORT === 465;
const SMTP_USER = process.env.SMTP_USER || "";
const SMTP_PASS = process.env.SMTP_PASS || "";
const MAIL_FROM = process.env.MAIL_FROM || SMTP_USER || "OOPAdaptive <no-reply@localhost>";

let transporter = null;
function getTransporter() {
  if (!SMTP_HOST) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_SECURE,
      auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
    });
  }
  return transporter;
}

function isMailConfigured() {
  return Boolean(SMTP_HOST);
}

async function sendMail({ to, subject, text, html }) {
  const t = getTransporter();
  if (!t) {
    console.log(`[Mail] SMTP_HOST is not set, email not sent. To: ${to}\nSubject: ${subject}\n${text}`);
    return { sent: false };
  }
  await t.sendMail({ from: MAIL_FROM, to, subject, text, html });
  return { sent: true };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

async function sendPasswordResetEmail({ to, name, resetUrl, minutes }) {
  const subject = "ตั้งรหัสผ่านใหม่สำหรับบัญชี OOPAdaptive";
  const text = [
    `สวัสดี ${name || ""}`.trim(),
    "",
    "เราได้รับคำขอตั้งรหัสผ่านใหม่สำหรับบัญชีของคุณ กดลิงก์ด้านล่างเพื่อตั้งรหัสผ่านใหม่:",
    resetUrl,
    "",
    `ลิงก์นี้ใช้ได้ครั้งเดียวและจะหมดอายุใน ${minutes} นาที`,
    "หากคุณไม่ได้ขอเปลี่ยนรหัสผ่าน ไม่ต้องทำอะไร รหัสผ่านเดิมยังใช้ได้ตามปกติ",
  ].join("\n");
  const html = `
<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:auto;color:#0F172A">
  <h2 style="margin:0 0 12px">OOP<span style="color:#713F12">Adaptive</span></h2>
  <p>สวัสดี ${escapeHtml(name || "")}</p>
  <p>เราได้รับคำขอตั้งรหัสผ่านใหม่สำหรับบัญชีของคุณ กดปุ่มด้านล่างเพื่อตั้งรหัสผ่านใหม่</p>
  <p style="margin:24px 0"><a href="${escapeHtml(resetUrl)}" style="background:#2563EB;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold">ตั้งรหัสผ่านใหม่</a></p>
  <p style="font-size:13px;color:#64748B">ลิงก์นี้ใช้ได้ครั้งเดียวและจะหมดอายุใน ${minutes} นาที<br>หากคุณไม่ได้ขอเปลี่ยนรหัสผ่าน ไม่ต้องทำอะไร รหัสผ่านเดิมยังใช้ได้ตามปกติ</p>
</div>`;
  return sendMail({ to, subject, text, html });
}

module.exports = { sendPasswordResetEmail, isMailConfigured };
