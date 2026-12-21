// lib/auth.js — mật khẩu admin CHỈ lấy từ biến môi trường ADMIN_PASSWORD trên Vercel.
import crypto from 'crypto'

const MIN_LEN = 12

export function adminConfigured() {
  return (process.env.ADMIN_PASSWORD || '').length >= MIN_LEN
}

// Mã phiên suy ra từ mật khẩu: đổi mật khẩu là mọi phiên cũ tự hết hiệu lực.
export function adminToken() {
  return crypto.createHmac('sha256', process.env.ADMIN_PASSWORD).update('ldbc-admin-v2').digest('hex')
}

function same(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b))
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}

export function checkPassword(pw) {
  return adminConfigured() && same(pw || '', process.env.ADMIN_PASSWORD)
}

export function checkAdmin(req) {
  if (!adminConfigured()) return false
  const token = (req.headers?.authorization || '').replace('Bearer ', '').trim()
  return same(token, adminToken())
}
