// lib/data.js
// Default data — chỉ dùng khi KV chưa có dữ liệu
// Số liệu thật theo báo cáo LDBC_BaoCao_2026-07-30 (kho Upstash cũ đã bị xoá)

export const DEFAULT_MEMBERS = [
  { id: 1, name: 'Lê Văn Vương',  role: 'Chủ tịch',        phone: '0945820779', paid: 5000000, pm: 'tien-mat',      paidDate: '2026-06-12' },
  { id: 2, name: 'Lê Quốc Hùng',  role: 'Phó chủ tịch',    phone: '0886575868', paid: 0,       pm: '',              paidDate: '' },
  { id: 3, name: 'Lê Thị Quỳnh',  role: 'Phó chủ tịch',    phone: '0906515888', paid: 0,       pm: '',              paidDate: '' },
  { id: 4, name: 'Lê Tấn Dũng',   role: 'Phó chủ tịch',    phone: '0889334747', paid: 0,       pm: '',              paidDate: '' },
  { id: 5, name: 'Lê Quang Toàn', role: 'Chánh văn phòng',  phone: '0823047047', paid: 3000000, pm: 'chuyen-khoan', paidDate: '2026-06-15' },
  { id: 6, name: 'Lê Long',        role: 'Uỷ viên',          phone: '0984553246', paid: 0,       pm: '',              paidDate: '' },
  { id: 7, name: 'Lê Văn Khâm',   role: 'Uỷ viên',          phone: '0379786574', paid: 1000000, pm: 'tien-mat',      paidDate: '2026-06-12' },
  { id: 8, name: 'Lê Thị Lan',    role: 'Uỷ viên',          phone: '0973887878', paid: 1000000, pm: 'chuyen-khoan', paidDate: '' },
]

export const DEFAULT_EXPENSES = [
  { id: 1, date: '2026-06-16', desc: 'Tiệc tiếp đón Anh Lê Văn Hoàn, Uỷ viên Ban Chấp Hành Câu lạc bộ doanh nhân họ Lê Việt Nam', cat: 'tiep-khach', amount: 1856000, person: 'Lê Văn Vương' },
  { id: 2, date: '2026-06-16', desc: 'Hoa viếng mẹ vợ a Lê Long LĐBC', cat: 'khac',       amount: 600000,  person: 'Lê Quang Toàn' },
  { id: 3, date: '2026-07-30', desc: 'Chi tiền phổ nhạc, bài hát Hào Khí Họ Lê', cat: 'hanh-chinh', amount: 5000000, person: 'Lê Văn Vương' },
]

export const CAT_LABELS = {
  'su-kien': 'Sự kiện',
  'hanh-chinh': 'Hành chính',
  'dao-tao': 'Đào tạo',
  'tiep-khach': 'Tiếp khách',
  'khac': 'Khác',
}

export const PM_LABELS = {
  'tien-mat': 'Tiền mặt',
  'chuyen-khoan': 'Chuyển khoản',
}

// Khoản đóng bổ sung: m.extras = [{ id, amount, date, pm, note }]
export function extraTotal(m) {
  return (m.extras || []).reduce((a, x) => a + (x.amount || 0), 0)
}

// Tổng đã đóng = hội phí + bổ sung
export function memberTotal(m) {
  return (m.paid || 0) + extraTotal(m)
}

// Tổng thu theo hình thức (tính cả hội phí và bổ sung)
export function totalByPm(members, pm) {
  return members.reduce((a, m) =>
    a + (m.pm === pm ? (m.paid || 0) : 0)
      + (m.extras || []).filter(x => x.pm === pm).reduce((s, x) => s + (x.amount || 0), 0)
  , 0)
}

// ─── Trích giao thương: mỗi đơn kết nối giữa thành viên, BÊN BÁN trích % về quỹ ───
// g = { id, date, seller, buyer, item, value, pct, amount, status: 'cho-nop'|'da-nop', paidDate, pm, note }
export const GT_STATUS = { 'cho-nop': 'Chờ nộp', 'da-nop': 'Đã nộp' }

// Số tiền trích gợi ý = giá trị đơn × % (làm tròn đồng)
export function gtTinhTrich(value, pct) {
  const v = Number(value) || 0, p = Number(pct) || 0
  return Math.round(v * p / 100)
}

// Tóm tắt: chỉ khoản "Đã nộp" mới vào quỹ
export function gtTom(list) {
  const ds = list || []
  const daNop = ds.filter(g => g.status === 'da-nop')
  return {
    soDon: ds.length,
    soDonDaNop: daNop.length,
    daNop: daNop.reduce((a, g) => a + (Number(g.amount) || 0), 0),
    choNop: ds.filter(g => g.status !== 'da-nop').reduce((a, g) => a + (Number(g.amount) || 0), 0),
  }
}
