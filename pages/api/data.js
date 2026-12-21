// pages/api/data.js — dữ liệu cho trang công khai và admin.
// Trích giao thương chỉ trả TỔNG (tiền đã nộp, số đơn); chi tiết từng đơn chỉ admin xem qua /api/giaothuong.
import { readAll } from '../../lib/kv'
import { gtTom } from '../../lib/data'

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end()
  res.setHeader('Cache-Control', 'no-store')
  const { giaothuong, ...rest } = await readAll()
  const t = gtTom(giaothuong)
  res.json({ ...rest, giaoThuong: { soDon: t.soDon, soDonDaNop: t.soDonDaNop, daNop: t.daNop } })
}
