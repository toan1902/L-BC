// pages/api/data.js
import { readAll } from '../../lib/kv'

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end()
  res.setHeader('Cache-Control', 'no-store')
  res.json(await readAll())
}
