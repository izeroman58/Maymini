/* =========================================================
   ฐานลูกค้า / พนักงาน (ผู้ใช้ สิทธิ์ ลงเวลา ยอดขาย) / อุปกรณ์ / หมวดหมู่
   ========================================================= */
'use strict';
/* ---------- ฐานลูกค้า ---------- */
/* v2.7.38: ยอดซื้อลูกค้าตามช่วงเดือน (ใช้ทั้งหน้าฐานลูกค้า › ยอดซื้อสูงสุด และภาพอันดับ)
   key: 'all' = สะสมทั้งหมด · 'm:YYYY-MM' = เดือน · 'r3'/'r6' = 3/6 เดือนล่าสุด · 'y:YYYY' = ทั้งปี · 'c:YYYY-MM:YYYY-MM' = กำหนดเอง */
const SPR = {
  mem: {},
  ym(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); },
  back(n) { const d = new Date(todayISO() + 'T12:00:00'); d.setDate(1); d.setMonth(d.getMonth() - n); return this.ym(d); },
  mName(ym, full) { const [y, m] = ym.split('-').map(Number); return (full ? TH_MF : TH_M)[m - 1] + ' ' + (y + 543); },
  range(k) {
    const cur = this.back(0);
    if (/^m:/.test(k)) return [k.slice(2), k.slice(2)];
    if (k === 'r3') return [this.back(2), cur]; if (k === 'r6') return [this.back(5), cur];
    if (/^y:/.test(k)) return [k.slice(2) + '-01', k.slice(2) + '-12'];
    if (/^c:/.test(k)) { let [a, b] = k.slice(2).split(':'); if (a > b) [a, b] = [b, a]; return [a, b]; }
    return null;
  },
  label(k, full) {
    const r = this.range(k); if (!r) return 'สะสมทั้งหมด';
    if (/^y:/.test(k)) return 'ปี ' + (+k.slice(2) + 543);
    return r[0] === r[1] ? (full ? 'เดือน' : '') + this.mName(r[0], full) : this.mName(r[0], full) + ' – ' + this.mName(r[1], full);
  },
  opts() {
    const y = +todayISO().slice(0, 4), L = [['all', 'สะสมทั้งหมด']];
    for (let i = 0; i < 12; i++) { const m = this.back(i); L.push(['m:' + m, (i === 0 ? 'เดือนนี้ · ' : i === 1 ? 'เดือนที่แล้ว · ' : '') + this.mName(m, 1)]); }
    L.push(['r3', '3 เดือนล่าสุด'], ['r6', '6 เดือนล่าสุด'], ['y:' + y, 'ทั้งปี ' + (y + 543)], ['y:' + (y - 1), 'ทั้งปี ' + (y + 542)], ['c', 'กำหนดเอง (เลือกเดือนเริ่ม–สิ้นสุด)…']);
    return L;
  },
  // ตัวเลือก + ช่องเดือนกำหนดเอง · cb(key) เมื่อเปลี่ยน
  ui(box, k, cb) {
    const isC = /^c:/.test(k), cr = isC ? this.range(k) : [this.back(2), this.back(0)];
    box.innerHTML = `<select class="in spr" style="min-height:38px;padding:4px 10px;font-size:15px">${this.opts().map(([v, n]) => `<option value="${v}"${(isC ? 'c' : k) === v ? ' selected' : ''}>${n}</option>`).join('')}</select>
      <span class="sprc row" style="gap:6px;align-items:center;${isC ? '' : 'display:none'}"><input type="month" class="in" style="min-height:38px;padding:4px 8px" value="${cr[0]}" max="${this.back(0)}"> ถึง <input type="month" class="in" style="min-height:38px;padding:4px 8px" value="${cr[1]}" max="${this.back(0)}"></span>`;
    const sel = $('.spr', box), [a, b] = $$('input[type=month]', box), c = $('.sprc', box);
    const fire = () => { const v = sel.value === 'c' ? 'c:' + (a.value || this.back(2)) + ':' + (b.value || this.back(0)) : sel.value; c.style.display = sel.value === 'c' ? '' : 'none'; LS.set('custPer', v); cb(v); };
    sel.onchange = fire; a.onchange = b.onchange = fire;
  },
  cur() { const k = LS.get('custPer', 'all'); return this.range(k) || k === 'all' ? k : 'all'; },
  // {id:{spent,visits}} · เก็บไว้ชั่วคราว (เดือนที่ผ่านไปแล้ว 6 ชม. · ช่วงที่รวมเดือนนี้ 3 นาที) + บิลที่ยังรอส่งในเครื่อง
  // v2.7.42: k = 'all' ได้ด้วย (สะสมทั้งหมด — ใช้เมื่อเลือก "ไม่รวมเงินเชื่อ") · แคช v2 มียอดเงินสด/โอน (cash)
  async get(k) {
    const r = k === 'all' ? ['0000-01', '9999-12'] : this.range(k); if (!r) return null;
    const from = k === 'all' ? '' : r[0] + '-01', to = k === 'all' ? '9999' : r[1] + '-32', past = r[1] < this.back(0), ttl = past ? 6 * 36e5 : k === 'all' ? 30 * 6e4 : 3 * 6e4;
    let hit = this.mem[k] || (LS.get('custSpend', {})[k]); if (hit && hit.v !== 2) hit = null;
    if (!hit || Date.now() - hit.at > ttl) {
      try { const res = await api('custSpend', { from, to }); hit = { v: 2, at: Date.now(), rows: res.rows || [] }; }
      catch (e) { if (!hit) throw e; }
      this.mem[k] = hit; try { const all = LS.get('custSpend', {}); all[k] = hit; Object.keys(all).filter(x => Date.now() - all[x].at > 864e5).forEach(x => delete all[x]); LS.set('custSpend', all); } catch (e) { }
    }
    const m = {}; hit.rows.forEach(x => m[x.id] = { spent: num(x.spent), visits: num(x.visits), cash: num(x.cash), cv: num(x.cv) });
    const J = v => { try { return typeof v === 'string' ? JSON.parse(v || '[]') : v || []; } catch (e) { return []; } };
    ((window.Sync && Sync.box) || []).forEach(o => { if (!o.customerId || String(o.date) < from || String(o.date) > to) return; const x = m[o.customerId] || (m[o.customerId] = { spent: 0, visits: 0, cash: 0, cv: 0 });
      const t = num(o.total), cr = Math.min(t, J(o.payments).reduce((a, p) => a + (p && p.type === 'credit' ? num(p.amount) : 0), 0)); x.spent += t; x.cash += t - cr; x.visits++; if (t - cr > 0) x.cv++; });
    return m;
  }
};
VIEWS.customers = async el => {
  if (!can('customers')) return ownerOnly(el);
  // v2.7.11: จำแท็บที่เลือกไว้ · รายการล่าสุดอยู่บนสุด · ยอดค้างเด่น (แดง) · ยอดซื้อสะสม (เขียว)
  // v2.7.39: กดแท็บ = เรียงตามค่านั้นจากมากไปน้อยทันที (ค้างชำระ → ค้างมากสุดบนสุด) · "ล่าสุดก่อน" ยังสลับได้ในแท็บค้างชำระ
  let q = '', sort = LS.get('custSort', 'recent'), csort = 'amount';
  let per = SPR.cur(), pmap = null, pkey = '', pbusy = false, perr = '';
  let lastRank = null, noCr = !!LS.get('custNoCr', false);   // v2.7.42: ยอดซื้อสูงสุดแบบไม่รวมเงินเชื่อ (เงินสด/โอน/สแกนจ่าย/สวัสดิการ)
  // v2.7.42: ส่งออกอันดับ (ทั้งหมด ไม่ใช่เฉพาะผลค้นหา) — Excel (.xlsx สร้างในเครื่อง) / Google Sheets (สร้างไฟล์ในโฟลเดอร์ร้าน)
  const rankExport = async (kind, el) => {
    const R = lastRank; if (!R || !R.list.length) return toast('ยังไม่มีข้อมูลอันดับ', 1);
    const isP = R.sort === 'points', perOn = !isP && R.per !== 'all' && R.pOK, pl = perOn ? SPR.label(R.per, 1) : '';
    const ncOn = !isP && R.nc;
    const title = (isP ? 'อันดับลูกค้าแต้มสะสมสูงสุด' : ncOn ? 'อันดับลูกค้ายอดซื้อสูงสุด (จ่ายเงินสด/โอน ไม่รวมเงินเชื่อ)' : 'อันดับลูกค้ายอดซื้อสูงสุด') + (perOn ? ' · ' + (/^y:/.test(R.per) ? 'ประจำปี ' + (+R.per.slice(2) + 543) : 'ประจำ' + pl) : isP ? '' : ' · สะสมทั้งหมด');
    const now = new Date(), shop = cfg('shopName', 'ร้านเมย์ มินิมาร์ท');
    const sub = `${shop} · ข้อมูล ณ ${now.getDate()} ${TH_M[now.getMonth()]} ${now.getFullYear() + 543} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} น. · ${R.list.length} คน`;
    const C = [['อันดับ', 'c', 8, 60], ['ชื่อลูกค้า', 't', 28, 200], ['เบอร์โทร', 'p', 15, 115]]
      .concat(ncOn ? [['ยอดจ่ายเงินสด/โอน' + (perOn ? ' ' + SPR.label(R.per) : ' สะสม') + ' (บาท)', 'n', 21, 165]] : [])
      .concat(isP ? [['แต้มคงเหลือ', 'i', 13, 100], ['ยอดซื้อสะสม (บาท)', 'n', 17, 130]] : perOn ? [['ยอดซื้อ ' + SPR.label(R.per) + ' (บาท)', 'n', 19, 150], ['ยอดซื้อสะสมทั้งหมด (บาท)', 'n', 19, 150]] : [['ยอดซื้อสะสม (บาท)', 'n', 18, 140]])
      .concat([[perOn ? 'มาซื้อในช่วงนี้ (ครั้ง)' : 'มาซื้อ (ครั้ง)', 'i', 14, 110]], isP ? [] : [['แต้มคงเหลือ', 'i', 12, 95]], [['ค้างชำระ (บาท)', 'n', 14, 110], ['รับรางวัลแล้ว', 'x', 12, 95], ['หมายเหตุ / ลายมือชื่อ', 't', 26, 190]]);
    const val = (c, h) => {
      switch (h) {
        case 'อันดับ': return R.rank[c.id]; case 'ชื่อลูกค้า': return c.name || ''; case 'เบอร์โทร': return c.phone || '';
        case 'แต้มคงเหลือ': return num(c.points); case 'ยอดซื้อสะสม (บาท)': case 'ยอดซื้อสะสมทั้งหมด (บาท)': return num(c.totalSpent);
        case 'ค้างชำระ (บาท)': return num(c.credit); case 'รับรางวัลแล้ว': case 'หมายเหตุ / ลายมือชื่อ': return '';
        default: return /^ยอดจ่ายเงินสด/.test(h) ? R.cs(c) : /^ยอดซื้อ /.test(h) ? R.ps(c) : /^มาซื้อในช่วง/.test(h) ? R.pv(c) : num(c.visits);
      }
    };
    const rows = R.list.map(c => C.map(([h]) => val(c, h)));
    const fname = (isP ? 'อันดับลูกค้า_แต้ม' : 'อันดับลูกค้า_ยอดซื้อ' + (ncOn ? '_ไม่รวมเชื่อ' : '') + (perOn ? '_' + SPR.label(R.per).replace(/[\s.–]+/g, '') : '_สะสม')) + '_' + todayISO();
    if (kind === 'xlsx') {
      try {
        const st = (k, r) => { const g = r <= 3 ? 'g' + r : ''; return g ? g + ({ n: 'n', i: 'i', c: 'c', x: 'c', p: 'c' }[k] || 't') : ({ c: 'rc', n: 'n', i: 'ic', x: 'd', p: 'd' }[k] || 't'); };
        const out = [[{ v: title, s: 'T' }], [{ v: sub, s: 'S' }], [], C.map(([h]) => ({ v: h, s: 'H' }))]
          .concat(rows.map((r, j) => r.map((v, i) => ({ v: C[i][1] === 'x' ? '☐' : v, s: st(C[i][1], R.rank[R.list[j].id]) }))));
        const L = XL.col(C.length - 1);
        XL.save(fname + '.xlsx', [{ name: isP ? 'อันดับแต้ม' : 'อันดับยอดซื้อ', rows: out, cols: C.map(x => x[2]), merges: ['A1:' + L + '1', 'A2:' + L + '2'], freeze: 4 }], { title });
        toast('ดาวน์โหลด Excel แล้ว — เปิดด้วย Excel หรืออัปโหลดเข้า Google Drive ได้');
      } catch (e) { toast(e.message, 1); }
      return;
    }
    if (navigator.onLine === false) return toast('ต้องต่อเน็ตก่อนสร้าง Google Sheets', 1);
    const w = window.open('', '_blank');
    try {
      busy(1, 'กำลังสร้าง Google Sheets…');
      const r = await api('exportSheet', { title, sub, sheet: isP ? 'อันดับแต้ม' : 'อันดับยอดซื้อ', head: C.map(x => x[0]), kinds: C.map(x => x[1]), widths: C.map(x => x[3]), rows, top: Math.max(0, ...R.list.filter(c => R.rank[c.id] <= 3).map((c, i) => i + 1)) });
      busy(0);
      if (w) { try { w.location.href = r.url; } catch (e) { } } 
      const g = $('#xgl', el); if (g) g.innerHTML = `✓ <a href="${esc(r.url)}" target="_blank" rel="noopener">เปิดไฟล์ Google Sheets</a> <span class="muted">(โฟลเดอร์ร้าน › ส่งออก)</span>`;
      toast('สร้าง Google Sheets แล้ว');
    } catch (e) { busy(0); try { w && w.close(); } catch (er) { } toast(/Unknown|ไม่รู้จัก/i.test(e.message) ? 'ต้องอัปเดต Apps Script (Code.gs) ก่อน' : e.message, 1); }
  };   // v2.7.38: ช่วงเดือนของ "ยอดซื้อสูงสุด"
  const pk = () => per === 'all' && noCr && sort === 'spent' ? 'all' : per;
  const loadPer = () => { if (pk() === 'all' && per === 'all' && !(noCr && sort === 'spent')) return; if (pbusy) return; const k = pk(); pbusy = true; perr = ''; SPR.get(k).then(m => { pbusy = false; if (k !== pk()) return loadPer(); pmap = m; pkey = k; if (el.isConnected && S.view === 'customers') draw(); }, e => { pbusy = false; perr = e.offline ? 'ออฟไลน์ — ดูยอดตามเดือนไม่ได้ ตอนนี้แสดงยอดสะสมทั้งหมด' : e.message; if (el.isConnected && S.view === 'customers') draw(); }); };
  if (!['recent', 'spent', 'points', 'credit'].includes(sort)) sort = 'recent';
  el.innerHTML = vhead('ฐานลูกค้า', `<button class="btn sm" id="nw">${I(IC.userplus, 18)} เพิ่ม</button>`, 'more').replace('class="vhead"', 'class="vhead cvh"') + `
    <div class="cstop"><div class="search grow"><svg class="s" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg><input autocomplete="off" class="in" id="q" placeholder="ค้นหาชื่อ / เบอร์โทร"></div><div id="perw" class="cvh"></div></div>
    <div class="chips cvh" style="margin-top:10px">${[['recent', 'มาล่าสุด'], ['credit', 'ค้างชำระ'], ['spent', 'ยอดซื้อสูงสุด'], ['points', 'แต้มมากสุด']].map(([k, n]) => `<button class="chip ${k === sort ? 'on' : ''}" data-s="${k}">${n}</button>`).join('')}</div>
    <style>body.kbopen .cvh{display:none!important}body.kbopen .cvl{max-height:var(--cvl,50vh);overflow:auto}</style>
    <div id="rkb" class="cvh"></div><div class="csum csum4 cvh" id="sm"></div><div id="perm" class="cvh"></div><div id="chd" class="cvh"></div><div class="cvl" id="cl"><div class="empty"><span class="spin dark"></span></div></div>`;
  const HUES = [350, 18, 38, 145, 172, 198, 222, 258, 285, 318];
  const hue = n => { let h = 0; for (const ch of String(n || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return HUES[h % HUES.length]; };
  const amt = v => money(v, num(v) % 1 ? 2 : 0);
  const phone = p => { const d = String(p || '').replace(/\D/g, ''); return d.length === 10 ? d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6) : d.length === 9 ? d.slice(0, 2) + '-' + d.slice(2, 5) + '-' + d.slice(5) : String(p || ''); };
  const rel = s => { if (!s) return ''; const d = String(s).slice(0, 10), n = Math.round((new Date(todayISO() + 'T12:00:00') - new Date(d + 'T12:00:00')) / 864e5), tm = String(s).length > 15 ? ' ' + String(s).slice(11, 16) + ' น.' : '';
    return n <= 0 ? 'วันนี้' + tm : n === 1 ? 'เมื่อวาน' + tm : n < 7 ? n + ' วันก่อน' : thDate(d); };
  const draw = () => {
    const all = S.customers || [], t = norm(q), cr = c => num(c.credit) + (typeof custPending === 'function' ? custPending(c.id) : 0);
    // ความเคลื่อนไหวล่าสุด = มาซื้อล่าสุด / บิลที่ยังรอส่ง / รับชำระ-ปรับยอดในเครื่อง / วันที่เพิ่มลูกค้า
    const last = {}, bump = (id, d) => { if (id && d && String(d) > (last[id] || '')) last[id] = String(d); };
    all.forEach(c => { bump(c.id, c.lastVisit); bump(c.id, c.createdAt); });
    try { (window.Sync ? Sync.box : []).forEach(o => bump(o.customerId, o.date)); } catch (e) { }
    try { Object.entries(LS.get('custTx', {})).forEach(([id, L]) => (L || []).slice(0, 3).forEach(x => bump(id, x.date))); } catch (e) { }
    const la = c => last[c.id] || '';
    let res = all.filter(c => !t || norm(c.name + c.phone).includes(t));
    if (sort === 'credit') res = res.filter(c => cr(c) > 0);
    const byRecent = (a, b) => la(b).localeCompare(la(a));
    // v2.7.38: ช่วงเวลา (ยอดซื้อช่วงนี้) ใช้ได้ทุกแท็บ · ตารางบนจอกว้าง / การ์ดย่อบนมือถือ
    const hasPer = per !== 'all', mOK = !!pmap && pkey === pk(), pOK = hasPer && mOK, ps = c => pOK ? (pmap[c.id] || {}).spent || 0 : 0, pv = c => pOK ? (pmap[c.id] || {}).visits || 0 : 0;
    // v2.7.42: ไม่รวมเงินเชื่อ → จัดอันดับจากยอดที่จ่ายเงินสด/โอน/สแกนจ่าย/สวัสดิการ (ในช่วงที่เลือก หรือสะสมทั้งหมด)
    const nc = sort === 'spent' && noCr, cOK = nc && mOK, cs = c => cOK ? (pmap[c.id] || {}).cash || 0 : 0, cvn = c => cOK ? (pmap[c.id] || {}).cv || 0 : 0;
    const spentKey = c => nc ? cs(c) : pOK ? ps(c) : num(c.totalSpent);
    if (sort === 'spent' && (nc ? cOK : pOK)) res = res.filter(c => spentKey(c) > 0);
    // v2.7.42: เลขอันดับ (ยอดซื้อ/แต้ม) — นับจากรายชื่อทั้งหมด ไม่ใช่ผลค้นหา · ค่าเท่ากัน = อันดับเท่ากัน
    const ranked = sort === 'spent' || sort === 'points', rkv = c => sort === 'points' ? num(c.points) : spentKey(c);
    const rkList = ranked ? all.filter(c => rkv(c) > 0).sort((a, b) => rkv(b) - rkv(a) || String(a.name).localeCompare(String(b.name), 'th')) : [];
    const rank = {}; rkList.forEach((c, i) => { rank[c.id] = i && rkv(c) === rkv(rkList[i - 1]) ? rank[rkList[i - 1].id] : i + 1; });
    lastRank = { list: nc && !cOK ? [] : rkList, rank, sort, per, pOK, ps, pv, nc, cs, cvn };
    const rb = c => ranked && rank[c.id] ? `<span class="crk${rank[c.id] <= 3 ? ' r' + rank[c.id] : ''}">${rank[c.id]}</span>` : '';
    res.sort((a, b) => sort === 'spent' ? spentKey(b) - spentKey(a) || num(b.totalSpent) - num(a.totalSpent) : sort === 'points' ? num(b.points) - num(a.points) : sort === 'credit' && csort === 'amount' ? cr(b) - cr(a) : byRecent(a, b));
    const debtors = all.filter(c => cr(c) > 0), dsum = debtors.reduce((s2, c) => s2 + cr(c), 0);
    const buyers = nc ? (cOK ? all.filter(c => cs(c) > 0) : []) : pOK ? all.filter(c => ps(c) > 0) : [], psum = nc ? buyers.reduce((x, c) => x + cs(c), 0) : pOK ? buyers.reduce((x, c) => x + ps(c), 0) : all.reduce((x, c) => x + num(c.totalSpent), 0);
    const sOK = nc ? cOK : !hasPer || pOK;
    $('#sm', el).innerHTML = `<div class="stat center"><div class="k">${nc ? 'เงินสด/โอน' + (hasPer ? 'ช่วงนี้' : 'สะสม') : hasPer ? 'ยอดซื้อช่วงนี้' : 'ซื้อสะสมรวม'}</div><div class="v cgv">${!sOK ? (perr ? '-' : '<span class="spin dark"></span>') : baht(psum)}</div>${sOK && (nc || pOK) ? `<div class="tiny muted">${buyers.length} คนซื้อ</div>` : ''}</div>
      <div class="stat center"><div class="k">จำนวนลูกค้า</div><div class="v">${all.length.toLocaleString()} <small>คน</small></div></div>
      <div class="stat center cs-debt" data-go="credit" style="cursor:pointer"><div class="k">ค้างชำระรวม</div><div class="v">${baht(dsum)}</div><div class="tiny">${debtors.length} คน</div></div>
      <div class="stat center"><div class="k">แต้มคงค้าง</div><div class="v">${all.reduce((s2, c) => s2 + num(c.points), 0).toLocaleString()}</div></div>`;
    // ช่องเลือกช่วงเวลา: จอกว้าง → ข้างช่องค้นหา · มือถือ → ใต้การ์ดสรุป
    const wide = el.clientWidth >= 700, pb = $('#perb', el) || (() => { const d = document.createElement('div'); d.id = 'perb'; d.className = 'row wrap cperb'; SPR.ui(d, per, v => { per = v; pmap = null; perr = ''; draw(); loadPer(); }); return d; })();
    const slot = $(wide ? '#perw' : '#perm', el); if (pb.parentNode !== slot) slot.appendChild(pb);
    if ((hasPer || nc) && !mOK && !perr) loadPer();
    $('#chd', el).innerHTML = (hasPer && perr ? `<div class="small" style="color:var(--red);margin:0 2px 8px">${esc(perr)}</div>` : '') + (sort === 'credit' ? `<div class="row" style="gap:8px;margin:0 2px 8px;align-items:center"><div class="grow small">ค้างชำระ <b>${res.length}</b> คน · รวม <b class="cdred">${baht(res.reduce((s2, c) => s2 + cr(c), 0))}</b></div>
      <div class="seg" id="csg" style="min-height:0;padding:2px">${[['amount', 'ค้างมากสุด'], ['recent', 'ล่าสุดก่อน']].map(([k, n]) => `<button data-c="${k}" class="${csort === k ? 'on' : ''}" style="min-height:30px;padding:0 12px;white-space:nowrap">${n}</button>`).join('')}</div></div>` : '')
      + (sort === 'spent' ? `<div class="row wrap" style="gap:8px;margin:0 2px 8px;align-items:center"><span class="small" style="font-weight:600">นับยอด</span><div class="seg" id="ncs" style="min-height:0;padding:2px">${[[0, 'รวมเงินเชื่อ'], [1, 'ไม่รวมเงินเชื่อ (จ่ายเงินสด/โอน)']].map(([k, n]) => `<button data-n="${k}" class="${+noCr === k ? 'on' : ''}" style="min-height:30px;padding:0 12px;white-space:nowrap">${n}</button>`).join('')}</div>${nc && !cOK && !perr ? '<span class="small muted">⟳ กำลังคำนวณ…</span>' : ''}</div>` : '')
      + (ranked && (sort === 'points' || (nc ? cOK : !hasPer || pOK)) ? `<div class="row wrap cexp" style="gap:8px;margin:0 2px 10px;align-items:center"><div class="grow small">อันดับ${sort === 'points' ? 'แต้ม' : nc ? 'ยอดเงินสด/โอน' : 'ยอดซื้อ'} <b>${rkList.length}</b> คน${sort === 'spent' && hasPer ? ' · ' + esc(SPR.label(per, 1)) : ''} · ส่งออกไว้เช็คแจกของรางวัล</div>
        <button class="btn sm ghost" id="xxl" style="white-space:nowrap">${I(IC.file, 16)} Excel</button>${S.apiUrl ? `<button class="btn sm ghost" id="xgs" style="white-space:nowrap">${I(IC.file, 16)} Google Sheets</button>` : ''}<span id="xgl" class="small"></span></div>` : '');
    $$('#csg [data-c]', el).forEach(b => b.onclick = () => { csort = b.dataset.c; draw(); toTop(); });
    $$('#ncs [data-n]', el).forEach(b => b.onclick = () => { noCr = b.dataset.n === '1'; LS.set('custNoCr', noCr); pmap = null; perr = ''; draw(); loadPer(); toTop(); });
    if ($('#xxl', el)) $('#xxl', el).onclick = () => rankExport('xlsx', el);
    if ($('#xgs', el)) $('#xgs', el).onclick = () => rankExport('gs', el);
    const sub = c => { const l = la(c); return (sort === 'recent' || sort === 'credit') && l ? `<div class="m cl2">🕒 ${rel(l)}</div>` : ''; };
    const av = c => `<div class="av cav" style="--h:${hue(c.name)}">${esc(Array.from(c.name || '?')[0])}</div>`;
    const dv = d => d > 0 ? `<b class="cr2">${baht(d)}</b>` : `<b class="c0">฿0</b>`;
    const pvv = c => pOK ? ps(c) ? `<b class="cg">${baht(ps(c))}</b>` : `<b class="c0">-</b>` : `<b class="c0">${perr ? '-' : '…'}</b>`;
    const cvv = c => cOK ? cs(c) ? `<b class="cg">${baht(cs(c))}</b>` : `<b class="c0">-</b>` : `<b class="c0">${perr ? '-' : '…'}</b>`;
    let rows;
    if (wide) {
      const cols = [['', ranked ? 'อันดับ · ลูกค้า' : 'ลูกค้า', 'recent']].concat(nc ? [['c', hasPer ? 'เงินสด/โอน ช่วงนี้' : 'เงินสด/โอน สะสม', 'spent']] : [], hasPer ? [['p', 'ยอดซื้อช่วงนี้', 'spent']] : [], [['s', 'ยอดซื้อสะสม', 'spent'], ['d', 'ค้างชำระ', 'credit'], ['t', 'แต้ม', 'points']]);
      const on = k => k === sort && (k !== 'spent' || true);
      rows = `<div class="ctbl" style="--nc:${cols.length - 1}"><div class="cth">${cols.map(([k, n, sk]) => `<span data-s="${sk}" class="${on(sk) && (sk !== 'spent' || (nc ? k === 'c' : (k === 'p') === pOK)) ? 'on' : ''}">${n}</span>`).join('')}</div>` +
        res.slice(0, 300).map(c => { const d = cr(c); return `<div class="ctr cit${d > 0 ? ' debt' : ''}" data-id="${esc(c.id)}"><div class="ctn">${rb(c)}${av(c)}<div style="min-width:0"><div class="t">${esc(c.name)}</div>${sub(c)}</div></div>${nc ? cvv(c) : ''}${hasPer ? pvv(c) : ''}<b class="cg">${baht(c.totalSpent)}</b>${dv(d)}<b>${num(c.points).toLocaleString()}</b></div>`; }).join('') + '</div>';
    } else {
      rows = res.slice(0, 200).map(c => {
        const d = cr(c), cell = (k, n, v) => `<div><small>${n}</small>${v}</div>`;
        const cells = { s: cell('s', 'ยอดซื้อสะสม', `<b class="cg">${baht(c.totalSpent)}</b>`), d: cell('d', 'ค้างชำระ', dv(d)), t: cell('t', 'แต้ม', `<b>${num(c.points).toLocaleString()}</b>`), v: cell('v', pOK ? 'มาในช่วงนี้' : 'มาซื้อ', `<b>${pOK ? pv(c) : num(c.visits)} ครั้ง</b>`) };
        let hero, keys;
        if (sort === 'credit') { hero = `<small>ค้างชำระ</small>${dv(d)}`; keys = ['s', 'v', 't']; }
        else if (sort === 'points') { hero = `<small>แต้ม</small><b>${num(c.points).toLocaleString()}</b>`; keys = ['s', 'd', 'v']; }
        else if (nc) { hero = `<small>เงินสด/โอน${hasPer ? 'ช่วงนี้' : 'สะสม'}</small>${cvv(c)}`; keys = ['s', 'd', 't']; if (hasPer) cells.s = cell('p', 'ยอดซื้อช่วงนี้', pvv(c)); }
        else if (hasPer) { hero = `<small>ยอดซื้อช่วงนี้</small>${pvv(c)}`; keys = ['s', 'd', 't']; }
        else { hero = `<small>ยอดซื้อสะสม</small><b class="cg">${baht(c.totalSpent)}</b>`; keys = ['v', 'd', 't']; }
        return `<div class="item ccd cit${d > 0 ? ' debt' : ''}" data-id="${esc(c.id)}"><div class="cc1">${rb(c)}${av(c)}<div class="grow" style="min-width:0"><div class="t">${esc(c.name)}</div>${sub(c)}</div><div class="cch">${hero}</div></div><div class="cc2">${keys.map(k => cells[k]).join('')}</div></div>`;
      }).join('');
      rows = rows ? `<div class="list">${rows}</div>` : '';
    }
    const lim = wide ? 300 : 200;
    $('#cl', el).innerHTML = rows + (res.length > lim ? `<div class="small muted center" style="padding:10px">แสดง ${lim} จาก ${res.length} คน — พิมพ์ค้นหาเพื่อดูคนอื่น</div>` : '') || `<div class="list"><div class="empty">${sort === 'credit' && !t ? '✓ ไม่มีลูกค้าค้างชำระ' : sort === 'spent' && pOK && !t ? 'ไม่มีลูกค้าสมาชิกซื้อในช่วงนี้' : 'ไม่พบลูกค้า'}</div></div>`;
    $$('#cl [data-id]', el).forEach(x => x.onclick = () => customerDetail(all.find(c => c.id === x.dataset.id)));
    $$('#cl .cth [data-s]', el).forEach(x => x.onclick = () => setSort(x.dataset.s));
    $('#rkb', el).innerHTML = sort === 'spent' || sort === 'points' ? `<button class="btn block rkbtn" onclick="go('rank','${sort}')">🏆 ทำภาพอันดับลูกค้า${sort === 'spent' ? 'ยอดซื้อสูงสุด' : 'แต้มสูงสุด'}</button>` : '';
  };
  // เปลี่ยนการเรียง → เลื่อนกลับขึ้นไปให้เห็นอันดับแรกทันที
  const toTop = () => { const c = $('#cl', el); if (c && c.getBoundingClientRect().top < 60) { try { $('.chips', el).scrollIntoView({ block: 'start' }); } catch (e) { } } };
  const setSort = k => { sort = k; if (k === 'credit') csort = 'amount'; LS.set('custSort', k); $$('.chips [data-s]', el).forEach(x => x.classList.toggle('on', x.dataset.s === k)); draw(); toTop(); };
  $('#q', el).oninput = e => { q = e.target.value; draw(); };
  // v2.7.36: แท็บเล็ต/มือถือ แป้นพิมพ์เปิด → ซ่อนการ์ดสรุป/ปุ่มอันดับ แล้วเลื่อนช่องค้นหาขึ้นบนสุด ผลค้นหาไม่ถูกแป้นบัง
  const unx = () => document.removeEventListener('mm:kb', kbh);
  const fitL = () => { const cl = $('#cl', el); if (!cl) return; const kh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--kbh')) || innerHeight; cl.style.setProperty('--cvl', Math.max(120, kh - cl.getBoundingClientRect().top - 8) + 'px'); };
  const kbh = () => { if (!el.isConnected || S.view !== 'customers') return unx(); if (document.body.classList.contains('kbopen') && document.activeElement === $('#q', el)) setTimeout(() => { try { $('.search', el).scrollIntoView({ block: 'start' }); } catch (e) { } fitL(); }, 60); };
  document.addEventListener('mm:kb', kbh);
  $$('.chips [data-s]', el).forEach(b => b.onclick = () => setSort(b.dataset.s));
  $('#sm', el).onclick = e => { if (e.target.closest('[data-go="credit"]')) setSort('credit'); };
  let wasW = null; const rz = () => { if (!el.isConnected || S.view !== 'customers') return removeEventListener('resize', rz); const w = el.clientWidth >= 700; if (wasW !== null && w !== wasW) draw(); wasW = w; }; addEventListener('resize', rz); rz();
  $('#nw', el).onclick = () => customerForm(null, () => draw());
  // แสดงจากข้อมูลในเครื่องทันที → อัปเดตจาก Google เบื้องหลัง แล้ววาดใหม่ให้เอง
  if (!S.customers) S.customers = LS.get('customers', null);
  if (S.customers) draw();
  const h = () => { if (!el.isConnected || S.view !== 'customers') return document.removeEventListener('mm:customers', h); draw(); }; document.addEventListener('mm:customers', h);
  loadCustomers(!S.customers).then(() => { if (el.isConnected) draw(); });
};
const CTX_T = { order_link: 'ซื้อ · เพิ่มสมาชิกย้อนหลัง', merge: 'รวมรายชื่อ', credit_sale: 'ซื้อเงินเชื่อ', credit_pay: 'ชำระหนี้', credit_pay_void: 'ยกเลิกการชำระหนี้ (คืนเงินบิล)', credit_refund: 'คืนเงิน (เชื่อ)', credit_adjust: 'ปรับยอดค้างชำระ', points_adjust: 'ปรับแต้ม' };
// v2.7.34 รวมลูกค้า 2 รายชื่อ (คนเดียวกัน) — เจ้าของ · ทำที่ Google ครั้งเดียว (ต้องมีเน็ต) · ไม่มีงานเพิ่มตอนขาย
function customerMerge(a, done) {
  pickCustomer(b => {
    if (!b) return; if (b.id === a.id) return toast('เลือกรายชื่ออื่นที่จะรวมเข้ามา', 1);
    let keep = a, from = b;
    const card = (c, tag, cls) => `<div class="card mgc ${cls}" style="margin:0"><div class="tiny" style="font-weight:700;color:${cls === 'k' ? 'var(--green)' : 'var(--red)'}">${tag}</div><b style="font-size:17px">${esc(c.name)}</b><div class="small muted">${esc(c.phone || 'ไม่มีเบอร์')}</div>
      <div class="kv small"><span>แต้ม</span><b>${num(c.points)}</b></div><div class="kv small"><span>ยอดค้าง</span><b>${money(num(c.credit))}</b></div><div class="kv small"><span>ซื้อสะสม</span><b>${money(num(c.totalSpent))}</b></div><div class="kv small"><span>มาซื้อ</span><b>${num(c.visits)} ครั้ง</b></div></div>`;
    const ov = sheet('🔗 รวมรายชื่อลูกค้า', '<div id="mgb"></div>', `<button class="btn ghost grow" id="no">ยกเลิก</button><button class="btn green grow" id="ok">✔ รวมรายชื่อ</button>`);
    const draw = () => {
      $('#mgb', ov).innerHTML = `<p class="small muted" style="margin-top:0">คนเดียวกันแต่มี 2 รายชื่อ → รวมแต้ม ยอดค้างเชื่อ ยอดซื้อสะสม จำนวนครั้ง บิลเก่า ประวัติ และสัญญาผ่อน เข้ารายชื่อที่เก็บไว้ แล้วลบอีกรายชื่อ</p>
        <div style="display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center">${card(keep, '✓ เก็บรายชื่อนี้', 'k')}<button class="btn ghost" id="sw" title="สลับ">⇄</button>${card(from, '✕ รวมเข้ามาแล้วลบ', 'f')}</div>
        <div class="alert green small" style="margin-top:10px">หลังรวม: <b>${esc(keep.name)}</b> · แต้ม <b>${num(keep.points) + num(from.points)}</b> · ยอดค้าง <b>${money(num(keep.credit) + num(from.credit))}</b> · ซื้อสะสม <b>${money(num(keep.totalSpent) + num(from.totalSpent))}</b></div>
        <div class="tiny muted">ย้อนกลับไม่ได้ · ใช้เน็ต ทำครั้งเดียวที่ Google (บิลเยอะอาจใช้เวลาครู่หนึ่ง) · การขายตามปกติไม่ช้าลง</div>`;
      $('#sw', ov).onclick = () => { [keep, from] = [from, keep]; draw(); };
    };
    draw();
    $('#no', ov).onclick = () => ov.remove();
    $('#ok', ov).onclick = async () => {
      if (POS.t.customer && POS.t.customer.id === from.id) return toast(`${from.name} อยู่ในบิลที่กำลังขาย — ชำระหรือล้างบิลก่อน`, 1);
      const pendBill = ((window.Sync && Sync.box) || []).some(o => o.customerId === from.id || o.customerId === keep.id);
      if (pendBill) return toast('มีบิลของลูกค้านี้ยังรอส่ง — กด 📤 ส่งบิลค้างก่อน แล้วค่อยรวม', 1);
      if (S.apiUrl && !navigator.onLine) return toast('ต้องต่อเน็ตก่อนรวมรายชื่อ', 1);
      try {
        busy(1, 'กำลังรวมรายชื่อ...');
        if (CustQ.list.length) await CustQ.flush();
        if (CustQ.list.length) throw new Error('ยังมีข้อมูลลูกค้ารอส่ง — ลองใหม่อีกครั้ง');
        const r = await api('customerMerge', { keepId: keep.id, fromId: from.id });
        const nk = { ...keep, ...(r.customer || {}) };
        S.customers = (S.customers || []).filter(x => x.id !== from.id).map(x => x.id === keep.id ? nk : x); LS.set('customers', S.customers);
        const m = LS.get('custTx', {}); delete m[from.id]; delete m[keep.id]; LS.set('custTx', m);
        ['dayOrders', 'recentOrders'].forEach(k => { const L = LS.get(k, null); if (Array.isArray(L) && L.some(o => o && o.customerId === from.id)) LS.set(k, L.map(o => o && o.customerId === from.id ? { ...o, customerId: keep.id, customerName: keep.name } : o)); });
        // บิลที่เก็บในเครื่อง (รายงาน/ใบเสร็จ) ย้ายชื่อตาม — ทำเบื้องหลังครั้งเดียว
        if (window.OStore && OStore.allowed()) setTimeout(() => OStore.tx('o', 'readwrite', st => { const q = st.openCursor(); q.onsuccess = () => { const c = q.result; if (!c) return; const v = c.value; if (v && v.customerId === from.id) c.update({ ...v, customerId: keep.id, customerName: keep.name }); c.continue(); }; }).catch(() => { }), 300);
        busy(0); ov.remove(); document.dispatchEvent(new Event('mm:customers'));
        toast(`รวม ${from.name} เข้า ${keep.name} แล้ว · ย้าย ${r.orders || 0} บิล`);
        done && done(nk);
      } catch (e) {
        busy(0);
        // v2.7.42: หมดเวลารอ แต่ Google อาจรวมเสร็จแล้ว → ตรวจรายชื่อจริงก่อน ไม่ให้กดซ้ำจนรวมซ้อน
        if (e.offline && navigator.onLine !== false) {
          toast('Google ตอบช้า — กำลังตรวจว่ารวมเสร็จหรือยัง…');
          setTimeout(async () => { try { await loadCustomers(true); } catch (er) { } const gone = !(S.customers || []).some(x => x.id === from.id);
            document.dispatchEvent(new Event('mm:customers'));
            toast(gone ? `รวม ${from.name} เข้า ${keep.name} แล้ว` : 'ยังไม่ได้รวม — ลองใหม่อีกครั้ง', !gone);
            if (gone) { ov.remove(); done && done((S.customers || []).find(x => x.id === keep.id) || keep); } }, 8000);
          return;
        }
        toast(/Unknown|ไม่รู้จัก/i.test(e.message) ? 'ต้องอัปเดต Apps Script (Logic.gs/Code.gs) ก่อน จึงรวมรายชื่อได้' : e.message, 1);
      }
    };
  });
}
function customerDetail(c0) {
  const id = c0.id, own = isOwner();
  const cur = () => (S.customers || []).find(x => x.id === id) || c0;
  const ov = sheet(esc(c0.name), `<div id="cdb"></div><div id="cinst"></div><div class="card"><h3>ความเคลื่อนไหว <span id="txs" class="tiny muted" style="font-weight:400"></span></h3><div id="tx"></div></div>`,
    `<button class="btn ghost grow" id="ed">${I(IC.edit, 16)} แก้ไข</button><button class="btn ghost grow" id="pt">± แต้ม</button>${own ? '<button class="btn ghost grow" id="cr">± ยอดค้าง</button>' : ''}${own ? '<button class="btn ghost grow" id="mg" title="รวมกับรายชื่ออื่น (คนเดียวกัน 2 ชื่อ)">🔗 รวม</button>' : ''}<span id="pyw" style="display:contents"></span>${own ? `<button class="btn ghost" id="rm" title="ลบลูกค้า" style="color:var(--red)">${I(IC.trash, 18)}</button>` : ''}`);
  $('.sheet', ov).classList.add('cdx');
  ov.dataset.re = 'cu:' + id;   // v2.7.12: ย้อนกลับมาเปิดหน้ารายละเอียดลูกค้านี้ได้
  const pend = () => typeof custPending === 'function' ? custPending(id) : 0;
  const paint = () => {
    if (!ov.isConnected) return document.removeEventListener('mm:customers', paint);
    const c = cur(), pd = pend(), credit = Math.round((num(c.credit) + pd) * 100) / 100;
    $('#cdb', ov).innerHTML = `<div class="grid2" style="margin-bottom:10px"><div class="stat"><div class="k">ยอดซื้อสะสม</div><div class="v" style="color:var(--green)">${baht(c.totalSpent)}</div><div class="tiny muted">${num(c.visits)} ครั้ง</div></div><div class="stat"><div class="k">แต้มสะสม</div><div class="v">${num(c.points)}</div></div>
     <div class="stat"><div class="k">ยอดค้างชำระ (เชื่อ)</div><div class="v" style="color:${credit > 0 ? 'var(--red)' : 'inherit'};${credit > 0 ? 'font-size:30px;font-weight:800' : ''}">${baht(credit)}</div>${pd ? `<div class="tiny muted">รวมบิลที่รอส่ง ${money(pd)}</div>` : ''}${num(c.creditLimit) ? `<div class="tiny muted">วงเงิน ${money(c.creditLimit)}</div>` : ''}</div><div class="stat"><div class="k">เบอร์โทร</div><div class="v" style="font-size:16px">${esc(c.phone || '-')}</div></div></div>
     ${c.note ? `<div class="small muted" style="margin-bottom:8px">${esc(c.note)}</div>` : ''}`;
    $('#pyw', ov).innerHTML = can('credit') && credit > 0 ? '<button class="btn grow green" id="py">รับชำระหนี้</button>' : '';
    const py = $('#py', ov); if (py) py.onclick = () => keypad('รับชำระหนี้ — ค้าง ' + money(credit), credit, v => {
      v = Math.min(credit, num(v)); if (v <= 0) return;
      const left = Math.round((num(cur().credit) - v) * 100) / 100;
      custLocal(id, { credit: String(left) }); custTxLocal(id, { type: 'credit_pay', amount: String(-v), note: '' });
      CustQ.push('customerPay', { id, amount: v }); toast('รับชำระแล้ว · คงค้าง ' + money(left + pend())); drawTx();
      RP.printOrder({ id: 'PAY-' + Date.now().toString().slice(-6), date: LocalDB.now(), title: 'ใบรับชำระหนี้', cashierName: S.user.name, customerName: cur().name, customerId: id, items: [{ name: 'รับชำระหนี้เงินเชื่อ', qty: 1, price: v }], subtotal: v, discount: 0, total: v, payments: [{ type: 'cash', amount: v }], creditBalance: left + pend() }).catch(() => { });
    }, { min: 0 });
    const h2 = $('.sh h3', ov); if (h2 && h2.textContent !== c.name) h2.textContent = c.name;
  };
  let locO = null, loading = false;
  const drawTx = () => {
    if (!ov.isConnected) return;
    let tx = (LS.get('custTx', {})[id] || []);
    // v2.7.38: บิลซื้อเงินสด/โอน ที่ยังรอส่ง (ในเครื่อง) ก็แสดงด้วย
    // v2.7.41: + บิลจากข้อมูลยอดขายในเครื่อง (เครื่องที่ดูรายงานได้ เก็บบิล 13 เดือน) → เห็นประวัติทันทีไม่ต้องรอ Google
    const refs = new Set(tx.map(t => t.ref).filter(Boolean)), J = (v, d) => { try { return typeof v === 'string' ? (v ? JSON.parse(v) : d) : (v || d); } catch (e) { return d; } };
    const mk = (o, pend) => ({ id: 'o:' + o.id, date: o.date, type: o.status === 'refund' ? 'buy_refund' : 'buy', total: o.total, pay: J(o.payments, []).filter(p => num(p.amount)).map(p => p.type).join(',') || o.payType, points: o.pointsEarned, used: o.pointsUsed, ref: o.id, st: o.status || '', _local: pend ? 1 : 0 });
    const loc = ((window.Sync && Sync.box) || []).filter(o => o.customerId === id && !refs.has(o.id) && !(J(o.payments, []).some(p => p.type === 'credit' && num(p.amount)))).map(o => mk(o, 1));
    loc.forEach(t => refs.add(t.ref));
    const os = (locO || []).filter(o => !refs.has(o.id)).slice(0, 60).map(o => mk(o));
    tx = loc.concat(os, tx).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const oref = t => t.ref && !/^Q/.test(t.ref) && !/^PAY-/.test(t.ref) ? t.ref : '';
    const PN = window.PAYN || { cash: 'เงินสด', transfer: 'โอน/สแกนจ่าย', welfare: 'บัตรสวัสดิการ', credit: 'เงินเชื่อ' };
    // v2.7.40: สีเหมือนหน้าใบเสร็จ — เงินสด/โอน/สแกนจ่าย/สวัสดิการ สีเขียว · เงินเชื่อ สีแดง
    const hasCr = t => String(t.pay || '').split(',').includes('credit');
    const lab = t => t.type === 'buy' ? 'ซื้อ' + (t.pay ? ' · ' + [...new Set(String(t.pay).split(','))].map(k => `<span class="${k === 'credit' ? 'rpc' : 'rpg'}">${esc(PN[k] || k)}</span>`).join(' + ') : '') + (t.st === 'refunded' ? ' <span class="tag gray" style="font-size:10px">คืนแล้ว</span>' : '')
      : t.type === 'buy_refund' ? 'คืนสินค้า' : (CTX_T[t.type] || t.type);
    const pts = t => (num(t.points) ? ` · +${num(t.points)} แต้ม` : '') + (num(t.used) ? ` · ใช้ ${num(t.used)} แต้ม` : '');
    const val = t => t.type === 'buy' || t.type === 'buy_refund' ? `<b style="color:${t.type === 'buy_refund' || t.st === 'refunded' ? 'var(--ink3)' : hasCr(t) ? 'var(--red)' : 'var(--green)'}">${money(t.total)}` : `<b style="${num(t.amount) > 0 ? 'color:var(--red)' : num(t.amount) < 0 ? 'color:var(--green)' : ''}">${t.amount ? money(t.amount) : (num(t.points) > 0 ? '+' : '') + t.points + ' แต้ม'}`;
    $('#tx', ov).innerHTML = tx.length ? tx.slice(0, 60).map(t => `<div class="kv ctx${oref(t) ? ' go' : ''}" ${oref(t) ? `data-o="${esc(t.ref)}" data-d="${esc(t.date)}"` : ''}><span>${lab(t)}${t._local ? ' <span class="tag gray" style="font-size:10px">รอส่ง</span>' : ''}<div class="tiny muted">${esc(String(t.date).replace('T', ' ').slice(0, 16))} ${/^Q/.test(t.ref || '') ? '' : esc(t.ref || '')} ${esc(t.note || '')}${t.type === 'buy' ? pts(t) : ''}</div></span>${val(t)}${oref(t) ? ' <span class="muted" style="font-weight:400">›</span>' : ''}</b></div>`).join('') : `<div class="muted small">${loading ? '<span class="spin dark"></span> กำลังโหลดประวัติ…' : 'ยังไม่มีประวัติ'}</div>`;
  };
  // แตะรายการที่มาจากบิล → เปิดใบเสร็จดูว่าซื้ออะไร
  $('#tx', ov).onclick = e => { const r = e.target.closest('[data-o]'); if (r) openOrderById(r.dataset.o, r.dataset.d); };
  paint(); drawTx(); document.addEventListener('mm:customers', paint);
  // ประวัติ: แสดงที่เก็บไว้ในเครื่องก่อน (ประวัติที่เคยโหลด + บิลในเครื่อง) แล้วดึงเฉพาะของลูกค้าคนนี้เบื้องหลัง
  if (window.OStore && OStore.allowed()) OStore.byCustomer(id).then(L => { locO = L; if (ov.isConnected) drawTx(); }).catch(() => { });
  $('#txs', ov).textContent = '⟳ กำลังอัปเดต';
  const pullTx = () => { loading = true; drawTx(); return api('customerTx', { id, limit: 60 }).then(r => {
    // เก็บไว้ในเครื่อง (สูงสุด 80 คนล่าสุดที่เปิดดู) ครั้งหน้าเปิดแล้วเห็นทันที
    const m = LS.get('custTx', {}), loc = CustQ.list.length ? (m[id] || []).filter(t => t._local) : []; delete m[id]; m[id] = loc.concat(r.rows || []);
    const ks = Object.keys(m); if (ks.length > 80) ks.slice(0, ks.length - 80).forEach(k => delete m[k]);
    LS.set('custTx', m); loading = false;
    if (ov.isConnected) { drawTx(); $('#txs', ov).textContent = ''; }
  }).catch(e => { loading = false; if (!ov.isConnected) return; drawTx();
    const t = $('#txs', ov); t.innerHTML = (navigator.onLine === false ? '(ออฟไลน์ — แสดงข้อมูลในเครื่อง)' : e.offline ? '(Google ตอบช้า — แสดงข้อมูลในเครื่อง)' : '(โหลดไม่สำเร็จ)') + ' <a href="#" style="color:var(--blue,#1565C0)">ลองใหม่</a>';
    $('a', t).onclick = ev => { ev.preventDefault(); t.textContent = '⟳ กำลังอัปเดต'; pullTx(); }; }); };
  (CustQ.list.length ? CustQ.flush() : Promise.resolve()).then(pullTx);
  const qh = () => { if (!ov.isConnected) return document.removeEventListener('mm:custq', qh); if (!CustQ.list.length) pullTx(); }; document.addEventListener('mm:custq', qh);
  if (window.Inst) Inst.list().then(L => { const mine = L.filter(p => p.customerId === id && p.status === 'active'), b = $('#cinst', ov); if (!b || !mine.length) return;
    b.innerHTML = `<div class="card"><div class="row"><h3 class="grow">📆 สัญญาผ่อน ${mine.length} สัญญา</h3><button class="btn ghost sm" id="ci">ดูทั้งหมด</button></div>${mine.map(p => instRow(p, false)).join('')}</div>`;
    $('#ci', b).onclick = () => { ov.remove(); IV.cust = id; IV.f = ''; go('inst'); };
    $$('[data-iv]', b).forEach(r => r.onclick = () => instDetail(mine.find(p => p.id === r.dataset.iv))); }).catch(() => { });
  $('#ed', ov).onclick = () => customerForm(cur(), () => paint());
  $('#pt', ov).onclick = () => {
    const o2 = sheet('ปรับแต้ม', `<div class="seg" id="sg"><button data-s="1" class="on">เพิ่มแต้ม</button><button data-s="-1">หักแต้ม</button></div><input autocomplete="off" class="in" id="pv" type="number" inputmode="numeric" style="margin-top:10px;font-size:22px" placeholder="จำนวนแต้ม"><input autocomplete="off" class="in" id="pn" style="margin-top:8px" placeholder="เหตุผล (เช่น แลกของรางวัล)">`, '<button class="btn block" id="ok">บันทึก</button>');
    let sg = 1; $$('#sg button', o2).forEach(b => b.onclick = () => { sg = +b.dataset.s; $$('#sg button', o2).forEach(x => x.classList.toggle('on', x === b)); });
    $('#ok', o2).onclick = () => {
      const v = Math.floor(num($('#pv', o2).value)); if (!v) return toast('ใส่จำนวนแต้ม', 1);
      const note = $('#pn', o2).value || 'ปรับโดย ' + S.user.name, pts = Math.max(0, num(cur().points) + sg * v);
      custLocal(id, { points: String(pts) }); custTxLocal(id, { type: 'points_adjust', points: String(sg * v), note });
      CustQ.push('adjustPoints', { id, points: sg * v, note }); o2.remove(); toast('แต้มคงเหลือ ' + pts); drawTx();
    };
  };
  const crb = $('#cr', ov); if (crb) crb.onclick = () => {
    const now = num(cur().credit);
    const o2 = sheet('ปรับยอดค้างชำระ', `<div class="small muted" style="margin-bottom:8px">ยอดค้างตอนนี้ <b>${money(now)}</b>${pend() ? ` (ไม่รวมบิลที่รอส่ง ${money(pend())})` : ''} · ใช้ยกหนี้เก่าจากสมุดมาใส่ แก้ยอดที่ผิด หรือยกหนี้ให้ลูกค้า — ระบบบันทึกส่วนต่างในประวัติ</div>
      <div class="seg" id="cm"><button data-m="set" class="on">ตั้งยอดใหม่</button><button data-m="add">เพิ่มหนี้</button><button data-m="sub">ลดหนี้</button></div>
      <input autocomplete="off" class="in" id="cv" type="number" inputmode="decimal" step="any" style="margin-top:10px;font-size:22px" value="${now}">
      <div class="small" id="cpv" style="margin:6px 2px;font-weight:600"></div>
      <input autocomplete="off" class="in" id="cn" placeholder="เหตุผล (เช่น ยกยอดจากสมุดหนี้ / ยกหนี้ให้)">`, '<button class="btn block" id="ok">บันทึก</button>');
    let m = 'set'; const nv = () => { const v = num($('#cv', o2).value); return Math.max(0, Math.round((m === 'set' ? v : m === 'add' ? now + v : now - v) * 100) / 100); };
    const pv = () => { const d = nv() - now; $('#cpv', o2).textContent = `ยอดค้างใหม่ ${money(nv())} (${d >= 0 ? '+' : ''}${money(d)})`; };
    $$('#cm button', o2).forEach(b => b.onclick = () => { m = b.dataset.m; $$('#cm button', o2).forEach(x => x.classList.toggle('on', x === b)); $('#cv', o2).value = m === 'set' ? now : ''; pv(); if (!touchUI()) $('#cv', o2).focus(); });
    $('#cv', o2).oninput = pv; pv();
    $('#ok', o2).onclick = () => {
      const v = nv(), d = Math.round((v - now) * 100) / 100; if (!d) return o2.remove();
      const note = $('#cn', o2).value.trim() || 'ปรับโดย ' + S.user.name;
      custLocal(id, { credit: String(v) }); custTxLocal(id, { type: 'credit_adjust', amount: String(d), note });
      CustQ.push('adjustCredit', { id, credit: v, note }); o2.remove(); toast('ยอดค้างชำระ ' + money(v)); drawTx();
    };
  };
  const mgb = $('#mg', ov); if (mgb) mgb.onclick = () => customerMerge(cur(), keep => { ov.remove(); customerDetail(keep); });
  const rmb = $('#rm', ov); if (rmb) rmb.onclick = async () => {
    const c = cur(), credit = num(c.credit) + pend();
    const ip = window.Inst ? Inst.view(Inst.cache()).filter(p => p.customerId === id && p.status === 'active') : [];
    if (ip.length) return toast(`${c.name} มีสัญญาผ่อนที่ยังไม่ปิด ${ip.length} สัญญา — ปิดหรือยกเลิกสัญญาก่อน`, 1);
    if (POS.t.customer && POS.t.customer.id === id) return toast('ลูกค้านี้อยู่ในบิลที่กำลังขาย — ชำระหรือล้างบิลก่อน', 1);
    if (!(await confirmDlg(`ลบลูกค้า <b>${esc(c.name)}</b> ${esc(c.phone || '')}?${credit > 0 ? `<div class="alert amber small" style="margin-top:8px">มียอดค้างชำระ ${money(credit)} — ยอดนี้จะหายไปด้วย</div>` : ''}<div class="tiny muted" style="margin-top:8px">บิลเก่าและประวัติยังอยู่ · แต้มสะสมหายไปด้วย</div>`, 'ลบลูกค้า', true))) return;
    ov.remove(); custLocal(id, null); CustQ.push('customerRemove', { id, force: credit > 0 ? 1 : 0 }); toast('ลบลูกค้าแล้ว');
  };
}

/* ---------- พนักงาน ---------- */
const SR = { r: 'month', from: todayISO().slice(0, 8) + '01', to: todayISO() };
VIEWS.staff = async (el, tab) => {
  tab = tab || S.staffTab || (isOwner() ? 'users' : 'clock'); S.staffTab = tab;
  const tabs = [isOwner() && ['users', 'ผู้ใช้'], isOwner() && ['perms', 'สิทธิ์'], ['clock', 'ลงเวลา'], seesSales() && ['sales', 'ยอดขาย']].filter(Boolean);
  if (!tabs.some(t => t[0] === tab)) tab = 'clock';
  el.innerHTML = vhead('พนักงาน', '', 'more') + `<div class="seg" style="margin-bottom:12px">${tabs.map(([k, n]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('')}</div><div id="sb"></div>`;
  $$('.seg [data-t]', el).forEach(b => b.onclick = () => go('staff', b.dataset.t));
  const sb = $('#sb', el);
  if (tab === 'users') {
    sb.innerHTML = `<div class="row" style="margin-bottom:8px"><span class="grow small muted">เจ้าของกิจการเข้าได้ทุกเมนู · พนักงานตามสิทธิ์ที่ตั้งไว้</span><button class="btn sm" id="add">${I(IC.plus, 16)} เพิ่มผู้ใช้</button></div><div class="list" id="ul"><div class="empty"><span class="spin dark"></span></div></div>`;
    const us = await loadTable('Users').catch(e => (toast(e.message, 1), []));
    $('#ul', sb).insertAdjacentHTML('beforebegin', '<div class="card pinc" id="pc"></div>');
    // รหัส PIN ของทุกคน: เจ้าของกดดูได้ (ยืนยันรหัสเจ้าของก่อน) · ซ่อนเองใน 60 วินาที
    const draw = () => {
      if (!sb.isConnected) return clearInterval(PINV.t);
      const on = pinsShown(), left = Math.max(0, Math.ceil((PINV.until - Date.now()) / 1000));
      $('#pc', sb).innerHTML = on
        ? `<div class="row" style="gap:8px"><b class="grow">🔑 รหัส PIN ของทุกคน</b><span class="tiny muted">ซ่อนใน ${left} วิ</span><button class="btn ghost sm" id="hp">ซ่อน</button></div>
           ${PINV.apSet ? `<div class="kv small" style="margin-top:6px"><span>รหัสอนุมัติ (พนักงานใช้ขออนุญาตงานสินค้า)</span>${PINV.ap ? `<b class="pinv">${esc(PINV.ap)}</b>` : '<span class="tag amber">ตั้งก่อนระบบนี้ — ตั้งใหม่เพื่อให้แสดงได้</span>'}</div>` : ''}
           ${us.some(u => !PINV.map[u.id]) ? '<div class="tiny muted" style="margin-top:6px">“ยังไม่ทราบ” = รหัสที่ตั้งไว้ก่อนอัปเดตนี้ จะแสดงหลังคนนั้นเข้าระบบครั้งถัดไป หรือแตะชื่อเพื่อตั้งรหัสใหม่ได้ทันที</div>' : ''}`
        : `<div class="row" style="gap:10px"><div class="grow"><b>🔑 รหัส PIN</b><div class="tiny muted">เจ้าของกิจการดูและเปลี่ยนรหัสของตนเองและพนักงานได้ทุกคน (ยืนยันรหัสเจ้าของก่อนแสดง)</div></div><button class="btn sm" id="sp">แสดงรหัส</button></div>`;
      $('#ul', sb).innerHTML = us.map(u => `<div class="item" data-id="${esc(u.id)}"><div class="av">${esc(Array.from(u.name || u.username)[0])}</div><div class="grow"><div class="t">${esc(u.name)}</div><div class="m">@${esc(u.username)}</div></div>${on ? (PINV.map[u.id] ? `<b class="pinv">${esc(PINV.map[u.id])}</b>` : '<span class="tag amber">ยังไม่ทราบ</span>') : '<span class="pinh">••••</span>'}<span class="tag ${u.role === 'owner' ? 'red' : 'blue'}">${u.role === 'owner' ? 'เจ้าของ' : 'พนักงาน'}</span>${u.active === 'N' ? ' <span class="tag gray">ปิดใช้</span>' : ''}</div>`).join('');
      $$('#ul [data-id]', sb).forEach(x => x.onclick = () => userForm(us.find(u => u.id === x.dataset.id), () => go('staff', 'users')));
      const sp = $('#sp', sb); if (sp) sp.onclick = async () => { if (await revealPins()) { tick(); draw(); } };
      const hp = $('#hp', sb); if (hp) hp.onclick = () => { PINV.until = 0; draw(); };
    };
    const tick = () => { clearInterval(PINV.t); PINV.t = setInterval(() => { if (!sb.isConnected) return clearInterval(PINV.t); if (!pinsShown()) { clearInterval(PINV.t); PINV.map = null; } draw(); }, 1000); };
    if (pinsShown()) tick();
    draw();
    $('#add', sb).onclick = () => userForm(null, () => go('staff', 'users'));
  } else if (tab === 'perms') {
    const r = await api('perms').catch(e => (toast(e.message, 1), null)); if (!r) return;
    const v2s = v => v === 'pin' ? 'pin' : v ? 'y' : 'n';
    sb.innerHTML = `<div class="card"><h3>สิ่งที่พนักงานทำได้</h3><p class="small muted" style="margin-top:0">ใช้กับผู้ใช้ที่เป็น “พนักงาน” ทุกคน · เจ้าของทำได้ทุกอย่าง · <b>🔒 ใส่รหัสเจ้าของ</b> = พนักงานทำได้เมื่อเจ้าของมากดรหัสให้ (ใช้ต่อได้ 3 นาที)</p>
      ${Object.entries(r.defs).map(([k, d]) => `<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line);gap:10px"><span class="grow small">${esc(d[0])}</span>${d[2]
        ? `<select class="in" data-k="${k}" style="width:auto;min-height:36px;padding:4px 8px"><option value="y">✅ อนุญาต</option><option value="pin">🔒 ใส่รหัสเจ้าของ</option><option value="n">⛔ ไม่อนุญาต</option></select>`
        : `<input type="checkbox" data-k="${k}" ${r.perms[k] ? 'checked' : ''} style="width:22px;height:22px">`}</div>`).join('')}
      <div class="row" style="padding:10px 0;gap:10px"><span class="grow small">อุปกรณ์ใหม่ที่พนักงานเข้าใช้ ต้องให้เจ้าของอนุมัติก่อน</span><input type="checkbox" id="da" ${S.settings.deviceApproval === 'Y' ? 'checked' : ''} style="width:22px;height:22px"></div>
      <div class="tiny muted" style="padding:6px 0">ออกจากระบบอัตโนมัติ ตั้งได้ที่ เพิ่มเติม › ตั้งค่า › ร้าน · การเชื่อมต่อ</div>
      <button class="btn block green" id="sv" style="margin-top:8px">บันทึกสิทธิ์</button></div>
      <div class="card small"><b>แนะนำสำหรับร้าน:</b> เปิด “โหมดพนักงานขาย” · ต้นทุน/รายงาน = ไม่อนุญาต · แก้ไขสินค้า แก้ราคา คืนเงิน = ใส่รหัสเจ้าของ · ตรวจนับสต็อก = อนุญาต</div>`;
    $$('select[data-k]', sb).forEach(x => x.value = v2s(r.perms[x.dataset.k]));
    $('#sv', sb).onclick = async () => {
      const o = {}; $$('[data-k]', sb).forEach(c => o[c.dataset.k] = c.type === 'checkbox' ? c.checked : c.value === 'pin' ? 'pin' : c.value === 'y');
      try { busy(1); await saveSetting('perms', o); await saveSetting('deviceApproval', $('#da', sb).checked ? 'Y' : 'N'); await loadSettings(); busy(0); toast('บันทึกสิทธิ์แล้ว — พนักงานจะเห็นผลเมื่อเปิดแอปครั้งถัดไป'); } catch (e) { busy(0); toast(e.message, 1); }
    };
  } else if (tab === 'clock') {
    const own = isOwner();
    // v2.7.11: เจ้าของร้านไม่ต้องลงเวลา → การ์ดวิธีแก้เวลาให้พนักงานแทน
    sb.innerHTML = (own ? `<div class="card"><div class="row" style="gap:10px"><div class="grow"><b>แก้ไขเวลาทำงานพนักงาน</b><div class="small muted">แตะรายการด้านล่างเพื่อแก้เวลาเข้า/ออก (เช่น พนักงานลืมลงเวลาออก) · เจ้าของร้านไม่ต้องลงเวลา</div></div><button class="btn sm" id="sadd">${I(IC.plus, 16)} เพิ่ม</button></div></div><div id="rp"></div><div id="sl"></div>` : '') +
      (own ? '' : `<div class="card center"><div class="small muted">${esc(S.user.name)}</div><div class="disp" style="font-size:22px;margin:6px 0">${S.shift ? 'กำลังทำงาน ตั้งแต่ ' + esc(S.shift.inAt.slice(11, 16)) + ' น.' : 'ยังไม่ได้ลงเวลาเข้างาน'}</div><button class="btn ${S.shift ? '' : 'green'}" id="ck" style="min-width:200px">${I(IC.clock, 18)} ${S.shift ? 'ลงเวลาออกงาน' : 'ลงเวลาเข้างาน'}</button></div><div id="rp"></div><div id="sl"></div>`);
    const ckb = $('#ck', sb); if (ckb) ckb.onclick = async () => { await clockToggle(); go('staff', 'clock'); };
    const load = async () => {
      $('#sl', sb).innerHTML = '<div class="card center"><span class="spin dark"></span></div>';
      try {
        const rows = (await api('shifts', { from: SR.from, to: SR.to })).rows.sort((a, b) => String(b.inAt).localeCompare(a.inAt));
        const per = {}; rows.forEach(s => { const p = per[s.name] || (per[s.name] = { h: 0, n: 0, d: new Set() }); p.h += num(s.hours); p.n++; p.d.add(String(s.inAt).slice(0, 10)); });
        // รายวัน: รวมทุกรอบที่ลงเวลาเข้า-ออกของวันนั้น (นับวันตามเวลาเข้างาน · รอบที่ยังไม่ลงเวลาออกยังไม่นับชั่วโมง)
        const dd = {}; rows.forEach(s => { const k = s.name + '|' + String(s.inAt).slice(0, 10); const x = dd[k] || (dd[k] = { name: s.name, d: String(s.inAt).slice(0, 10), h: 0, n: 0, first: s.inAt, last: s.outAt || '', open: false, ids: [] }); x.ids.push(s.id); x.h += num(s.hours); x.n++; if (String(s.inAt) < String(x.first)) x.first = s.inAt; if (!s.outAt) x.open = true; else if (String(s.outAt) > String(x.last)) x.last = s.outAt; });
        const days = Object.values(dd).sort((a, b) => b.d.localeCompare(a.d) || a.name.localeCompare(b.name));
        const hm = h => { const m = Math.round(h * 60); return Math.floor(m / 60) + ' ชม. ' + String(m % 60).padStart(2, '0') + ' นาที'; };
        const dayCard = `<div class="card"><h3>ชั่วโมงทำงานรายวัน</h3><div class="scroll-x"><table class="t"><tr><th>วันที่</th><th>พนักงาน</th><th>เข้างาน</th><th>ออกงาน</th><th class="right">รวมวันนั้น</th></tr>${days.map((x, di) => `<tr${own ? ` data-day="${di}" class="shr"` : ''}><td>${thDate(x.d)}</td><td>${esc(x.name)}</td><td>${esc(String(x.first).slice(11, 16))}</td><td>${x.open ? '<span class="tag green">กำลังทำงาน</span>' : esc(String(x.last).slice(11, 16))}</td><td class="right"><b>${x.h ? hm(x.h) : '-'}</b>${x.n > 1 ? `<div class="tiny muted">${x.n} รอบ</div>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">ไม่มีข้อมูล</td></tr>'}</table></div></div>`;
        $('#sl', sb).innerHTML = `${dayCard}<div class="card"><h3>สรุปชั่วโมงทำงาน</h3>${Object.entries(per).map(([n, p]) => `<div class="kv"><span>${esc(n)}</span><span><b>${p.h.toFixed(2)}</b> ชม. · ${p.d.size} วัน</span></div>`).join('') || '<div class="muted small">ไม่มีข้อมูล</div>'}</div>
          <div class="card"><h3>รายการลงเวลา</h3><div class="scroll-x"><table class="t"><tr><th>พนักงาน</th><th>เข้า</th><th>ออก</th><th class="right">ชม.</th></tr>${rows.map((s, si) => `<tr${own ? ` data-sh="${si}" class="shr"` : ''}><td>${esc(s.name)}</td><td>${esc(String(s.inAt).replace('T', ' ').slice(5, 16))}</td><td>${s.outAt ? esc(String(s.outAt).replace('T', ' ').slice(5, 16)) : '<span class="tag green">กำลังทำงาน</span>'}</td><td class="right">${s.hours ? num(s.hours).toFixed(2) : '-'}</td></tr>`).join('')}</table></div>
          <button class="btn ghost block" id="ex" style="margin-top:8px">ส่งออก CSV</button></div>`;
        if (own) {
          $$('[data-sh]', sb).forEach(tr => tr.onclick = () => shiftEdit(rows[+tr.dataset.sh], load));
          $$('[data-day]', sb).forEach(tr => tr.onclick = () => { const x = days[+tr.dataset.day], list = rows.filter(r => x.ids.includes(r.id)); if (list.length === 1) return shiftEdit(list[0], load);
            const ov = sheet(`${esc(x.name)} · ${thDate(x.d)}`, `<div class="small muted" style="margin-bottom:6px">วันนี้มี ${list.length} รอบ — เลือกรอบที่จะแก้</div><div class="list">${list.map((r, i) => `<div class="item" data-i="${i}"><div class="grow"><div class="t">${esc(String(r.inAt).slice(11, 16))} – ${r.outAt ? esc(String(r.outAt).slice(11, 16)) : 'กำลังทำงาน'}</div><div class="m">${r.hours ? num(r.hours).toFixed(2) + ' ชม.' : ''}</div></div>›</div>`).join('')}</div>`);
            $$('[data-i]', ov).forEach(it => it.onclick = () => { ov.remove(); shiftEdit(list[+it.dataset.i], load); }); });
        }
        $('#ex', sb).onclick = () => download(`timeclock_${SR.from}_${SR.to}.csv`, toCSV([['พนักงาน', 'เข้า', 'ออก', 'ชั่วโมง']].concat(rows.map(s => [s.name, s.inAt, s.outAt, s.hours])).concat([[], ['รายวัน'], ['วันที่', 'พนักงาน', 'เข้างาน', 'ออกงาน', 'รวมชั่วโมง']]).concat(days.map(x => [x.d, x.name, x.first, x.open ? '' : x.last, Math.round(x.h * 100) / 100]))));
      } catch (e) { $('#sl', sb).innerHTML = `<div class="alert red">${esc(e.message)}</div>`; }
    };
    const sad = $('#sadd', sb); if (sad) sad.onclick = () => shiftEdit(null, load);
    rangePicker($('#rp', sb), SR, load); load();
  } else if (tab === 'sales') {
    sb.innerHTML = '<div id="rp"></div><div id="ss"></div>';
    const load = async () => {
      $('#ss', sb).innerHTML = '<div class="card center"><span class="spin dark"></span></div>';
      try {
        const A = aggregate(await fetchOrders(SR.from, SR.to)); const vc = can('viewCost');
        const list = Object.entries(A.staff).sort((a, b) => b[1].net - a[1].net); const max = Math.max(1, ...list.map(x => x[1].net));
        $('#ss', sb).innerHTML = `<div class="card">${list.map(([n, s]) => `<div style="margin-bottom:12px"><div class="row"><b class="grow">${esc(n)}</b><b>${baht(s.net)}</b></div><div class="prog" style="margin:4px 0"><i style="width:${s.net / max * 100}%;background:var(--green)"></i></div><div class="tiny muted">${s.bills} บิล · เฉลี่ย ${baht(s.bills ? s.net / s.bills : 0)}${s.refund ? ' · คืนเงิน ' + money(s.refund) : ''}${vc ? ' · กำไร ' + money(s.net - s.cost) : ''}</div></div>`).join('') || '<div class="empty">ไม่มีข้อมูล</div>'}</div>`;
      } catch (e) { $('#ss', sb).innerHTML = `<div class="alert red">${esc(e.message)}</div>`; }
    };
    rangePicker($('#rp', sb), SR, load); load();
  }
};
// v2.7.11: เจ้าของร้านแก้/เพิ่ม/ลบเวลาทำงาน (เวลาออกน้อยกว่าเวลาเข้า = ออกวันถัดไป)
async function shiftEdit(sh, done) {
  let users = []; if (!sh) { try { users = (await loadTable('Users')).filter(u => u.active !== 'N' && u.role !== 'owner'); } catch (e) { toast(e.message, 1); return; } if (!users.length) return toast('ยังไม่มีพนักงาน', 1); }
  const d0 = sh ? String(sh.inAt).slice(0, 10) : todayISO(), ti = sh ? String(sh.inAt).slice(11, 16) : '09:00', to = sh && sh.outAt ? String(sh.outAt).slice(11, 16) : '';
  const now = new Date(Date.now() + 7 * 3600e3).toISOString().slice(11, 16);
  const ov = sheet(sh ? `แก้เวลาทำงาน · ${esc(sh.name)}` : 'เพิ่มเวลาทำงานย้อนหลัง', `
    ${sh ? '' : `<label class="f"><span>พนักงาน</span><select class="in" id="su">${users.map(u => `<option value="${esc(u.username)}" data-n="${esc(u.name)}">${esc(u.name)}</option>`).join('')}</select></label>`}
    <label class="f"><span>วันที่เข้างาน</span><input class="in" type="date" id="sd" value="${d0}"></label>
    <div class="grid2"><label class="f"><span>เวลาเข้างาน</span><input autocomplete="off" class="in" type="time" id="si" value="${ti}" style="font-size:22px"></label>
    <label class="f"><span>เวลาออกงาน <span class="tiny muted">(ว่าง = ยังทำงานอยู่)</span></span><input autocomplete="off" class="in" type="time" id="so" value="${to}" style="font-size:22px"></label></div>
    <div class="row" style="gap:8px;margin-top:6px;flex-wrap:wrap"><button class="btn ghost sm" id="snow">ออกงาน = ตอนนี้ (${now})</button><button class="btn ghost sm" id="sclr">ล้างเวลาออก</button></div>
    <div class="small" id="shh" style="margin-top:10px"></div>
    ${sh ? `<div class="tiny muted" style="margin-top:6px">ลงเวลาจาก: ${esc(sh.deviceId || '-')} · ทุกการแก้ไขบันทึกในประวัติการใช้งาน</div>` : ''}`,
    `${sh ? `<button class="btn ghost" id="sdel" style="color:var(--red)">ลบ</button>` : ''}<button class="btn grow green" id="ssv">บันทึก</button>`);
  const calc = () => { const d = $('#sd', ov).value, i = $('#si', ov).value, o = $('#so', ov).value; if (!d || !i) return null;
    const inAt = `${d}T${i}:00`; let outAt = ''; if (o) { const od = o < i ? new Date(new Date(d + 'T00:00:00Z').getTime() + 864e5).toISOString().slice(0, 10) : d; outAt = `${od}T${o}:00`; }
    const h = outAt ? (new Date(outAt) - new Date(inAt)) / 36e5 : 0; $('#shh', ov).innerHTML = outAt ? `รวม <b style="font-size:18px">${Math.floor(h)} ชม. ${String(Math.round(h % 1 * 60)).padStart(2, '0')} นาที</b>${o < i ? ' · ออกวันถัดไป' : ''}` : '<span class="tag green">กำลังทำงาน</span> (ยังไม่ลงเวลาออก)'; return { inAt, outAt }; };
  ['#sd', '#si', '#so'].forEach(id => $(id, ov).addEventListener('input', calc)); calc();
  $('#snow', ov).onclick = () => { $('#so', ov).value = now; calc(); };
  $('#sclr', ov).onclick = () => { $('#so', ov).value = ''; calc(); };
  $('#ssv', ov).onclick = async () => {
    const t = calc(); if (!t) return toast('ใส่วันที่และเวลาเข้างาน', 1);
    const p = sh ? { id: sh.id, ...t } : { username: $('#su', ov).value, name: $('#su', ov).selectedOptions[0].dataset.n, ...t };
    try { busy(1, 'กำลังบันทึก...'); await api('editShift', p); busy(0); ov.remove(); toast('✔ บันทึกเวลาทำงานแล้ว'); done && done(); } catch (e) { busy(0); toast(e.message, 1); }
  };
  const del = $('#sdel', ov); if (del) del.onclick = async () => { if (!await confirmDlg(`ลบรายการลงเวลาของ ${sh.name} วันที่ ${thDate(d0)}?`, 'ลบ')) return; try { busy(1); await api('editShift', { id: sh.id, remove: true }); busy(0); ov.remove(); toast('ลบแล้ว'); done && done(); } catch (e) { busy(0); toast(e.message, 1); } };
}
VIEWS.users = el => go('staff', 'users');

/* ---------- อุปกรณ์ POS ---------- */
VIEWS.devices = async el => {
  if (ownerOnly(el)) return;
  el.innerHTML = vhead('อุปกรณ์ POS', '', 'more') + `<div class="card"><div class="kv"><span>เครื่องนี้</span><b>${esc(S.device.name || '-')} (เครื่องที่ ${esc(S.device.no || '-')})</b></div><div class="tiny muted">อุปกรณ์จะถูกเพิ่มอัตโนมัติเมื่อมีคนเข้าสู่ระบบ · เลขเครื่องใช้เป็นตัวหน้าของเลขที่ใบเสร็จ</div>
    <label class="row small" style="margin-top:10px"><input type="checkbox" id="da" ${S.settings.deviceApproval === 'Y' ? 'checked' : ''}> อุปกรณ์ใหม่ต้องให้เจ้าของอนุมัติก่อนใช้งาน</label></div><div class="list" id="dl"><div class="empty"><span class="spin dark"></span></div></div>`;
  $('#da', el).onchange = async e => { try { await saveSetting('deviceApproval', e.target.checked ? 'Y' : 'N'); toast('บันทึกแล้ว'); } catch (er) { toast(er.message, 1); } };
  const rows = (await loadTable('Devices').catch(e => (toast(e.message, 1), []))).sort((a, b) => num(a.no) - num(b.no));
  const ago = t => { if (!t) return '-'; const m = Math.round((Date.now() + 7 * 3600e3 - new Date(t + 'Z').getTime()) / 60000); return m < 2 ? 'ออนไลน์อยู่' : m < 60 ? m + ' นาทีที่แล้ว' : m < 1440 ? Math.round(m / 60) + ' ชม.ที่แล้ว' : Math.round(m / 1440) + ' วันที่แล้ว'; };
  $('#dl', el).innerHTML = rows.map(d => { const on = d.lastSeen && (Date.now() + 7 * 3600e3 - new Date(d.lastSeen + 'Z').getTime()) < 10 * 60000; return `<div class="item" data-id="${esc(d.id)}"><div class="av" style="background:${on ? 'var(--green-l)' : '#F2EDEC'};color:${on ? 'var(--green)' : 'var(--ink3)'}">${esc(d.no)}</div><div class="grow"><div class="t">${esc(d.name)} ${d.id === S.device.id ? '<span class="tag blue">เครื่องนี้</span>' : ''}</div><div class="m">${esc(d.type)} · ${esc(d.lastUser || '')} · ${ago(d.lastSeen)}</div></div>${d.active === 'Y' ? '<span class="tag green">ใช้งาน</span>' : d.active === 'P' ? '<span class="tag amber">รออนุมัติ</span>' : '<span class="tag gray">ปิด</span>'}</div>`; }).join('') || '<div class="empty">ยังไม่มีอุปกรณ์</div>';
  $$('#dl [data-id]', el).forEach(x => x.onclick = () => {
    const d = rows.find(r => r.id === x.dataset.id);
    const ov = sheet('อุปกรณ์ ' + esc(d.no), `<label class="f"><span>ชื่ออุปกรณ์</span><input autocomplete="off" class="in" id="nm" value="${esc(d.name)}"></label><label class="f"><span>สถานะ</span><select class="in" id="ac"><option value="Y">ใช้งาน</option><option value="P">รออนุมัติ</option><option value="N">ปิดใช้งาน (ล็อกเครื่องนี้)</option></select></label><div class="tiny muted" style="word-break:break-all">${esc(d.ua)}</div>`, `<button class="btn ghost grow" id="dl" style="color:var(--red)">ลบ</button><button class="btn grow" id="sv">บันทึก</button>`);
    $('#ac', ov).value = d.active || 'Y';
    $('#sv', ov).onclick = async () => { try { busy(1); await api('upsert', { table: 'Devices', rows: [{ id: d.id, name: $('#nm', ov).value.trim() || d.name, active: $('#ac', ov).value }] }); if (d.id === S.device.id) { S.device.name = $('#nm', ov).value.trim(); LS.set('device', S.device); } busy(0); ov.remove(); go('devices'); } catch (e) { busy(0); toast(e.message, 1); } };
    $('#dl', ov).onclick = async () => { if (!(await confirmDlg('ลบอุปกรณ์นี้ออกจากรายการ? (ถ้าเข้าระบบใหม่จะถูกเพิ่มกลับพร้อมเลขเครื่องใหม่)', 'ลบ', true))) return; try { busy(1); await api('remove', { table: 'Devices', ids: [d.id] }); busy(0); ov.remove(); go('devices'); } catch (e) { busy(0); toast(e.message, 1); } };
  });
};

/* ---------- หมวดหมู่ ---------- */
VIEWS.categories = async el => {
  if (!can('editProducts')) return ownerOnly(el);
  await loadSettings(); try { await Img.load(); } catch (e) { }
  const counts = {}; S.products.forEach(p => counts[p.category || ''] = (counts[p.category || ''] || 0) + 1);
  const cats = S.categories.slice(), vx = new Set(window.VATX ? VATX.conf().exemptCats || [] : []);
  el.innerHTML = vhead('หมวดหมู่สินค้า', `<button class="btn sm" id="add">${I(IC.plus, 18)} เพิ่ม</button>`, 'more') + `<div class="list" id="cl">${cats.map((c, i) => `<div class="item" data-i="${i}"><span style="width:34px;height:34px;border-radius:10px;background:${Img.get('cat:' + c.name) ? `center/cover url(${Img.get('cat:' + c.name)})` : c.color};flex:none"></span><div class="grow"><div class="t">${esc(c.name)}</div><div class="m">${counts[c.name] || 0} สินค้า${vx.has(c.name) ? ' · <span class="tag green">✓ ยกเว้น VAT</span>' : ''}</div></div><button class="iconbtn" data-up="${i}" ${i ? '' : 'disabled'}>▲</button><button class="iconbtn" data-dn="${i}" ${i < cats.length - 1 ? '' : 'disabled'}>▼</button></div>`).join('') || '<div class="empty">ยังไม่มีหมวดหมู่</div>'}</div>${counts[''] ? `<div class="small muted" style="margin-top:8px">สินค้าที่ยังไม่ระบุหมวด ${counts['']} รายการ</div>` : ''}${isOwner() && window.VATX ? `<button class="btn ghost block" style="margin-top:10px" onclick="go('vatcheck')">ตรวจหมวดยกเว้น VAT ตามกฎหมาย</button>` : ''}`;
  const form = c => {
    c = c || { name: '', color: TILE_COLORS[cats.length % 10] }; let color = c.color;
    const ov = sheet(c.name ? 'แก้ไขหมวด' : 'หมวดใหม่', `<label class="f"><span>ชื่อหมวด</span><input autocomplete="off" class="in" id="nm" value="${esc(c.name)}"></label><div class="row wrap" id="sw">${TILE_COLORS.map(x => `<span class="swatch ${x === color ? 'on' : ''}" data-c="${x}" style="background:${x}"></span>`).join('')}</div><div class="f" style="margin-top:12px"><span>รูปหมวด (แสดงบนปุ่มหมวดในหน้าขาย · ไม่ใส่ = ใช้สี)</span><div class="row" style="gap:10px;align-items:center"><div id="cim" style="width:120px;aspect-ratio:4/3;border-radius:8px;background:${color} center/cover no-repeat;flex:none;display:flex;align-items:flex-end;overflow:hidden"></div><div style="display:flex;flex-direction:column;gap:6px"><label class="btn ghost sm">📷 เลือกรูป<input type="file" accept="image/*" id="cif" hidden></label><button class="btn ghost sm" id="cix" style="color:var(--red)">ลบรูป</button></div></div></div>${c.name && counts[c.name] ? `<div class="tiny muted" style="margin-top:8px">เปลี่ยนชื่อแล้ว สินค้า ${counts[c.name]} รายการจะย้ายไปชื่อใหม่ให้อัตโนมัติ</div>` : ''}`, `${c.name && !counts[c.name] ? '<button class="btn ghost grow" id="dl" style="color:var(--red)">ลบ</button>' : ''}<button class="btn grow" id="sv">บันทึก</button>`);
    // v2.7.21: รูปประจำหมวด — เก็บในตารางรูปสินค้า (รหัส "cat:ชื่อหมวด") ทุกเครื่องได้รูปเอง
    let cimg = c.name ? Img.get('cat:' + c.name) : '', cimgCh = false;
    const pvi = () => { const b = $('#cim', ov); b.style.background = cimg ? `center/cover no-repeat url(${cimg})` : color; b.innerHTML = cimg ? `<span style="width:100%;background:rgba(70,70,70,.72);color:#fff;font-size:12px;text-align:center;padding:2px">${esc($('#nm', ov).value || '')}</span>` : ''; $('#cix', ov).style.display = cimg ? '' : 'none'; };
    $('#cif', ov).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { cimg = await Img.shrink(f, 320); cimgCh = true; pvi(); } catch (er) { toast('เปิดรูปไม่ได้', 1); } };
    $('#cix', ov).onclick = () => { cimg = ''; cimgCh = true; pvi(); };
    pvi();
    $$('#sw .swatch', ov).forEach(s => s.onclick = () => { color = s.dataset.c; $$('#sw .swatch', ov).forEach(x => x.classList.toggle('on', x === s)); pvi(); });
    $('#sv', ov).onclick = async () => { try { busy(1); const to = $('#nm', ov).value.trim(); const r = await api('renameCategory', { from: c.name, to, color }); if (r.moved) await loadProducts(true);
      const old = c.name ? Img.get('cat:' + c.name) : '';
      if (c.name && to && to !== c.name && old) { await Img.save('cat:' + to, cimgCh ? cimg || old : old); await Img.remove('cat:' + c.name); if (cimgCh && !cimg) await Img.remove('cat:' + to); }
      else if (cimgCh && to) { if (cimg) await Img.save('cat:' + to, cimg); else if (old) await Img.remove('cat:' + to); }
      busy(0); ov.remove(); go('categories'); } catch (e) { busy(0); toast(e.message, 1); } };
    const dl = $('#dl', ov); if (dl) dl.onclick = async () => { try { busy(1); await api('remove', { table: 'Categories', ids: [c.name] }); busy(0); ov.remove(); go('categories'); } catch (e) { busy(0); toast(e.message, 1); } };
  };
  $('#add', el).onclick = () => form(null);
  $$('#cl [data-i]', el).forEach(x => x.onclick = e => { if (e.target.closest('[data-up],[data-dn]')) return; form(cats[+x.dataset.i]); });
  const move = async (i, d) => { const a = cats.splice(i, 1)[0]; cats.splice(i + d, 0, a); try { busy(1); await api('upsert', { table: 'Categories', rows: cats.map((c, k) => ({ name: c.name, color: c.color, sort: String(k + 1) })) }); busy(0); go('categories'); } catch (e) { busy(0); toast(e.message, 1); } };
  $$('[data-up]', el).forEach(b => b.onclick = () => move(+b.dataset.up, -1));
  $$('[data-dn]', el).forEach(b => b.onclick = () => move(+b.dataset.dn, 1));
};

