// lib/kv.js — kho dữ liệu hội phí. Địa chỉ kho CHỈ lấy từ biến môi trường Vercel, không ghi trong mã.
import { DEFAULT_MEMBERS, DEFAULT_EXPENSES } from './data'

import { neon } from '@neondatabase/serverless'

// Kho chính: Neon Postgres miễn phí (biến DATABASE_URL do Vercel tự gắn khi nối kho).
// Mỗi lần lưu còn ghi thêm một bản vào bảng lịch sử để quay lại được khi nhập nhầm.
const DB_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || ''
const sql = DB_URL ? neon(DB_URL) : null
let ready = null

// Chỉ để thử trên máy: LDBC_KHO_TAM=1 và KHÔNG có DATABASE_URL thì dùng kho tạm trong bộ nhớ.
// Vercel không đặt biến này nên không bao giờ chạy trên trang thật.
const MEM = !sql && process.env.LDBC_KHO_TAM === '1' ? (global.__ldbcMem = global.__ldbcMem || { kv: {}, lichSu: [], hong: false }) : null

export function kvConfigured() { return Boolean(sql || MEM) }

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
  if (MEM) return MEM.hong ? { ok: false, value: null } : { ok: true, value: MEM.kv[key] ?? null }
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
  if (MEM) {
    if (MEM.hong) throw new Error('Kho tạm đang giả lỗi')
    MEM.kv[key] = JSON.parse(JSON.stringify(value)); MEM.lichSu.push({ key, value: MEM.kv[key] }); return
  }
  if (!sql) throw new Error('Kho dữ liệu chưa được cấu hình')
  await ensureTables()
  const v = JSON.stringify(value)
  await sql.query('INSERT INTO ldbc_kv (key, value, updated_at) VALUES ($1, $2::jsonb, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()', [key, v])
  await sql.query('INSERT INTO ldbc_kv_lich_su (key, value) VALUES ($1, $2::jsonb)', [key, v])
}

// Đọc cho trang xem: lỗi thì dùng số liệu mặc định, kèm cờ storage để admin biết.
export async function readAll() {
  const [m, e, g] = await Promise.all([kvGet('ldbc:members'), kvGet('ldbc:expenses'), kvGet('ldbc:giaothuong')])
  const ok = m.ok && e.ok && g.ok
  return {
    members: m.value || DEFAULT_MEMBERS,
    expenses: e.value || DEFAULT_EXPENSES,
    giaothuong: g.value || [],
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
export const getGiaoThuong = () => strictGet('ldbc:giaothuong', [])
export const saveGiaoThuong = (g) => kvSet('ldbc:giaothuong', g)
// Kho tạm khi thử trên máy (null trên trang thật)
export const khoTam = () => MEM
