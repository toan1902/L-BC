// lib/kv.js — kho dữ liệu hội phí. Địa chỉ kho CHỈ lấy từ biến môi trường Vercel, không ghi trong mã.
import { DEFAULT_MEMBERS, DEFAULT_EXPENSES } from './data'

import { neon } from '@neondatabase/serverless'

// Kho chính: Neon Postgres miễn phí (biến DATABASE_URL do Vercel tự gắn khi nối kho).
// Mỗi lần lưu còn ghi thêm một bản vào bảng lịch sử để quay lại được khi nhập nhầm.
const DB_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || ''
const sql = DB_URL ? neon(DB_URL) : null
let ready = null

export function kvConfigured() { return Boolean(sql) }

function ensureTables() {
  if (!ready) {
    ready = (async () => {
      await sql.query('CREATE TABLE IF NOT EXISTS ldbc_kv (key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())')
      await sql.query('CREATE TABLE IF NOT EXISTS ldbc_kv_lich_su (id bigserial PRIMARY KEY, key text NOT NULL, value jsonb NOT NULL, saved_at timestamptz NOT NULL DEFAULT now())')
    })().catch(e => { ready = null; throw e })
  }
  return ready
}

// Đọc: trả { ok, value }. ok=false khi chưa cấu hình hoặc lỗi kết nối.
async function kvGet(key) {
  if (!sql) return { ok: false, value: null }
  try {
    await ensureTables()
    const rows = await sql.query('SELECT value FROM ldbc_kv WHERE key = $1', [key])
    return { ok: true, value: rows.length ? rows[0].value : null }
  } catch (e) {
    console.error('kvGet error:', e.message)
    return { ok: false, value: null }
  }
}

// Ghi: lỗi thì NÉM LỖI để trang admin báo đỏ, không im lặng.
async function kvSet(key, value) {
  if (!sql) throw new Error('Kho dữ liệu chưa được cấu hình')
  await ensureTables()
  const v = JSON.stringify(value)
  await sql.query('INSERT INTO ldbc_kv (key, value, updated_at) VALUES ($1, $2::jsonb, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()', [key, v])
  await sql.query('INSERT INTO ldbc_kv_lich_su (key, value) VALUES ($1, $2::jsonb)', [key, v])
}

// Đọc cho trang xem: lỗi thì dùng số liệu mặc định, kèm cờ storage để admin biết.
export async function readAll() {
  const [m, e] = await Promise.all([kvGet('ldbc:members'), kvGet('ldbc:expenses')])
  const ok = m.ok && e.ok
  return {
    members: m.value || DEFAULT_MEMBERS,
    expenses: e.value || DEFAULT_EXPENSES,
    storage: !kvConfigured() ? 'chua-cau-hinh' : ok ? 'kv' : 'loi-ket-noi'
  }
}

// Đọc cho thao tác ghi: lỗi thì NÉM LỖI, tránh ghi đè số thật bằng số mặc định.
async function strictGet(key, fallback) {
  const r = await kvGet(key)
  if (!r.ok) throw new Error('Không đọc được kho dữ liệu')
  return r.value || fallback
}
export const getMembers = () => strictGet('ldbc:members', DEFAULT_MEMBERS)
export const getExpenses = () => strictGet('ldbc:expenses', DEFAULT_EXPENSES)
export const saveMembers = (m) => kvSet('ldbc:members', m)
export const saveExpenses = (e) => kvSet('ldbc:expenses', e)
