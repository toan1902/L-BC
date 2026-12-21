// pages/admin.js — Trang admin, chỉ anh Toàn
import { useState, useEffect, useRef } from 'react'
import Head from 'next/head'
import { CAT_LABELS, PM_LABELS, GT_STATUS, extraTotal, memberTotal, gtTinhTrich, gtTom } from '../lib/data'

function fmt(n) { return Number(n || 0).toLocaleString('vi-VN') }
function today() { return new Date().toISOString().slice(0,10) }

const TOKEN_KEY = 'ldbc_admin_token'

export default function Admin() {
  const [authed, setAuthed] = useState(false)
  const [token, setToken] = useState('')
  const [pw, setPw] = useState('')
  const [pwErr, setPwErr] = useState('')
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState({ members: [], expenses: [] })
  const [tab, setTab] = useState('thu')
  const [modal, setModal] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [gt, setGt] = useState([])              // đơn giao thương (chỉ admin)
  const [extraFilter, setExtraFilter] = useState('') // lọc lịch sử đóng thêm theo thành viên
  const [gtFilter, setGtFilter] = useState('')       // lọc đơn theo trạng thái
  // Nhắc lưu: ô Hội phí sửa mà chưa bấm Lưu thì "dirty"; mọi lần lưu xong hiện thông báo
  const [dirty, setDirtyState] = useState(false)
  const dirtyRef = useRef(false)
  const [toast, setToast] = useState(null)
  const toastTimer = useRef(null)
  function setDirty(v) { dirtyRef.current = v; setDirtyState(v) }
  function notify(text, kind = 'ok') {
    setToast({ text, kind })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), kind === 'ok' ? 3000 : 5000)
  }

  // Còn thay đổi chưa lưu mà rời trang / tải lại → trình duyệt hỏi lại
  useEffect(() => {
    if (!dirty) return
    const h = e => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  // Check saved token on load
  useEffect(() => {
    const saved = localStorage.getItem(TOKEN_KEY)
    if (saved) { setToken(saved); setAuthed(true); fetchData(saved) }
    else { fetch('/api/data').then(r => r.ok ? r.json() : null).then(d => d && setData(d)) }
  }, [])

  function authHeader(t) {
    return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (t || token) }
  }

  async function login(e) {
    e.preventDefault()
    setLoading(true)
    setPwErr('')
    const r = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pw })
    })
    setLoading(false)
    if (r.ok) {
      const { token: tk } = await r.json()
      localStorage.setItem(TOKEN_KEY, tk)
      setToken(tk)
      setAuthed(true)
      fetchData(tk)
    } else if (r.status === 503) {
      setPwErr('Chưa đặt mật khẩu admin trên Vercel (biến ADMIN_PASSWORD, tối thiểu 12 ký tự)')
    } else {
      setPwErr('Sai mật khẩu, thử lại')
    }
  }

  function logout(hoi) {
    if (hoi === true && dirtyRef.current && !confirm('Còn thay đổi ở tab Hội phí CHƯA LƯU. Vẫn đăng xuất và bỏ các thay đổi đó?')) return
    setDirty(false)
    localStorage.removeItem(TOKEN_KEY)
    setAuthed(false)
    setToken('')
  }

  async function fetchData(tk) {
    const r = await fetch('/api/data')
    if (r.ok) {
      const d = await r.json()
      // Đang có ô Hội phí sửa dở chưa lưu → giữ nguyên các ô đó, không để tải lại xoá mất
      setData(cur => {
        if (!dirtyRef.current) return d
        const local = Object.fromEntries(cur.members.map(m => [m.id, m]))
        return { ...d, members: d.members.map(m => local[m.id] ? { ...m, paid: local[m.id].paid, pm: local[m.id].pm, paidDate: local[m.id].paidDate } : m) }
      })
    }
    const g = await fetch('/api/giaothuong', { headers: authHeader(tk) })
    if (g.status === 401) { logout(); return }
    if (g.ok) setGt((await g.json()).giaothuong || [])
  }

  async function updateMemberPaid(idx, field, val) {
    const members = [...data.members]
    members[idx] = { ...members[idx], [field]: val }
    if (field === 'paid') {
      const num = parseInt(String(val).replace(/[^0-9]/g,'')) || 0
      members[idx].paid = num
      if (num > 0 && !members[idx].paidDate) members[idx].paidDate = today()
      if (num === 0) { members[idx].paidDate = ''; members[idx].pm = '' }
    }
    setData(d => ({...d, members}))
    if (!dirtyRef.current) notify('✏️ Đã sửa — nhớ bấm "💾 Lưu thay đổi" để ghi vào kho', 'warn')
    setDirty(true)
  }

  async function saveMembersNow() {
    setSaving(true)
    const r = await fetch('/api/members', {
      method: 'PUT',
      headers: authHeader(),
      body: JSON.stringify({ members: data.members })
    })
    setSaving(false)
    if (r.status === 401) { alert('Phiên đăng nhập hết hạn, vui lòng đăng nhập lại'); logout(); return }
    if (!r.ok) { alert('❌ LƯU KHÔNG THÀNH CÔNG — dữ liệu chưa được ghi. Đừng tải lại trang, thử lưu lại.'); return }
    setDirty(false)
    notify('✓ Đã lưu hội phí vào kho')
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  // Đóng thêm: máy chủ đọc danh sách mới nhất rồi ghi; ở đây chỉ cập nhật cột extras,
  // giữ nguyên các ô Hội phí đang nhập dở trên bảng.
  async function extraApi(method, body) {
    const r = await fetch('/api/extras', { method, headers: authHeader(), body: JSON.stringify(body) })
    if (!(await checkWrite(r))) return false
    const { members: ex } = await r.json()
    const byId = Object.fromEntries(ex.map(x => [x.id, x.extras]))
    setData(d => ({ ...d, members: d.members.map(m => m.id in byId && (m.extras || byId[m.id].length) ? { ...m, extras: byId[m.id] } : m) }))
    return true
  }
  async function saveExtra(memberId, extra) {
    const ok = await extraApi(extra.id ? 'PUT' : 'POST', { memberId, extra })
    if (ok) { setModal(null); notify(extra.id ? '✓ Đã lưu sửa khoản đóng thêm' : '✓ Đã lưu khoản đóng thêm') }
  }
  async function deleteExtra(id) {
    if (!confirm('Xoá lần đóng thêm này?')) return
    if (await extraApi('DELETE', { id })) notify('✓ Đã xoá khoản đóng thêm')
  }

  // Giao thương
  async function saveGt(item) {
    const r = await fetch('/api/giaothuong', { method: item.id ? 'PUT' : 'POST', headers: authHeader(), body: JSON.stringify(item) })
    if (!(await checkWrite(r))) return
    setModal(null); fetchData(); notify(item.id ? '✓ Đã lưu sửa đơn giao thương' : '✓ Đã lưu đơn giao thương')
  }
  async function deleteGt(id) {
    if (!confirm('Xoá đơn giao thương này?')) return
    if (await checkWrite(await fetch('/api/giaothuong', { method: 'DELETE', headers: authHeader(), body: JSON.stringify({ id }) }))) notify('✓ Đã xoá đơn giao thương')
    fetchData()
  }

  // Báo lỗi rõ ràng mọi lần ghi thất bại
  async function checkWrite(r) {
    if (r.status === 401) { alert('Phiên đăng nhập hết hạn, vui lòng đăng nhập lại'); logout(); return false }
    if (r.status === 400) { const j = await r.json().catch(() => ({})); alert('⚠️ ' + (j.error || 'Thông tin chưa hợp lệ')); return false }
    if (!r.ok) { alert('❌ LƯU KHÔNG THÀNH CÔNG — dữ liệu chưa được ghi. Thử lại sau.'); return false }
    return true
  }

  async function addMember(m) {
    const r = await fetch('/api/members', { method: 'POST', headers: authHeader(), body: JSON.stringify(m) })
    if (!(await checkWrite(r))) return
    fetchData(); setModal(null); notify('✓ Đã lưu thành viên mới')
  }

  async function deleteMember(id) {
    if (!confirm('Xoá thành viên này?')) return
    if (await checkWrite(await fetch('/api/members', { method: 'DELETE', headers: authHeader(), body: JSON.stringify({ id }) }))) notify('✓ Đã xoá thành viên')
    fetchData()
  }

  async function addExpense(exp) {
    const r = await fetch('/api/expenses', { method: 'POST', headers: authHeader(), body: JSON.stringify(exp) })
    if (!(await checkWrite(r))) return
    fetchData(); setModal(null); notify('✓ Đã lưu khoản chi')
  }

  async function updateExpense(exp) {
    // Xoá cũ trước, sau đó thêm lại với dữ liệu mới (giữ nguyên id)
    if (!(await checkWrite(await fetch('/api/expenses', { method: 'DELETE', headers: authHeader(), body: JSON.stringify({ id: exp.id }) })))) return
    if (!(await checkWrite(await fetch('/api/expenses', { method: 'POST', headers: authHeader(), body: JSON.stringify(exp) })))) return
    fetchData()
    setModal(null)
    notify('✓ Đã lưu sửa khoản chi')
  }

  async function deleteExpense(id) {
    if (!confirm('Xoá khoản chi này?')) return
    if (await checkWrite(await fetch('/api/expenses', { method: 'DELETE', headers: authHeader(), body: JSON.stringify({ id }) }))) notify('✓ Đã xoá khoản chi')
    fetchData()
  }

  const MEMBER_HEAD = 'STT,Họ và tên,Chức vụ,Điện thoại,Hội phí (₫),Hình thức,Ngày đóng,Đóng thêm (₫),Số lần đóng thêm,Tổng đã đóng (₫),Tình trạng'
  function memberRow(m, i) {
    return [i+1,m.name,m.role,m.phone,m.paid||0,m.pm?PM_LABELS[m.pm]:'-',m.paidDate||'-',extraTotal(m),(m.extras||[]).length,memberTotal(m),m.paid>0?'Đã đóng':'Chưa đóng'].join(',')
  }

  function exportCSV() {
    const rows = data.members.map(memberRow)
    const csv = '\uFEFF' + MEMBER_HEAD + '\n' + rows.join('\n')
    dl(csv, 'LDBC_HoiPhi_' + today() + '.csv')
  }

  function exportBaoCao() {
    const totalHoiPhi = data.members.reduce((a,m) => a+(m.paid||0), 0)
    const totalExtra = data.members.reduce((a,m) => a+extraTotal(m), 0)
    const tom = gtTom(gt)
    const totalPaid = totalHoiPhi + totalExtra + tom.daNop
    const totalChi = data.expenses.reduce((a,e) => a+e.amount, 0)
    const extraRows = data.members.flatMap(m => (m.extras||[]).map(x => ({ ...x, name: m.name })))
      .sort((a,b) => (a.date||'').localeCompare(b.date||''))
    const lines = [
      '\uFEFF=== BÁO CÁO THU CHI CLB DOANH NHÂN HỌ LÊ ĐẮK LẮK (LĐBC) ===',
      'Ngày xuất: ' + new Date().toLocaleDateString('vi-VN'), '',
      '--- HỘI PHÍ ---', MEMBER_HEAD,
      ...data.members.map(memberRow),
      `Tổng hội phí: ${fmt(totalHoiPhi)} đồng`, '',
      '--- ĐÓNG THÊM HỘI PHÍ ---', 'STT,Ngày,Họ và tên,Số tiền (₫),Hình thức,Ghi chú',
      ...extraRows.map((x,i) => [i+1,x.date||'-',x.name,x.amount,x.pm?PM_LABELS[x.pm]:'-','"'+(x.note||'').replace(/"/g,'""')+'"'].join(',')),
      `Tổng đóng thêm: ${fmt(totalExtra)} đồng`, '',
      '--- TRÍCH GIAO THƯƠNG (bên bán trích % về quỹ) ---', 'STT,Ngày,Bên bán,Bên mua,Hàng hoá/dịch vụ,Giá trị đơn (₫),Tỷ lệ %,Tiền trích (₫),Trạng thái,Ngày nộp,Hình thức,Ghi chú',
      ...[...gt].sort((a,b) => (a.date||'').localeCompare(b.date||'')).map((g,i) => [i+1,g.date,csvq(g.seller),csvq(g.buyer),csvq(g.item),g.value||0,g.pct===''||g.pct==null?'-':g.pct,g.amount||0,GT_STATUS[g.status]||'-',g.paidDate||'-',g.pm?PM_LABELS[g.pm]:'-',csvq(g.note)].join(',')),
      `Đã nộp vào quỹ: ${fmt(tom.daNop)} đồng (${tom.soDonDaNop}/${tom.soDon} đơn) · Còn chờ nộp: ${fmt(tom.choNop)} đồng`, '',
      `Tổng thu (hội phí + đóng thêm + trích giao thương đã nộp): ${fmt(totalPaid)} đồng`, '',
      '--- KHOẢN CHI ---', 'STT,Ngày,Nội dung,Danh mục,Số tiền (₫),Người chi',
      ...data.expenses.map((e,i) => [i+1,e.date,'"'+e.desc+'"',CAT_LABELS[e.cat],e.amount,e.person].join(',')),
      `Tổng chi: ${fmt(totalChi)} đồng`,
      `Tồn quỹ: ${fmt(totalPaid-totalChi)} đồng`,
    ]
    dl(lines.join('\n'), 'LDBC_BaoCao_' + today() + '.csv')
  }

  function csvq(v) { return '"' + String(v || '').replace(/"/g, '""') + '"' }

  function dl(content, filename) {
    const a = document.createElement('a')
    a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(content)
    a.download = filename; a.click()
  }

  // ─── Login screen ───
  if (!authed) return (
    <>
      <Head><title>Admin — LĐBC</title></Head>
      <div className="login-wrap">
        <div className="login-card">
          <div className="login-logo">LĐ</div>
          <h1>Đăng nhập Admin</h1>
          <p>CLB Doanh Nhân Họ Lê Đắk Lắk</p>
          <form onSubmit={login}>
            <input className="login-input" type="password" placeholder="Nhập mật khẩu admin" value={pw} onChange={e=>setPw(e.target.value)} autoFocus />
            <button className="login-btn" type="submit" disabled={loading}>{loading ? 'Đang kiểm tra...' : 'Đăng nhập'}</button>
            {pwErr && <div className="error-msg">{pwErr}</div>}
          </form>
          <div style={{marginTop:16,fontSize:11,color:'#999'}}><a href="/" style={{color:'#534AB7'}}>← Xem trang công khai</a></div>
        </div>
      </div>
    </>
  )

  const { members, expenses } = data
  const totalExtra = members.reduce((a,m) => a+extraTotal(m), 0)
  const tom = gtTom(gt)
  const totalPaid = members.reduce((a,m) => a+memberTotal(m), 0) + tom.daNop
  const totalChi = expenses.reduce((a,e) => a+(e.amount||0), 0)
  // Lịch sử đóng thêm của mọi thành viên, mới nhất lên đầu
  const extraRows = members.flatMap(m => (m.extras||[]).map(x => ({ ...x, memberId: m.id, name: m.name })))
    .filter(x => !extraFilter || String(x.memberId) === extraFilter)
    .sort((a,b) => (b.date||'').localeCompare(a.date||'') || (b.id||0)-(a.id||0))
  const gtRows = gt.filter(g => !gtFilter || g.status === gtFilter)
    .sort((a,b) => (b.date||'').localeCompare(a.date||'') || (b.id||0)-(a.id||0))
  function openExtra(memberId) { setTab('dongthem'); if (memberId) setExtraFilter(String(memberId)); setModal({ type: 'extra', memberId }) }

  // ─── Admin dashboard ───
  return (
    <>
      <Head><title>Admin — LĐBC Hội phí</title></Head>

      <div className="admin-bar">
        <span>🔐 Chế độ Admin — CLB Doanh Nhân Họ Lê Đắk Lắk</span>
        <span style={{display:'flex',gap:16,alignItems:'center'}}>
          <a href="/">← Xem trang công khai</a>
          <button onClick={()=>logout(true)} style={{background:'rgba(255,255,255,0.2)',border:'none',color:'#fff',padding:'4px 10px',borderRadius:4,cursor:'pointer',fontSize:12}}>Đăng xuất</button>
        </span>
      </div>

      {data.storage && data.storage !== 'kv' && (
        <div style={{background:'#c0392b',color:'#fff',padding:'10px 16px',fontWeight:600,textAlign:'center'}}>
          ⚠️ {data.storage === 'chua-cau-hinh' ? 'Chưa nối kho dữ liệu' : 'Mất kết nối kho dữ liệu'} — số liệu đang hiện là bản mặc định (30/07/2026). Mọi thao tác lưu sẽ báo lỗi cho tới khi nối kho.
        </div>
      )}

      {dirty && (
        <div style={{position:'sticky',top:0,zIndex:50,background:'#FFF4CC',borderBottom:'1px solid #E6C34D',color:'#6B4E00',padding:'8px 16px',display:'flex',gap:12,alignItems:'center',justifyContent:'center',fontSize:13,fontWeight:600}}>
          ⚠️ Còn thay đổi ở tab Hội phí CHƯA LƯU — tải lại hay đóng trang sẽ mất.
          <button className="btn btn-primary" style={{padding:'4px 12px'}} onClick={saveMembersNow} disabled={saving}>{saving ? 'Đang lưu...' : '💾 Lưu ngay'}</button>
        </div>
      )}

      {toast && (
        <div role="status" style={{position:'fixed',right:16,bottom:16,zIndex:200,maxWidth:360,padding:'10px 14px',borderRadius:8,boxShadow:'0 4px 16px rgba(0,0,0,.15)',fontSize:13,fontWeight:600,
          background: toast.kind === 'ok' ? '#E3F5EC' : '#FFF4CC', color: toast.kind === 'ok' ? '#085041' : '#6B4E00',
          border: '1px solid ' + (toast.kind === 'ok' ? '#9FD8BD' : '#E6C34D')}}>
          {toast.text}
        </div>
      )}

      <div className="container">
        <div className="topbar">
          <div className="topbar-left">
            <div className="logo">LĐ</div>
            <div>
              <div className="club-title">Quản lý hội phí — ADMIN</div>
              <div className="club-sub">Trang này chỉ anh Toàn truy cập được</div>
            </div>
          </div>
          <div style={{display:'flex',gap:8}}>
            <button className="btn" onClick={exportCSV}>📥 Xuất hội phí CSV</button>
            <button className="btn btn-primary" onClick={exportBaoCao}>📊 Xuất báo cáo</button>
          </div>
        </div>

        <div className="metrics">
          <div className="metric"><div className="metric-label">Tổng thu</div><div className="metric-val" style={{color:'#085041'}}>{fmt(totalPaid)}</div><div className="metric-sub">₫ · gồm {fmt(totalExtra)} đóng thêm, {fmt(tom.daNop)} trích GT</div></div>
          <div className="metric"><div className="metric-label">Đã đóng</div><div className="metric-val">{members.filter(m=>m.paid>0).length}/{members.length}</div><div className="metric-sub">thành viên</div></div>
          <div className="metric"><div className="metric-label">Trích giao thương</div><div className="metric-val" style={{color:'#0F6E56'}}>{fmt(tom.daNop)}</div><div className="metric-sub">₫ đã nộp · {tom.soDon} đơn{tom.choNop>0?` · chờ ${fmt(tom.choNop)}`:''}</div></div>
          <div className="metric"><div className="metric-label">Tổng chi</div><div className="metric-val" style={{color:'#A32D2D'}}>{fmt(totalChi)}</div><div className="metric-sub">₫</div></div>
          <div className="metric"><div className="metric-label">Tồn quỹ</div><div className="metric-val" style={{color:'#534AB7'}}>{fmt(totalPaid-totalChi)}</div><div className="metric-sub">₫</div></div>
        </div>

        <div className="tabs">
          <div className={`tab ${tab==='thu'?'active':''}`} onClick={()=>setTab('thu')}>Hội phí</div>
          <div className={`tab ${tab==='dongthem'?'active':''}`} onClick={()=>setTab('dongthem')}>Đóng thêm</div>
          <div className={`tab ${tab==='gt'?'active':''}`} onClick={()=>setTab('gt')}>Giao thương</div>
          <div className={`tab ${tab==='chi'?'active':''}`} onClick={()=>setTab('chi')}>Khoản chi</div>
        </div>

        <div className={`section ${tab==='thu'?'active':''}`}>
          <div className="card">
            <div className="card-head">
              <span className="card-title">Nhập trực tiếp ô "Hội phí" (lần đóng đầu) rồi nhấn Lưu · Đóng thêm thì bấm "+ Đóng thêm"</span>
              <div className="row-actions">
                <button className="btn" onClick={()=>setModal('member')}>+ Thêm thành viên</button>
                <button className="btn btn-primary" onClick={saveMembersNow} disabled={saving}>
                  {saved ? '✓ Đã lưu!' : saving ? 'Đang lưu...' : '💾 Lưu thay đổi'}
                </button>
              </div>
            </div>
            <div style={{overflowX:'auto'}}>
            <table style={{minWidth:920,tableLayout:'auto'}}>
              <thead><tr>
                <th style={{width:28}}>#</th>
                <th style={{minWidth:120}}>Họ và tên</th>
                <th style={{minWidth:110}}>Chức vụ</th>
                <th style={{minWidth:105}}>Điện thoại</th>
                <th style={{minWidth:120,textAlign:'right'}}>Hội phí (₫)</th>
                <th style={{minWidth:110,textAlign:'center'}}>Hình thức</th>
                <th style={{minWidth:110}}>Ngày đóng</th>
                <th style={{minWidth:120,textAlign:'right'}}>Đóng thêm (₫)</th>
                <th style={{minWidth:110,textAlign:'right'}}>Tổng đã đóng</th>
                <th style={{minWidth:80,textAlign:'center'}}>Trạng thái</th>
                <th style={{width:100}}></th>
              </tr></thead>
              <tbody>
                {members.map((m,i) => (
                  <tr key={m.id || i}>
                    <td style={{color:'#999'}}>{i+1}</td>
                    <td style={{fontWeight:600}}>{m.name}</td>
                    <td style={{fontSize:11,color:'#666'}}>{m.role}</td>
                    <td style={{fontSize:11,color:'#666'}}>{m.phone}</td>
                    <td style={{padding:'5px 10px'}}>
                      <input className="amount-input" type="text"
                        value={m.paid > 0 ? fmt(m.paid) : ''}
                        placeholder="0"
                        onChange={e => updateMemberPaid(i, 'paid', parseInt(e.target.value.replace(/[^0-9]/g,''))||0)}
                        style={{width:110}}
                      />
                    </td>
                    <td style={{textAlign:'center',padding:'5px 8px'}}>
                      <select className="small" value={m.pm || ''} onChange={e => updateMemberPaid(i, 'pm', e.target.value)}>
                        <option value="">—</option>
                        <option value="tien-mat">Tiền mặt</option>
                        <option value="chuyen-khoan">Chuyển khoản</option>
                      </select>
                    </td>
                    <td>
                      <input type="date" style={{fontSize:11,border:'0.5px solid #ddd',borderRadius:4,padding:'2px 4px',background:'#F8F7F5'}}
                        value={m.paidDate || ''}
                        onChange={e => updateMemberPaid(i, 'paidDate', e.target.value)}
                      />
                    </td>
                    <td style={{textAlign:'right',whiteSpace:'nowrap'}}>
                      {extraTotal(m) > 0 && (
                        <span style={{fontWeight:600,color:'#085041',fontVariantNumeric:'tabular-nums',marginRight:6}}
                          title={(m.extras||[]).length + ' lần đóng thêm'}>
                          {fmt(extraTotal(m))}
                        </span>
                      )}
                      <button className="btn" style={{padding:'3px 7px',fontSize:11}}
                        onClick={()=>openExtra(m.id)}>
                        + Đóng thêm
                      </button>
                    </td>
                    <td style={{textAlign:'right',fontWeight:700,fontVariantNumeric:'tabular-nums',whiteSpace:'nowrap'}}>
                      {memberTotal(m) > 0 ? fmt(memberTotal(m)) : '—'}
                    </td>
                    <td style={{textAlign:'center'}}>
                      <span className={`badge ${m.paid>0?'b-paid':'b-none'}`}>{m.paid>0?'Đã đóng':'Chưa đóng'}</span>
                    </td>
                    <td>
                      <button className="btn btn-danger" style={{padding:'3px 7px',fontSize:11}} onClick={()=>deleteMember(m.id)}>Xoá</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        </div>

        <div className={`section ${tab==='dongthem'?'active':''}`}>
          <div className="card">
            <div className="card-head">
              <span className="card-title">Lịch sử đóng thêm hội phí · {extraRows.length} lần · {fmt(extraRows.reduce((a,x)=>a+(x.amount||0),0))} ₫</span>
              <div className="row-actions">
                <select className="small" value={extraFilter} onChange={e=>setExtraFilter(e.target.value)}>
                  <option value="">Tất cả thành viên</option>
                  {members.map(m=><option key={m.id} value={String(m.id)}>{m.name}</option>)}
                </select>
                <button className="btn btn-primary" onClick={()=>openExtra(extraFilter ? Number(extraFilter) : null)}>+ Ghi khoản đóng thêm</button>
              </div>
            </div>
            <div style={{overflowX:'auto'}}>
            <table style={{minWidth:640,tableLayout:'auto'}}>
              <thead><tr>
                <th style={{width:28}}>#</th>
                <th style={{minWidth:90}}>Ngày</th>
                <th style={{minWidth:130}}>Thành viên</th>
                <th style={{minWidth:110,textAlign:'right'}}>Số tiền (₫)</th>
                <th style={{minWidth:100}}>Hình thức</th>
                <th>Lý do / ghi chú</th>
                <th style={{width:100}}></th>
              </tr></thead>
              <tbody>
                {extraRows.length === 0
                  ? <tr><td colSpan={7} style={{textAlign:'center',color:'#999',padding:20}}>Chưa có lần đóng thêm nào</td></tr>
                  : extraRows.map((x,i) => (
                    <tr key={x.id}>
                      <td style={{color:'#999'}}>{i+1}</td>
                      <td style={{fontSize:11,color:'#666',whiteSpace:'nowrap'}}>{x.date}</td>
                      <td style={{fontWeight:600,whiteSpace:'nowrap'}}>{x.name}</td>
                      <td style={{textAlign:'right',fontWeight:600,color:'#085041',fontVariantNumeric:'tabular-nums',whiteSpace:'nowrap'}}>{fmt(x.amount)}</td>
                      <td style={{fontSize:11,whiteSpace:'nowrap'}}>{PM_LABELS[x.pm]||'—'}</td>
                      <td style={{fontSize:12}}>{x.note}</td>
                      <td style={{display:'flex',gap:4}}>
                        <button className="btn" style={{padding:'3px 7px',fontSize:11}} onClick={()=>setModal({type:'extra',memberId:x.memberId,data:x})}>Sửa</button>
                        <button className="btn btn-danger" style={{padding:'3px 7px',fontSize:11}} onClick={()=>deleteExtra(x.id)}>Xoá</button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            </div>
          </div>
        </div>

        <div className={`section ${tab==='gt'?'active':''}`}>
          <div className="card">
            <div className="card-head">
              <span className="card-title">Kết nối giao thương · bên bán trích % về quỹ · chỉ khoản "Đã nộp" mới vào quỹ</span>
              <div className="row-actions">
                <select className="small" value={gtFilter} onChange={e=>setGtFilter(e.target.value)}>
                  <option value="">Tất cả trạng thái</option>
                  {Object.entries(GT_STATUS).map(([k,v])=><option key={k} value={k}>{v}</option>)}
                </select>
                <button className="btn btn-primary" onClick={()=>setModal({type:'gt'})}>+ Ghi đơn giao thương</button>
              </div>
            </div>
            <div style={{overflowX:'auto'}}>
            <table style={{minWidth:980,tableLayout:'auto'}}>
              <thead><tr>
                <th style={{width:28}}>#</th>
                <th style={{minWidth:85}}>Ngày</th>
                <th style={{minWidth:120}}>Bên bán</th>
                <th style={{minWidth:120}}>Bên mua</th>
                <th>Hàng hoá / dịch vụ</th>
                <th style={{minWidth:110,textAlign:'right'}}>Giá trị đơn (₫)</th>
                <th style={{minWidth:50,textAlign:'right'}}>%</th>
                <th style={{minWidth:100,textAlign:'right'}}>Tiền trích (₫)</th>
                <th style={{minWidth:90,textAlign:'center'}}>Trạng thái</th>
                <th style={{width:100}}></th>
              </tr></thead>
              <tbody>
                {gtRows.length === 0
                  ? <tr><td colSpan={10} style={{textAlign:'center',color:'#999',padding:20}}>Chưa có đơn giao thương</td></tr>
                  : gtRows.map((g,i) => (
                    <tr key={g.id}>
                      <td style={{color:'#999'}}>{i+1}</td>
                      <td style={{fontSize:11,color:'#666',whiteSpace:'nowrap'}}>{g.date}</td>
                      <td style={{fontWeight:600,whiteSpace:'nowrap'}}>{g.seller}</td>
                      <td style={{whiteSpace:'nowrap'}}>{g.buyer}</td>
                      <td style={{fontSize:12}}>{g.item}{g.note ? <div style={{fontSize:11,color:'#888'}}>{g.note}</div> : null}</td>
                      <td style={{textAlign:'right',fontVariantNumeric:'tabular-nums',whiteSpace:'nowrap'}}>{fmt(g.value)}</td>
                      <td style={{textAlign:'right',whiteSpace:'nowrap'}}>{g.pct===''||g.pct==null?'—':g.pct+'%'}</td>
                      <td style={{textAlign:'right',fontWeight:600,color:'#085041',fontVariantNumeric:'tabular-nums',whiteSpace:'nowrap'}}>{fmt(g.amount)}</td>
                      <td style={{textAlign:'center',whiteSpace:'nowrap'}}>
                        <span className={`badge ${g.status==='da-nop'?'b-paid':'b-none'}`} title={g.status==='da-nop'?`Nộp ${g.paidDate}${g.pm?' · '+PM_LABELS[g.pm]:''}`:''}>{GT_STATUS[g.status]||'—'}</span>
                      </td>
                      <td style={{display:'flex',gap:4}}>
                        <button className="btn" style={{padding:'3px 7px',fontSize:11}} onClick={()=>setModal({type:'gt',data:g})}>Sửa</button>
                        <button className="btn btn-danger" style={{padding:'3px 7px',fontSize:11}} onClick={()=>deleteGt(g.id)}>Xoá</button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            </div>
          </div>
        </div>

        <div className={`section ${tab==='chi'?'active':''}`}>
          <div className="card">
            <div className="card-head">
              <span className="card-title">Khoản chi</span>
              <button className="btn btn-primary" onClick={()=>setModal('expense')}>+ Ghi khoản chi</button>
            </div>
            <div style={{overflowX:'auto'}}>
            <table style={{minWidth:560,tableLayout:'auto'}}>
              <thead><tr>
                <th style={{width:28}}>#</th>
                <th style={{minWidth:85}}>Ngày</th>
                <th>Nội dung</th>
                <th style={{minWidth:90}}>Danh mục</th>
                <th style={{minWidth:110,textAlign:'right'}}>Số tiền (₫)</th>
                <th style={{minWidth:100}}>Người chi</th>
                <th style={{width:100}}></th>
              </tr></thead>
              <tbody>
                {expenses.length === 0
                  ? <tr><td colSpan={7} style={{textAlign:'center',color:'#999',padding:20}}>Chưa có khoản chi</td></tr>
                  : expenses.map((e,i) => (
                    <tr key={e.id || i}>
                      <td style={{color:'#999'}}>{i+1}</td>
                      <td style={{fontSize:11,color:'#666',whiteSpace:'nowrap'}}>{e.date}</td>
                      <td style={{fontSize:12}}>{e.desc}</td>
                      <td style={{fontSize:11}}>{CAT_LABELS[e.cat]||e.cat}</td>
                      <td style={{textAlign:'right',fontWeight:600,color:'#A32D2D',fontVariantNumeric:'tabular-nums',whiteSpace:'nowrap'}}>{fmt(e.amount)}</td>
                      <td style={{fontSize:11,color:'#666',whiteSpace:'nowrap'}}>{e.person}</td>
                      <td style={{display:'flex',gap:4}}>
                        <button className="btn" style={{padding:'3px 7px',fontSize:11}} onClick={()=>setModal({type:'editExpense',data:e})}>Sửa</button>
                        <button className="btn btn-danger" style={{padding:'3px 7px',fontSize:11}} onClick={()=>deleteExpense(e.id)}>Xoá</button>
                      </td>
                    </tr>
                  ))
                }
              </tbody>
            </table>
            </div>
          </div>
        </div>
      </div>

      {modal === 'member' && <MemberModal members={members} onSave={addMember} onClose={()=>setModal(null)} />}
      {modal === 'expense' && <ExpenseModal members={members} onSave={addExpense} onClose={()=>setModal(null)} />}
      {modal?.type === 'editExpense' && <ExpenseModal members={members} initial={modal.data} onSave={updateExpense} onClose={()=>setModal(null)} />}
      {modal?.type === 'extra' && <ExtraModal members={members} memberId={modal.memberId} initial={modal.data} onSave={saveExtra} onClose={()=>setModal(null)} />}
      {modal?.type === 'gt' && <GtModal members={members} initial={modal.data} onSave={saveGt} onClose={()=>setModal(null)} />}
    </>
  )
}

function MemberModal({ onSave, onClose }) {
  const [f, setF] = useState({ name:'', role:'Hội viên', phone:'', paid:0, pm:'', paidDate:'' })
  const up = (k, v) => setF(p => ({...p, [k]: v}))
  return (
    <div className="modal-overlay open" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal">
        <h3>Thêm thành viên</h3>
        <div className="fg"><label>Họ và tên *</label><input value={f.name} onChange={e=>up('name',e.target.value)} /></div>
        <div className="fg"><label>Chức vụ</label>
          <select value={f.role} onChange={e=>up('role',e.target.value)}>
            {['Hội viên','Uỷ viên','Chánh văn phòng','Phó chủ tịch','Chủ tịch'].map(r=><option key={r}>{r}</option>)}
          </select>
        </div>
        <div className="fg"><label>Điện thoại</label><input value={f.phone} onChange={e=>up('phone',e.target.value)} /></div>
        <div className="fg"><label>Đã đóng (₫)</label><input type="number" value={f.paid} onChange={e=>up('paid',parseInt(e.target.value)||0)} /></div>
        <div className="fg"><label>Hình thức</label>
          <select value={f.pm} onChange={e=>up('pm',e.target.value)}>
            <option value="">— Chưa đóng —</option>
            <option value="tien-mat">Tiền mặt</option>
            <option value="chuyen-khoan">Chuyển khoản</option>
          </select>
        </div>
        <div className="modal-btns">
          <button className="btn" onClick={onClose}>Hủy</button>
          <button className="btn btn-primary" onClick={()=>f.name&&onSave({...f,id:Date.now()})}>Lưu</button>
        </div>
      </div>
    </div>
  )
}

function ExtraModal({ members, memberId, initial, onSave, onClose }) {
  const [mid, setMid] = useState(memberId || initial?.memberId || '')
  const [f, setF] = useState(initial ? { id: initial.id, amount: initial.amount, date: initial.date, pm: initial.pm || '', note: initial.note || '' }
                                      : { amount: 0, date: today(), pm: 'chuyen-khoan', note: '' })
  const [busy, setBusy] = useState(false)
  const up = (k, v) => setF(p => ({...p, [k]: v}))
  const member = members.find(m => m.id === Number(mid))

  async function submit() {
    if (!member) return alert('Chọn thành viên')
    if (!(f.amount > 0) || !f.date) return alert('Nhập số tiền và ngày đóng')
    setBusy(true)
    await onSave(member.id, f)
    setBusy(false)
  }

  return (
    <div className="modal-overlay open" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal" style={{maxWidth:480}}>
        <h3>{initial ? 'Sửa lần đóng thêm' : 'Ghi khoản đóng thêm hội phí'}</h3>
        <div className="fg"><label>Thành viên *</label>
          <select value={mid} onChange={e=>setMid(e.target.value)}>
            <option value="">— Chọn thành viên —</option>
            {members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
        {member && (
          <div style={{fontSize:12,color:'#666',marginBottom:10}}>
            Hội phí: <strong>{fmt(member.paid)}</strong> ₫ · Đã đóng thêm: <strong>{fmt(extraTotal(member))}</strong> ₫ ({(member.extras||[]).length} lần) · Tổng: <strong style={{color:'#085041'}}>{fmt(memberTotal(member))}</strong> ₫
          </div>
        )}
        <div className="fg"><label>Số tiền đóng thêm (₫) *</label><input type="number" value={f.amount} onChange={e=>up('amount',parseInt(e.target.value)||0)} /></div>
        <div className="fg"><label>Ngày đóng *</label><input type="date" value={f.date} onChange={e=>up('date',e.target.value)} /></div>
        <div className="fg"><label>Hình thức</label>
          <select value={f.pm} onChange={e=>up('pm',e.target.value)}>
            <option value="">—</option>
            <option value="tien-mat">Tiền mặt</option>
            <option value="chuyen-khoan">Chuyển khoản</option>
          </select>
        </div>
        <div className="fg"><label>Lý do / ghi chú</label><input value={f.note} onChange={e=>up('note',e.target.value)} placeholder="VD: Ủng hộ sự kiện cuối năm" /></div>
        <div className="modal-btns">
          <button className="btn" onClick={onClose}>Hủy</button>
          <button className="btn btn-primary" onClick={submit} disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu'}</button>
        </div>
      </div>
    </div>
  )
}

function GtModal({ members, initial, onSave, onClose }) {
  const [f, setF] = useState(initial ? { ...initial, pct: initial.pct ?? '' }
    : { date: today(), seller: '', buyer: '', item: '', value: 0, pct: '', amount: 0, status: 'cho-nop', paidDate: '', pm: '', note: '' })
  // Tự tính tiền trích từ giá trị × %, trừ khi anh đã sửa tay ô tiền trích
  const [tay, setTay] = useState(Boolean(initial) && initial.amount !== gtTinhTrich(initial.value, initial.pct))
  const [busy, setBusy] = useState(false)
  const up = (k, v) => setF(p => {
    const n = { ...p, [k]: v }
    if (!tay && (k === 'value' || k === 'pct')) n.amount = gtTinhTrich(n.value, n.pct)
    if (k === 'status' && v === 'da-nop' && !n.paidDate) n.paidDate = today()
    return n
  })
  const names = members.map(m => m.name)

  async function submit() {
    if (!f.date || !f.seller.trim() || !f.buyer.trim()) return alert('Nhập ngày, bên bán và bên mua')
    if (!(f.amount >= 0)) return alert('Tiền trích không hợp lệ')
    setBusy(true)
    await onSave(f)
    setBusy(false)
  }

  return (
    <div className="modal-overlay open" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal" style={{maxWidth:520}}>
        <h3>{initial ? 'Sửa đơn giao thương' : 'Ghi đơn kết nối giao thương'}</h3>
        <datalist id="ds-thanh-vien">{names.map(n=><option key={n} value={n} />)}</datalist>
        <div className="fg"><label>Ngày mua bán *</label><input type="date" value={f.date} onChange={e=>up('date',e.target.value)} /></div>
        <div className="fg"><label>Bên bán (người trích %) *</label>
          <select value={f.seller} onChange={e=>up('seller',e.target.value)}>
            <option value="">— Chọn thành viên —</option>
            {names.map(n=><option key={n}>{n}</option>)}
            {f.seller && !names.includes(f.seller) && <option>{f.seller}</option>}
          </select>
        </div>
        <div className="fg"><label>Bên mua * (chọn thành viên hoặc gõ tên)</label><input list="ds-thanh-vien" value={f.buyer} onChange={e=>up('buyer',e.target.value)} /></div>
        <div className="fg"><label>Hàng hoá / dịch vụ</label><input value={f.item} onChange={e=>up('item',e.target.value)} placeholder="VD: 2 tấn cà phê nhân" /></div>
        <div style={{display:'grid',gridTemplateColumns:'2fr 1fr',gap:8}}>
          <div className="fg"><label>Giá trị đơn (₫)</label><input type="number" value={f.value} onChange={e=>up('value',parseInt(e.target.value)||0)} /></div>
          <div className="fg"><label>Tỷ lệ trích (%)</label><input type="number" step="0.1" min="0" value={f.pct} onChange={e=>up('pct',e.target.value===''?'':Number(e.target.value))} placeholder="Nhập %" /></div>
        </div>
        <div className="fg"><label>Tiền trích về quỹ (₫) {tay ? '· đang nhập tay' : '· tự tính = giá trị × %'}</label>
          <input type="number" value={f.amount} onChange={e=>{ setTay(true); setF(p=>({...p, amount: parseInt(e.target.value)||0})) }} />
          {tay && <button type="button" className="btn" style={{marginTop:4,padding:'2px 8px',fontSize:11}} onClick={()=>{ setTay(false); setF(p=>({...p, amount: gtTinhTrich(p.value,p.pct)})) }}>Tính lại theo %</button>}
        </div>
        <div className="fg"><label>Trạng thái</label>
          <select value={f.status} onChange={e=>up('status',e.target.value)}>
            {Object.entries(GT_STATUS).map(([k,v])=><option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {f.status === 'da-nop' && (
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
            <div className="fg"><label>Ngày nộp</label><input type="date" value={f.paidDate} onChange={e=>up('paidDate',e.target.value)} /></div>
            <div className="fg"><label>Hình thức</label>
              <select value={f.pm} onChange={e=>up('pm',e.target.value)}>
                <option value="">—</option>
                <option value="tien-mat">Tiền mặt</option>
                <option value="chuyen-khoan">Chuyển khoản</option>
              </select>
            </div>
          </div>
        )}
        <div className="fg"><label>Ghi chú</label><input value={f.note} onChange={e=>up('note',e.target.value)} /></div>
        <div className="modal-btns">
          <button className="btn" onClick={onClose}>Hủy</button>
          <button className="btn btn-primary" onClick={submit} disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu'}</button>
        </div>
      </div>
    </div>
  )
}

function ExpenseModal({ members, onSave, onClose, initial }) {
  const [f, setF] = useState(initial || { date: today(), desc:'', cat:'hanh-chinh', amount:0, person: members[0]?.name||'' })
  const up = (k, v) => setF(p => ({...p, [k]: v}))
  return (
    <div className="modal-overlay open" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal">
        <h3>Ghi khoản chi</h3>
        <div className="fg"><label>Ngày *</label><input type="date" value={f.date} onChange={e=>up('date',e.target.value)} /></div>
        <div className="fg"><label>Nội dung *</label><textarea value={f.desc} onChange={e=>up('desc',e.target.value)} /></div>
        <div className="fg"><label>Danh mục</label>
          <select value={f.cat} onChange={e=>up('cat',e.target.value)}>
            {Object.entries(CAT_LABELS).map(([k,v])=><option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div className="fg"><label>Số tiền (₫)</label><input type="number" value={f.amount} onChange={e=>up('amount',parseInt(e.target.value)||0)} /></div>
        <div className="fg"><label>Người chi</label>
          <select value={f.person} onChange={e=>up('person',e.target.value)}>
            {members.map(m=><option key={m.id||m.name}>{m.name}</option>)}
          </select>
        </div>
        <div className="modal-btns">
          <button className="btn" onClick={onClose}>Hủy</button>
          <button className="btn btn-primary" onClick={()=>f.desc&&f.amount>0&&onSave({...f,id:Date.now()})}>Lưu</button>
        </div>
      </div>
    </div>
  )
}