/* ---------- 🏆 ภาพอันดับลูกค้า (แต้มสูงสุด / ยอดซื้อสูงสุด) ----------
   วาดเป็นภาพ 1024×1536 บนพื้นหลังแม่แบบของร้าน (rank-bg.jpg — เปลี่ยนได้) · ดาวน์โหลด/พิมพ์/เปิดเต็มจอได้ */
const RANK_DEF = { type: 'points', n: 15, title: '', sub: '', prefix: true, first: true, font: 'kanit', foot: '', bgId: '' };
const RANK_FONTS = { kanit: ['Kanit', 'kanit'], prompt: ['Prompt', 'prompt'], mitr: ['Mitr', 'mitr'] };
const rankCfg = () => ({ ...RANK_DEF, ...cfg('rankCfg', {}), ...LS.get('rankCfgLocal', {}) });
function rankName(c, o) {
  let n = String(c.name || '').trim().replace(/^คุณ\s*/, ''); if (o.first) n = n.split(/\s+/)[0] || n;
  return (o.prefix ? 'คุณ' : '') + n;
}
async function rankDraw(cv, list, o) {
  const W = 1024, H = 1536, x = cv.getContext('2d'); cv.width = W; cv.height = H;
  const fam = (RANK_FONTS[o.font] || RANK_FONTS.kanit)[0], F = (w, s) => `${w} ${s}px "${fam}","Prompt","Noto Sans Thai",sans-serif`;
  if (window.IdleFont) IdleFont.ensure({ font: (RANK_FONTS[o.font] || RANK_FONTS.kanit)[1] });
  try { await Promise.all([document.fonts.load(F(800, 60)), document.fonts.load(F(600, 40)), document.fonts.load(F(700, 40))]); await document.fonts.ready; } catch (e) { }
  const img = src => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = no; i.src = src; });
  let bg = null; try { bg = await img(o.bgId && window.AdFiles ? await AdFiles.url(o.bgId) : 'rank-bg.jpg'); } catch (e) { try { bg = await img('rank-bg.jpg'); } catch (e2) { } }
  if (bg) { const s = Math.max(W / bg.width, H / bg.height); x.drawImage(bg, (W - bg.width * s) / 2, (H - bg.height * s) / 2, bg.width * s, bg.height * s); } else { x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); }
  const rr = (X, Y, w, h, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); };
  const fit = (t, max, size, w) => { let s = size; x.font = F(w, s); while (x.measureText(t).width > max && s > 12) { s -= 1; x.font = F(w, s); } return s; };
  const GREEN = '#0E5A2B', LINE = '#1E8E3E', RED = '#D7262E', PILL = '#E4F5E7';
  // โลโก้
  try { const lg = await img(Brand.color()); const h = 190, w = Math.min(330, lg.width * h / lg.height); x.drawImage(lg, (W - w) / 2, 22, w, w * lg.height / lg.width); } catch (e) { }
  // หัวข้อ
  const N = list.length, unit = o.type === 'spent' ? 'บาท' : 'แต้ม';
  const title = (o.title || `{n} อันดับลูกค้า${o.type === 'spent' ? 'ยอดซื้อสูงสุด' : 'แต้มสูงสุด'}`).replace(/\{n\}/g, N && N < o.n ? N : o.n);
  const pl = o.type === 'spent' && o.perLabel ? o.perLabel : '';   // v2.7.38: ช่วงเดือน เช่น "ประจำเดือนธันวาคม 2569"
  const sub = (pl && !/\{period\}/.test(o.sub || '') ? pl : o.sub || (o.type === 'spent' ? 'ขอบคุณที่อุดหนุนร้านเมย์เสมอมา' : 'สะสมแต้มทุกการช้อป')).replace(/\{period\}/g, pl);
  x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = GREEN;
  fit(title, 940, 84, 800); x.fillText(title, W / 2, 302);
  const ss = fit(sub, 600, 42, 600); x.fillStyle = '#1B6B3A'; x.fillText(sub, W / 2, 356);
  const sw = x.measureText(sub).width; x.strokeStyle = '#1B6B3A'; x.lineWidth = 4; x.lineCap = 'round';
  [[W / 2 - sw / 2 - 150, W / 2 - sw / 2 - 30], [W / 2 + sw / 2 + 30, W / 2 + sw / 2 + 150]].forEach(([a, b]) => { x.beginPath(); x.moveTo(a, 356 - ss * .33); x.lineTo(b, 356 - ss * .33); x.stroke(); });
  const val = c => num(o.type === 'spent' ? c.totalSpent : c.points);
  const valTxt = c => Math.round(val(c)).toLocaleString('en-US');
  // 3 อันดับแรก
  const MED = { 1: ['#FFE27A', '#E6A800', '#8A5A00'], 2: ['#F2F4F7', '#AEB6C0', '#4B5563'], 3: ['#F7C08C', '#D9783A', '#7A3A12'] };
  const pod = [[2, 45, 520, 288, 240, 200, 505, 50], [1, 343, 485, 334, 280, 512, 452, 60], [3, 688, 520, 290, 240, 828, 505, 50]];
  pod.forEach(([r, X, Y, w, h, mx, my, mr]) => {
    const c = list[r - 1]; if (!c) return;
    // ริบบิ้น
    x.fillStyle = '#E53935';
    [[-1], [1]].forEach(([s]) => { x.beginPath(); x.moveTo(mx + s * mr * .15, my + mr * .4); x.lineTo(mx + s * mr * .95, my + mr * 1.65); x.lineTo(mx + s * mr * .62, my + mr * 1.45); x.lineTo(mx + s * mr * .5, my + mr * 1.85); x.lineTo(mx + s * mr * -.2, my + mr * .6); x.closePath(); x.fill(); });
    // การ์ด
    x.save(); x.shadowColor = 'rgba(0,0,0,.12)'; x.shadowBlur = 18; x.shadowOffsetY = 6; rr(X, Y, w, h, 30); x.fillStyle = '#fff'; x.fill(); x.restore();
    rr(X, Y, w, h, 30); x.lineWidth = 7; x.strokeStyle = LINE; x.stroke();
    // เหรียญ
    const g = x.createRadialGradient(mx - mr * .35, my - mr * .4, mr * .1, mx, my, mr); g.addColorStop(0, MED[r][0]); g.addColorStop(1, MED[r][1]);
    x.beginPath(); x.arc(mx, my, mr, 0, 7); x.fillStyle = g; x.fill(); x.lineWidth = mr * .1; x.strokeStyle = MED[r][2] + '88'; x.stroke();
    x.beginPath(); x.arc(mx, my, mr * .78, 0, 7); x.lineWidth = mr * .05; x.strokeStyle = '#ffffffaa'; x.stroke();
    if (r === 1) { x.fillStyle = '#D99A00'; x.beginPath(); const cy = my - mr * .55, cw = mr * .55; x.moveTo(mx - cw, cy); x.lineTo(mx - cw * .55, cy - cw * .55); x.lineTo(mx - cw * .3, cy - cw * .1); x.lineTo(mx, cy - cw * .75); x.lineTo(mx + cw * .3, cy - cw * .1); x.lineTo(mx + cw * .55, cy - cw * .55); x.lineTo(mx + cw, cy); x.closePath(); x.fill(); }
    x.fillStyle = MED[r][2]; x.font = F(800, mr * 1.15); x.textAlign = 'center'; x.fillText(String(r), mx, my + mr * (r === 1 ? .52 : .4));
    // ชื่อ + ค่า
    x.fillStyle = '#111'; fit(rankName(c, o), w - 36, r === 1 ? 62 : 52, 700); x.fillText(rankName(c, o), X + w / 2, Y + (r === 1 ? 142 : 120));
    const py = Y + h - (r === 1 ? 104 : 92), ph = r === 1 ? 80 : 70; rr(X + 18, py, w - 36, ph, ph / 2); x.fillStyle = PILL; x.fill();
    const vt = valTxt(c), vs = fit(vt, w - 130, r === 1 ? 62 : 54, 800), vw = x.measureText(vt).width; x.font = F(700, vs * .6); const uw = x.measureText(' ' + unit).width;
    const sx = X + w / 2 - (vw + uw) / 2; x.textAlign = 'left'; x.fillStyle = RED; x.font = F(800, vs); x.fillText(vt, sx, py + ph / 2 + vs * .36); x.font = F(700, vs * .6); x.fillText(' ' + unit, sx + vw, py + ph / 2 + vs * .36);
  });
  // อันดับ 4 เป็นต้นไป (เรียงลงตามคอลัมน์)
  const rest = list.slice(3), cols = rest.length > 14 ? 3 : 2, rows = Math.ceil(rest.length / cols);
  if (rest.length) {
    const top = 800, bottom = 1258, gap = 18, cw = (984 - gap * (cols - 1)) / cols, step = Math.min(76, (bottom - top) / rows), h = step * .84;
    // ขนาดตัวอักษร: ให้ยอด/แต้มที่ยาวที่สุดพอดี และเหลือที่ให้ชื่ออย่างน้อย 40% ของช่อง
    let fs = Math.min(38, h * .56); const bw0 = Math.min(82, cw * .2);
    const need = f => { x.font = F(800, f); const vw = Math.max(...rest.map(c => x.measureText(valTxt(c)).width)); x.font = F(700, f * .62); return 8 + bw0 + h * .22 + 14 + 10 + vw + x.measureText(' ' + unit).width + 16; };
    while (fs > 14 && cw - need(fs) < cw * .4) fs -= 1;
    rest.forEach((c, i) => {
      const col = Math.floor(i / rows), row = i % rows, X = 20 + col * (cw + gap), Y = top + row * step, rank = i + 4;
      rr(X, Y, cw, h, h * .32); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 3; x.strokeStyle = LINE; x.stroke();
      const bw = Math.min(82, cw * .2); x.beginPath(); x.moveTo(X + 8 + h * .25, Y + 6); x.lineTo(X + 8 + bw, Y + 6); x.lineTo(X + 8 + bw + h * .22, Y + h / 2); x.lineTo(X + 8 + bw, Y + h - 6); x.lineTo(X + 8 + h * .25, Y + h - 6); x.arcTo(X + 8, Y + h - 6, X + 8, Y + h / 2, h * .25); x.arcTo(X + 8, Y + 6, X + 8 + h * .25, Y + 6, h * .25); x.closePath(); x.fillStyle = '#DDF2E1'; x.fill();
      x.fillStyle = GREEN; x.textAlign = 'center'; x.font = F(800, fs); x.fillText(String(rank), X + 8 + bw / 2 + 4, Y + h / 2 + fs * .36);
      const vt = valTxt(c); x.font = F(800, fs); const vw = x.measureText(vt).width; x.font = F(700, fs * .62); const uw = x.measureText(' ' + unit).width;
      const vx = X + cw - 16 - uw - vw; x.textAlign = 'left'; x.fillStyle = RED; x.font = F(800, fs); x.fillText(vt, vx, Y + h / 2 + fs * .36); x.font = F(700, fs * .62); x.fillText(' ' + unit, vx + vw, Y + h / 2 + fs * .36);
      x.fillStyle = '#111'; const nx = X + 8 + bw + h * .22 + 14, nmax = vx - nx - 10; fit(rankName(c, o), nmax, fs, 600); x.fillText(rankName(c, o), nx, Y + h / 2 + fs * .36);
    });
  }
  if (!N) { x.fillStyle = '#888'; x.textAlign = 'center'; x.font = F(600, 40); x.fillText('ยังไม่มีข้อมูลลูกค้า', W / 2, 700); }
  // ท้ายภาพ
  const foot = (o.foot || 'ข้อมูล ณ วันที่ {date}').replace(/\{date\}/g, thDate(todayISO()));
  x.textAlign = 'right'; x.fillStyle = '#333'; fit(foot, 215, 22, 600); x.fillText(foot, 1006, 1474);
}
VIEWS.rank = async (el, type) => {
  if (!can('customers')) return ownerOnly(el);
  const own = isOwner(); const o = rankCfg(); if (type === 'spent' || type === 'points') o.type = type;
  el.innerHTML = vhead('อันดับลูกค้า (ภาพ)', '', 'customers') + `<div class="rkw"><div class="rkpv"><canvas id="rkc"></canvas><div class="center small muted" id="rkst" style="margin-top:6px"></div></div>
    <div class="card rkset"><div class="seg" id="rkt" style="margin-bottom:10px"><button data-t="points">⭐ แต้มสูงสุด</button><button data-t="spent">💰 ยอดซื้อสูงสุด</button></div>
      <div id="rkpw" style="margin-bottom:10px"><div class="small" style="font-weight:600;margin-bottom:4px">ช่วงเวลา (ยอดซื้อ)</div><div id="rkpb" class="row wrap" style="gap:6px;align-items:center"></div><div class="seg" id="rknc" style="min-height:0;padding:2px;margin-top:6px">${[[0, 'รวมเงินเชื่อ'], [1, 'ไม่รวมเงินเชื่อ (จ่ายเงินสด/โอน)']].map(([k, n]) => `<button data-n="${k}" style="min-height:32px;padding:0 10px;white-space:nowrap">${n}</button>`).join('')}</div><div class="tiny muted" id="rkps" style="margin-top:4px"></div></div>
      <div class="grid2"><label class="f"><span>จำนวนอันดับ</span><select class="in" id="rkn">${[3, 5, 10, 15, 20, 25, 30].map(n => `<option value="${n}">${n} อันดับ</option>`).join('')}</select></label>
      <label class="f"><span>ฟอนต์</span><select class="in" id="rkf"><option value="kanit">Kanit</option><option value="prompt">Prompt</option><option value="mitr">Mitr</option></select></label></div>
      <label class="f"><span>หัวข้อ ({n} = จำนวนอันดับ · เว้นว่าง = อัตโนมัติ)</span><input autocomplete="off" class="in" id="rkh" placeholder="{n} อันดับลูกค้าแต้มสูงสุด"></label>
      <label class="f"><span>ข้อความรอง (เลือกช่วงเวลา → แสดงช่วงเวลาแทน · ใส่ {period} เพื่อวางช่วงเวลาเอง)</span><input autocomplete="off" class="in" id="rks" placeholder="สะสมแต้มทุกการช้อป"></label>
      <label class="f"><span>ข้อความท้ายภาพ ({date} = วันที่วันนี้)</span><input autocomplete="off" class="in" id="rkft" placeholder="ข้อมูล ณ วันที่ {date}"></label>
      <label class="row small" style="gap:8px;margin:4px 0"><input type="checkbox" id="rkp"> เติม “คุณ” หน้าชื่อ</label>
      <label class="row small" style="gap:8px;margin:4px 0 10px"><input type="checkbox" id="rk1"> แสดงเฉพาะชื่อต้น (ไม่แสดงนามสกุล)</label>
      <div class="small" style="font-weight:600;margin-bottom:6px">ภาพพื้นหลัง</div>
      <div class="row wrap" style="gap:8px"><label class="btn ghost sm">🖼 เปลี่ยนภาพพื้นหลัง<input type="file" id="rkbg" accept="image/*" hidden></label><button class="btn ghost sm" id="rkbd">ใช้พื้นหลังเริ่มต้น</button></div>
      <div class="tiny muted" style="margin:4px 0 12px">แนะนำภาพแนวตั้ง 1024×1536 (2:3) ส่วนบนและล่างมีลวดลาย ตรงกลางเว้นว่าง</div>
      <div class="grid2"><button class="btn green" id="rkdl">⬇ ดาวน์โหลด JPG</button><button class="btn" id="rksh" style="background:#1877F2">📤 แชร์ (Facebook/LINE)</button><button class="btn ghost" id="rkfs">⛶ เต็มจอ (แคปหน้าจอ)</button><button class="btn ghost" id="rkpng">⬇ PNG</button><button class="btn ghost" id="rkpr">🖨 พิมพ์</button><button class="btn ghost" id="rksv">${own ? '💾 บันทึกการตั้งค่า' : '💾 จำการตั้งค่าในเครื่องนี้'}</button></div>
      <div class="tiny muted" style="margin-top:8px">โพสต์ Facebook: กด “ดาวน์โหลด JPG” หรือ “แชร์” (มือถือเลือกแอป Facebook ได้เลย) · หรือกด “เต็มจอ” แล้วแคปหน้าจอ (แตะ 1 ครั้งเพื่อปิด)</div></div></div>`;
  const cv = $('#rkc', el);
  // v2.7.38: ยอดซื้อตามช่วงเดือน (ช่วงเวลาเดียวกับหน้าฐานลูกค้า)
  let per = SPR.cur(), pmap = null, perr = '', noCr = !!LS.get('custNoCr', false);   // v2.7.42: ไม่รวมเงินเชื่อ (ใช้ค่าเดียวกับหน้าฐานลูกค้า)
  const perL = () => { const r = SPR.range(per); return !r ? '' : /^y:/.test(per) ? 'ประจำปี ' + (+per.slice(2) + 543) : r[0] === r[1] ? 'ประจำเดือน' + SPR.mName(r[0], 1) : 'ช่วง ' + SPR.label(per, 1); };
  const pick = () => {
    const nc = o.type === 'spent' && noCr && pmap, byPer = o.type === 'spent' && (per !== 'all' || nc) && pmap, v = c => nc ? (pmap[c.id] || {}).cash || 0 : byPer ? (pmap[c.id] || {}).spent || 0 : num(o.type === 'spent' ? c.totalSpent : c.points);
    o.perLabel = byPer ? [per !== 'all' ? perL() : '', nc ? 'นับเฉพาะที่จ่ายเงินสด/โอน' : ''].filter(Boolean).join(' · ') : '';
    const all = (S.customers || []).filter(c => v(c) > 0).map(c => byPer ? { ...c, totalSpent: v(c) } : c);
    all.sort((a, b) => num(o.type === 'spent' ? b.totalSpent : b.points) - num(o.type === 'spent' ? a.totalSpent : a.points)); return all.slice(0, o.n); };
  const loadPer = async () => { pmap = null; perr = ''; if (per === 'all' && !(noCr && o.type === 'spent')) return; const k = per; $('#rkps', el).textContent = '⟳ กำลังคำนวณยอดซื้อ…'; try { const m = await SPR.get(k); if (k === per) pmap = m; } catch (e) { perr = e.offline ? 'ออฟไลน์ — ดูยอดตามเดือนไม่ได้ (ใช้ยอดสะสมทั้งหมด)' : e.message; } if (el.isConnected && $('#rkps', el)) $('#rkps', el).innerHTML = perr ? `<span style="color:var(--red)">${esc(perr)}</span>` : ''; };
  let tm = 0, busyDraw = false, again = false;
  const draw = async () => { if (busyDraw) { again = true; return; } busyDraw = true; const L = pick(); await rankDraw(cv, L, o); busyDraw = false; const st = $('#rkst', el); if (st) st.textContent = `${L.length} คน${L.length < o.n ? ` (มีลูกค้าที่มี${o.type === 'spent' ? 'ยอดซื้อ' : 'แต้ม'}${o.perLabel ? 'ในช่วงนี้' : ''}แค่ ${L.length} คน)` : ''}`; if (again) { again = false; draw(); } };
  const soon = () => { clearTimeout(tm); tm = setTimeout(draw, 250); };
  const sync = () => { $('#rkpw', el).style.display = o.type === 'spent' ? '' : 'none'; $$('#rkt button', el).forEach(b => b.classList.toggle('on', b.dataset.t === o.type)); $('#rkh', el).placeholder = `{n} อันดับลูกค้า${o.type === 'spent' ? 'ยอดซื้อสูงสุด' : 'แต้มสูงสุด'}`; $('#rks', el).placeholder = o.type === 'spent' ? 'ขอบคุณที่อุดหนุนร้านเมย์เสมอมา' : 'สะสมแต้มทุกการช้อป'; };
  $('#rkn', el).value = String(o.n); $('#rkf', el).value = o.font; $('#rkh', el).value = o.title; $('#rks', el).value = o.sub; $('#rkft', el).value = o.foot; $('#rkp', el).checked = o.prefix; $('#rk1', el).checked = o.first; sync();
  $$('#rkt button', el).forEach(b => b.onclick = async () => { o.type = b.dataset.t; sync(); if (o.type === 'spent' && !pmap && (per !== 'all' || noCr)) await loadPer(); draw(); });
  SPR.ui($('#rkpb', el), per, async v => { per = v; await loadPer(); if (S.view === 'rank') draw(); });
  const ncSync = () => $$('#rknc [data-n]', el).forEach(b => b.classList.toggle('on', +b.dataset.n === +noCr)); ncSync();
  $$('#rknc [data-n]', el).forEach(b => b.onclick = async () => { noCr = b.dataset.n === '1'; LS.set('custNoCr', noCr); ncSync(); await loadPer(); if (S.view === 'rank') draw(); });
  $('#rkn', el).onchange = e => { o.n = +e.target.value; draw(); };
  $('#rkf', el).onchange = e => { o.font = e.target.value; draw(); };
  [['rkh', 'title'], ['rks', 'sub'], ['rkft', 'foot']].forEach(([id, k]) => $('#' + id, el).oninput = e => { o[k] = e.target.value.trim(); soon(); });
  $('#rkp', el).onchange = e => { o.prefix = e.target.checked; draw(); };
  $('#rk1', el).onchange = e => { o.first = e.target.checked; draw(); };
  $('#rkbg', el).onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      busy(1, 'กำลังเตรียมภาพ...'); const im = await loadImg(URL.createObjectURL(f)), sc = Math.min(1, 1024 / im.width, 1536 / im.height), c2 = document.createElement('canvas');
      c2.width = Math.round(im.width * sc); c2.height = Math.round(im.height * sc); const g = c2.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c2.width, c2.height); g.drawImage(im, 0, 0, c2.width, c2.height);
      const du = c2.toDataURL('image/jpeg', .88);
      if (S.apiUrl) { const up = await api('upload', { kind: 'ad', name: f.name, mime: 'image/jpeg', base64: du }); await AdFiles.put(up.fileId, du); o.bgId = up.fileId; }
      else { o.bgId = ''; toast('โหมดทดลอง: ใช้ภาพนี้ชั่วคราว', 0); const u = URL.createObjectURL(await (await fetch(du)).blob()); window.AdFiles && (AdFiles.urls.__rk = u); o.bgId = '__rk'; }
      busy(0); draw(); toast('เปลี่ยนพื้นหลังแล้ว — กดบันทึกการตั้งค่าเพื่อใช้ครั้งต่อไป');
    } catch (er) { busy(0); toast(er.message, 1); }
  };
  $('#rkbd', el).onclick = () => { o.bgId = ''; draw(); };
  const fname = ext => `อันดับลูกค้า_${o.type === 'spent' ? 'ยอดซื้อ' + (o.perLabel ? '_' + SPR.label(per).replace(/[\s.–]+/g, '') : '') : 'แต้ม'}_${todayISO()}.${ext}`;
  const jpg = () => new Promise(r => cv.toBlob(r, 'image/jpeg', .92));
  $('#rkdl', el).onclick = async () => { download(fname('jpg'), await jpg()); toast('ดาวน์โหลดภาพ JPG แล้ว — โพสต์ Facebook ได้เลย'); };
  $('#rkpng', el).onclick = () => cv.toBlob(b => download(fname('png'), b), 'image/png');
  $('#rksh', el).onclick = async () => {
    try {
      const f = new File([await jpg()], fname('jpg'), { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: 'อันดับลูกค้า ร้านเมย์ มินิมาร์ท' });
      else { download(fname('jpg'), f); toast('เครื่องนี้แชร์ตรงไม่ได้ — ดาวน์โหลดภาพให้แล้ว นำไปโพสต์ได้เลย', 0, 4000); }
    } catch (e) { if (e.name !== 'AbortError') toast(e.message, 1); }
  };
  $('#rkpr', el).onclick = () => { const w = open('', '_blank'); if (!w) return toast('เบราว์เซอร์บล็อกหน้าต่างใหม่', 1); w.document.write(`<title>อันดับลูกค้า</title><style>@page{size:A4 portrait;margin:8mm}body{margin:0;text-align:center}img{max-width:100%;max-height:100vh}</style><img src="${cv.toDataURL('image/png')}" onload="setTimeout(()=>print(),200)">`); w.document.close(); };
  // เต็มจอสำหรับแคปหน้าจอ: พื้นสีขาว ไม่มีปุ่มบังภาพ · แตะ 1 ครั้งเพื่อปิด
  $('#rkfs', el).onclick = () => { const ov = document.createElement('div'); ov.className = 'rkfull'; ov.innerHTML = `<img src="${cv.toDataURL('image/jpeg', .95)}" alt="อันดับลูกค้า">`; ov.onclick = () => { ov.remove(); try { document.fullscreenElement && document.exitFullscreen(); } catch (e) { } }; document.body.appendChild(ov); try { ov.requestFullscreen && ov.requestFullscreen().catch(() => { }); } catch (e) { } toast('แคปหน้าจอได้เลย · แตะ 1 ครั้งเพื่อปิด', 0, 2200); };
  $('#rksv', el).onclick = async () => {
    const keep = { type: o.type, n: o.n, title: o.title, sub: o.sub, prefix: o.prefix, first: o.first, font: o.font, foot: o.foot, bgId: o.bgId === '__rk' ? '' : o.bgId };
    if (!own) { LS.set('rankCfgLocal', keep); return toast('จำการตั้งค่าในเครื่องนี้แล้ว'); }
    try { busy(1); LS.del('rankCfgLocal'); await saveSetting('rankCfg', keep); busy(0); toast('บันทึกแล้ว — ใช้ได้ทุกเครื่อง'); } catch (er) { busy(0); toast(er.message, 1); }
  };
  await loadCustomers(true).catch(() => { }); if (el.isConnected) draw();
  if (per !== 'all' || (noCr && o.type === 'spent')) { await loadPer(); if (el.isConnected && S.view === 'rank') draw(); }
};


