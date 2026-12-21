// pages/api/extras.js — các lần thành viên ĐÓNG THÊM hội phí (lưu trong members[].extras). Chỉ admin.
// Đọc danh sách mới nhất từ kho rồi mới ghi, không ghi đè các thay đổi khác.
import { checkAdmin } from '../../lib/auth'
import { getMembers, saveMembers } from '../../lib/kv'

export default async function handler(req, res) {
  if (!checkAdmin(req)) return res.status(401).json({ error: 'Unauthorized' })
  try {
    return await handle(req, res)
  } catch (e) {
    console.error(e.message)
    return res.status(500).json({ error: e.message })
  }
}

function clean(x) {
  const amount = Math.round(Number(x.amount) || 0)
  if (!(amount > 0) || !x.date) return null
  return { amount, date: String(x.date), pm: ['tien-mat', 'chuyen-khoan'].includes(x.pm) ? x.pm : '', note: String(x.note || '').trim() }
}

// Trả về extras của mọi thành viên để trang admin cập nhật mà không mất ô đang nhập dở
const tomExtras = members => members.map(m => ({ id: m.id, extras: m.extras || [] }))

async function handle(req, res) {
  const members = await getMembers()
  const b = req.body || {}
  let next

  if (req.method === 'POST' || req.method === 'PUT') {
    const x = clean(b.extra || {})
    if (!x) return res.status(400).json({ error: 'Nhập số tiền và ngày đóng' })
    if (!members.some(m => m.id === b.memberId)) return res.status(404).json({ error: 'Không thấy thành viên' })
    const id = req.method === 'PUT' ? b.extra.id : Date.now()
    if (req.method === 'PUT' && !members.some(m => (m.extras || []).some(e => e.id === id))) return res.status(404).json({ error: 'Không thấy khoản đóng thêm' })
    // Bỏ bản cũ (nếu sửa, kể cả khi đổi sang thành viên khác) rồi thêm vào đúng người
    next = members.map(m => {
      const extras = (m.extras || []).filter(e => e.id !== id)
      return m.id === b.memberId ? { ...m, extras: [...extras, { ...x, id }] } : { ...m, extras }
    })
  } else if (req.method === 'DELETE') {
    next = members.map(m => ({ ...m, extras: (m.extras || []).filter(e => e.id !== b.id) }))
  } else return res.status(405).end()

  // Không thêm khoá extras rỗng cho người chưa từng có
  next = next.map((m, i) => (!members[i].extras && !m.extras.length) ? (({ extras, ...r }) => r)(m) : m)
  await saveMembers(next)
  return res.json({ ok: true, members: tomExtras(next) })
}
