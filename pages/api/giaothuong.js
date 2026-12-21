// pages/api/giaothuong.js — đơn kết nối giao thương, bên bán trích % về quỹ. Chỉ admin.
import { checkAdmin } from '../../lib/auth'
import { getGiaoThuong, saveGiaoThuong } from '../../lib/kv'
import { GT_STATUS } from '../../lib/data'

export default async function handler(req, res) {
  if (!checkAdmin(req)) return res.status(401).json({ error: 'Unauthorized' })
  res.setHeader('Cache-Control', 'no-store')
  try {
    return await handle(req, res)
  } catch (e) {
    console.error(e.message)
    return res.status(500).json({ error: e.message })
  }
}

function num(v) { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0 }

// Chuẩn hoá một đơn; trả chuỗi lỗi nếu thiếu thông tin
function clean(b) {
  const g = {
    date: String(b.date || ''), seller: String(b.seller || '').trim(), buyer: String(b.buyer || '').trim(),
    item: String(b.item || '').trim(), value: num(b.value), pct: b.pct === '' || b.pct == null ? '' : num(b.pct),
    amount: Math.round(num(b.amount)), status: GT_STATUS[b.status] ? b.status : 'cho-nop',
    paidDate: String(b.paidDate || ''), pm: ['tien-mat', 'chuyen-khoan'].includes(b.pm) ? b.pm : '',
    note: String(b.note || '').trim(),
  }
  if (!g.date || !g.seller || !g.buyer) return { err: 'Thiếu ngày, bên bán hoặc bên mua' }
  if (g.status === 'da-nop' && !g.paidDate) g.paidDate = g.date
  if (g.status !== 'da-nop') { g.paidDate = ''; g.pm = '' }
  return { g }
}

async function handle(req, res) {
  if (req.method === 'GET') return res.json({ giaothuong: await getGiaoThuong() })
  const list = await getGiaoThuong()
  if (req.method === 'POST') {
    const { g, err } = clean(req.body || {})
    if (err) return res.status(400).json({ error: err })
    const item = { ...g, id: Date.now() }
    await saveGiaoThuong([...list, item])
    return res.json({ ok: true, item })
  }
  if (req.method === 'PUT') {
    const id = req.body?.id
    if (!list.some(x => x.id === id)) return res.status(404).json({ error: 'Không thấy đơn này' })
    const { g, err } = clean(req.body)
    if (err) return res.status(400).json({ error: err })
    await saveGiaoThuong(list.map(x => x.id === id ? { ...g, id } : x))
    return res.json({ ok: true })
  }
  if (req.method === 'DELETE') {
    await saveGiaoThuong(list.filter(x => x.id !== req.body?.id))
    return res.json({ ok: true })
  }
  return res.status(405).end()
}