/* ---------- รหัส PIN: เจ้าของกิจการดูได้ (ถอดจากสำเนาเข้ารหัสบนเซิร์ฟเวอร์) ---------- */
const PINV = { map: null, ap: '', apSet: false, until: 0, t: 0 };
const pinsShown = () => !!PINV.map && Date.now() < PINV.until;
async function revealPins() {
  if (!isOwner()) return false;
  const pin = await ownerPinDlg('ยืนยันรหัสเจ้าของกิจการ เพื่อดูรหัส PIN ของทุกคน');
  if (!pin) return false;
  try {
    busy(1); const r = await api('revealPins', { ownerPin: pin }); busy(0);
    PINV.map = {}; (r.users || []).forEach(u => PINV.map[u.id] = u.pin || ''); PINV.ap = r.approve || ''; PINV.apSet = !!r.approveSet; PINV.until = Date.now() + 60000;
    return true;
  } catch (e) { busy(0); toast(e.message, 1); return false; }
}
(function () { const st = document.createElement('style'); st.textContent = `.pinv{font-family:var(--fh);font-size:20px;letter-spacing:4px;background:#FFF7E6;color:#6B4000;border-radius:8px;padding:1px 8px;font-variant-numeric:tabular-nums}.pinh{color:var(--ink3);letter-spacing:3px;font-size:13px}`; document.head.appendChild(st); })();
