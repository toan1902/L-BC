import { adminConfigured, adminToken, checkPassword } from '../../lib/auth'

export default function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()
  if (!adminConfigured()) return res.status(503).json({ error: 'chua-cau-hinh' })
  if (checkPassword(req.body?.password)) return res.json({ ok: true, token: adminToken() })
  return res.status(401).json({ error: 'Sai mat khau' })
}
