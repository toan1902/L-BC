// pages/admin.js — Trang admin, chỉ anh Toàn
import { useState, useEffect } from 'react'
import Head from 'next/head'
import { CAT_LABELS, PM_LABELS, extraTotal, memberTotal } from '../lib/data'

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

  function logout() {
    localStorage.removeItem(TOKEN_KEY)
    setAuthed(false)
    setToken('')
  }

  async function fetchData(tk) {
    const r = await fetch('/api/data')
    if (r.ok) setData(await r.json())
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
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  // Đóng bổ sung: cập nhật danh sách rồi lưu ngay (kèm các thay đổi khác đang nhập trên bảng)
  async function saveExtras(memberId, extras) {
    const members = data.members.map(m => m.id === memberId ? { ...m, extras } : m)
    setData(d => ({...d, members}))
    const r = await fetch('/api/members', {
      method: 'PUT',
      headers: authHeader(),
      body: JSON.stringify({ members })
    })
    if (r.status === 401) { alert('Phiên đăng nhập hết hạn, vui lòng đăng nhập lại'); logout(); return false }
    if (!r.ok) { alert('Lưu không thành công, vui lòng thử lại'); return false }
    return true
  }

  async function addExtra(member, extra) {
    return saveExtras(member.id, [...(member.extras || []), { ...extra, id: Date.now() }])
  }

  async function deleteExtra(member, extraId) {
    if (!confirm('Xoá lần đóng bổ sung này?')) return false
    return saveExtras(member.id, (member.extras || []).filter(x => x.id !== extraId))
  }

  // Báo lỗi rõ ràng mọi lần ghi thất bại
  async function checkWrite(r) {
    if (r.status === 401) { alert('Phiên đăng nhập hết hạn, vui lòng đăng nhập lại'); logout(); return false }
    if (!r.ok) { alert('❌ LƯU KHÔNG THÀNH CÔNG — dữ liệu chưa được ghi. Thử lại sau.'); return false }
    return true
  }

  async function addMember(m) {
    const r = await fetch('/api/members', { method: 'POST', headers: authHeader(), body: JSON.stringify(m) })
    if (!(await checkWrite(r))) return
    fetchData(); setModal(null)
  }

  async function deleteMember(id) {
    if (!confirm('Xoá thành viên này?')) return
    await checkWrite(await fetch('/api/members', { method: 'DELETE', headers: authHeader(), body: JSON.stringify({ id }) }))
    fetchData()
  }

  async function addExpense(exp) {
    const r = await fetch('/api/expenses', { method: 'POST', headers: authHeader(), body: JSON.stringify(exp) })
    if (!(await checkWrite(r))) return
    fetchData(); setModal(null)
  }

  async function updateExpense(exp) {
    // Xoá cũ trước, sau đó thêm lại với dữ liệu mới (giữ nguyên id)
    if (!(await checkWrite(await fetch('/api/expenses', { method: 'DELETE', headers: authHeader(), body: JSON.stringify({ id: exp.id }) })))) return
    if (!(await checkWrite(await fetch('/api/expenses', { method: 'POST', headers: authHeader(), body: JSON.stringify(exp) })))) return
    fetchData()
    setModal(null)
  }

  async function deleteExpense(id) {
    if (!confirm('Xoá khoản chi này?')) return
    await checkWrite(await fetch('/api/expenses', { method: 'DELETE', headers: authHeader(), body: JSON.stringify({ id }) }))
    fetchData()
  }

  const MEMBER_HEAD = 'STT,Họ và tên,Chức vụ,Điện thoại,Hội phí (₫),Hình thức,Ngày đóng,Bổ sung (₫),Số lần bổ sung,Tổng đã đóng (₫),Tình trạng'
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
    const totalPaid = totalHoiPhi + totalExtra
    const totalChi = data.expenses.reduce((a,e) => a+e.amount, 0)
    const extraRows = data.members.flatMap(m => (m.extras||[]).map(x => ({ ...x, name: m.name })))
      .sort((a,b) => (a.date||'').localeCompare(b.date||''))
    const lines = [
      '\uFEFF=== BÁO CÁO THU CHI CLB DOANH NHÂN HỌ LÊ ĐẮK LẮK (LĐBC) ===',
      'Ngày xuất: ' + new Date().toLocaleDateString('vi-VN'), '',
      '--- HỘI PHÍ ---', MEMBER_HEAD,
      ...data.members.map(memberRow),
      `Tổng hội phí: ${fmt(totalHoiPhi)} đồng`, '',
      '--- ĐÓNG BỔ SUNG ---', 'STT,Ngày,Họ và tên,Số tiền (₫),Hình thức,Ghi chú',
      ...extraRows.map((x,i) => [i+1,x.date||'-',x.name,x.amount,x.pm?PM_LABELS[x.pm]:'-','"'+(x.note||'').replace(/"/g,'""')+'"'].join(',')),
      `Tổng bổ sung: ${fmt(totalExtra)} đồng`, '',
      `Tổng thu (hội phí + bổ sung): ${fmt(totalPaid)} đồng`, '',
      '--- KHOẢN CHI ---', 'STT,Ngày,Nội dung,Danh mục,Số tiền (₫),Người chi',
      ...data.expenses.map((e,i) => [i+1,e.date,'"'+e.desc+'"',CAT_LABELS[e.cat],e.amount,e.person].join(',')),
      `Tổng chi: ${fmt(totalChi)} đồng`,
      `Tồn quỹ: ${fmt(totalPaid-totalChi)} đồng`,
    ]
    dl(lines.join('\n'), 'LDBC_BaoCao_' + today() + '.csv')
  }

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
  const totalPaid = members.reduce((a,m) => a+memberTotal(m), 0)
  const totalChi = expenses.reduce((a,e) => a+(e.amount||0), 0)
  const extraMember = modal?.type === 'extra' ? members.find(m => m.id === modal.id) : null

  // ─── Admin dashboard ───
  return (
    <>
      <Head><title>Admin — LĐBC Hội phí</title></Head>

      <div className="admin-bar">
        <span>🔐 Chế độ Admin — CLB Doanh Nhân Họ Lê Đắk Lắk</span>
        <span style={{display:'flex',gap:16,alignItems:'center'}}>
          <a href="/">← Xem trang công khai</a>
          <button onClick={logout} style={{background:'rgba(255,255,255,0.2)',border:'none',color:'#fff',padding:'4px 10px',borderRadius:4,cursor:'pointer',fontSize:12}}>Đăng xuất</button>
        </span>
      </div>

      {data.storage && data.storage !== 'kv' && (
        <div style={{background:'#c0392b',color:'#fff',padding:'10px 16px',fontWeight:600,textAlign:'center'}}>
          ⚠️ {data.storage === 'chua-cau-hinh' ? 'Chưa nối kho dữ liệu' : 'Mất kết nối kho dữ liệu'} — số liệu đang hiện là bản mặc định (30/07/2026). Mọi thao tác lưu sẽ báo lỗi cho tới khi nối kho.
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
          <div className="metric"><div className="metric-label">Tổng thu</div><div className="metric-val" style={{color:'#085041'}}>{fmt(totalPaid)}</div><div className="metric-sub">₫ · gồm {fmt(totalExtra)} bổ sung</div></div>
          <div className="metric"><div className="metric-label">Đã đóng</div><div className="metric-val">{members.filter(m=>m.paid>0).length}/{members.length}</div><div className="metric-sub">thành viên</div></div>
          <div className="metric"><div className="metric-label">Tổng chi</div><div className="metric-val" style={{color:'#A32D2D'}}>{fmt(totalChi)}</div><div className="metric-sub">₫</div></div>
          <div className="metric"><div className="metric-label">Tồn quỹ</div><div className="metric-val" style={{color:'#534AB7'}}>{fmt(totalPaid-totalChi)}</div><div className="metric-sub">₫</div></div>
        </div>

        <div className="tabs">
          <div className={`tab ${tab==='thu'?'active':''}`} onClick={()=>setTab('thu')}>Hội phí</div>
          <div className={`tab ${tab==='chi'?'active':''}`} onClick={()=>setTab('chi')}>Khoản chi</div>
        </div>

        <div className={`section ${tab==='thu'?'active':''}`}>
          <div className="card">
            <div className="card-head">
              <span className="card-title">Nhập trực tiếp ô "Hội phí" rồi nhấn Lưu · Đóng thêm thì bấm "+ Bổ sung"</span>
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
                <th style={{minWidth:120,textAlign:'right'}}>Bổ sung (₫)</th>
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
                          title={(m.extras||[]).length + ' lần đóng bổ sung'}>
                          {fmt(extraTotal(m))}
                        </span>
                      )}
                      <button className="btn" style={{padding:'3px 7px',fontSize:11}}
                        onClick={()=>setModal({type:'extra',id:m.id})}>
                        {(m.extras||[]).length ? `Xem (${m.extras.length}) / +` : '+ Bổ sung'}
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
      {extraMember && <ExtraModal member={extraMember} onAdd={x=>addExtra(extraMember,x)} onDelete={id=>deleteExtra(extraMember,id)} onClose={()=>setModal(null)} />}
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

function ExtraModal({ member, onAdd, onDelete, onClose }) {
  const empty = { amount: 0, date: today(), pm: 'chuyen-khoan', note: '' }
  const [f, setF] = useState(empty)
  const [busy, setBusy] = useState(false)
  const up = (k, v) => setF(p => ({...p, [k]: v}))
  const extras = [...(member.extras || [])].sort((a,b) => (a.date||'').localeCompare(b.date||''))

  async function submit() {
    if (!(f.amount > 0) || !f.date) return alert('Nhập số tiền và ngày đóng')
    setBusy(true)
    const ok = await onAdd(f)
    setBusy(false)
    if (ok) setF(empty)
  }

  return (
    <div className="modal-overlay open" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal" style={{maxWidth:520}}>
        <h3>Đóng bổ sung — {member.name}</h3>
        <div style={{fontSize:12,color:'#666',marginBottom:10}}>
          Hội phí: <strong>{fmt(member.paid)}</strong> ₫ · Bổ sung: <strong>{fmt(extraTotal(member))}</strong> ₫ · Tổng: <strong style={{color:'#085041'}}>{fmt(memberTotal(member))}</strong> ₫
        </div>

        {extras.length > 0 && (
          <table style={{width:'100%',marginBottom:12,fontSize:12}}>
            <thead><tr>
              <th>Ngày</th><th style={{textAlign:'right'}}>Số tiền (₫)</th><th>Hình thức</th><th>Ghi chú</th><th></th>
            </tr></thead>
            <tbody>
              {extras.map(x => (
                <tr key={x.id}>
                  <td style={{whiteSpace:'nowrap'}}>{x.date}</td>
                  <td style={{textAlign:'right',fontWeight:600,fontVariantNumeric:'tabular-nums'}}>{fmt(x.amount)}</td>
                  <td style={{whiteSpace:'nowrap'}}>{PM_LABELS[x.pm] || '—'}</td>
                  <td>{x.note}</td>
                  <td><button className="btn btn-danger" style={{padding:'2px 6px',fontSize:11}} disabled={busy}
                    onClick={async()=>{ setBusy(true); await onDelete(x.id); setBusy(false) }}>Xoá</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="fg"><label>Số tiền đóng thêm (₫) *</label><input type="number" value={f.amount} onChange={e=>up('amount',parseInt(e.target.value)||0)} /></div>
        <div className="fg"><label>Ngày đóng *</label><input type="date" value={f.date} onChange={e=>up('date',e.target.value)} /></div>
        <div className="fg"><label>Hình thức</label>
          <select value={f.pm} onChange={e=>up('pm',e.target.value)}>
            <option value="tien-mat">Tiền mặt</option>
            <option value="chuyen-khoan">Chuyển khoản</option>
          </select>
        </div>
        <div className="fg"><label>Ghi chú (lý do đóng thêm)</label><input value={f.note} onChange={e=>up('note',e.target.value)} placeholder="VD: Ủng hộ sự kiện cuối năm" /></div>
        <div className="modal-btns">
          <button className="btn" onClick={onClose}>Đóng</button>
          <button className="btn btn-primary" onClick={submit} disabled={busy}>{busy ? 'Đang lưu...' : '+ Ghi khoản bổ sung'}</button>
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
