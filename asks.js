/* =========================================================
   จดของที่ลูกค้าถามหา (v2.7.11)
   · หน้าขาย: ปุ่ม 📝 บนแถบบน / ☰ / ค้นหาไม่เจอ → จดชื่อสินค้า จำนวน หมายเหตุ (ในเครื่องทันที ส่ง Google เบื้องหลัง)
   · เจ้าของ: การ์ดแจ้งเตือนหน้าหลัก (วันนี้/7 วัน) · หน้า "ลูกค้าถามหา" สรุปอันดับตามช่วงวันที่ · ทำเครื่องหมาย สั่งแล้ว/มีขายแล้ว/ไม่สั่ง
   · แสดงป้าย "ถามหา N" ในหน้าวางแผนสั่งของ · เปิด/ปิดที่ ตั้งค่า › ฟีเจอร์ (askfor)
   ========================================================= */
'use strict';
const akNow = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 19);   // เวลาไทย (รูปแบบเดียวกับตารางอื่น)
const akT = s => s ? thDate(String(s).slice(0, 10)) + (String(s).length > 10 ? ' ' + String(s).slice(11, 16) + ' น.' : '') : '-';
const Asks = {
  ST: { open: ['รอจัดการ', 'amber'], ordered: ['สั่งแล้ว', 'blue'], done: ['มีขายแล้ว', 'green'], no: ['ไม่สั่ง', 'gray'] },
  on() { return typeof feat !== 'function' || feat('askfor'); },
  cache() { return LS.get('asksCache', []); },
  setCache(L) { LS.set('asksCache', L.slice(0, 1500)); },
  key: r => r.sku ? 's:' + r.sku : 'n:' + norm(r.name || ''),
  pending() { return new Set(window.ProdQ ? ProdQ.list.filter(x => x.k === 'tbl' && x.table === 'Asks').map(x => x.sku) : []); },
  // รายการทั้งหมด: Google + ที่จดในเครื่องแต่ยังไม่ส่ง (ทับด้วยของในเครื่องที่ใหม่กว่า)
  async all(force) {
    let rows = this.cache();
    if (force || !this._at || Date.now() - this._at > 60e3) {
      try { const r = await quick(loadTable('Asks'), force ? 8000 : 2500, null); if (r) { const pend = this.pending(), by = {}; r.forEach(x => by[x.id] = x); rows.filter(x => pend.has(x.id)).forEach(x => by[x.id] = x); rows = Object.values(by).sort((a, b) => String(b.at || b.date).localeCompare(String(a.at || a.date))); this.setCache(rows); this._at = Date.now(); } } catch (e) { }
    }
    return rows.sort((a, b) => String(b.at || b.date).localeCompare(String(a.at || a.date)));
  },
  save(row) {
    row = { ...row, updatedAt: akNow() };
    const L = this.cache(), i = L.findIndex(x => x.id === row.id); if (i >= 0) L[i] = { ...L[i], ...row }; else L.unshift(row); this.setCache(L);
    if (window.ProdQ) ProdQ.add([{ k: 'tbl', sku: row.id, table: 'Asks', row }]);
    document.dispatchEvent(new Event('mm:asks'));
  },
  add(name, qty, note, sku) {
    name = String(name || '').trim(); if (!name) return null;
    const u = S.user || {}, row = { id: Logic.uid('AK'), date: todayISO(), at: akNow(), name, sku: sku || '', qty: String(Math.max(1, num(qty) || 1)), note: note || '', by: u.name || u.username || '', status: 'open', doneAt: '' };
    this.save(row);
    const k = this.key(row), today = this.cache().filter(x => x.date === row.date && this.key(x) === k).length;
    toast(`📝 จดแล้ว: ${name}${today > 1 ? ` · วันนี้ถามหา ${today} ครั้ง` : ''}`);
    return row;
  },
  // รวมตามสินค้า: จำนวนครั้ง · จำนวนชิ้นรวม · ถามล่าสุด · สถานะล่าสุด
  group(rows) {
    const G = {};
    rows.forEach(r => { const k = this.key(r), g = G[k] || (G[k] = { k, name: r.name, sku: r.sku, n: 0, qty: 0, last: '', rows: [], open: 0, by: new Set(), notes: [] });
      g.n++; g.qty += num(r.qty) || 1; g.rows.push(r); if (String(r.at || r.date) > g.last) { g.last = String(r.at || r.date); g.name = r.name; }
      if (r.status === 'open' || !r.status) g.open++; if (r.by) g.by.add(r.by); if (r.note) g.notes.push(r.note); });
    return Object.values(G).map(g => { const st = g.rows.slice().sort((a, b) => String(b.updatedAt || b.at).localeCompare(String(a.updatedAt || a.at)))[0].status || 'open'; return { ...g, st: g.open ? 'open' : st }; })
      .sort((a, b) => (a.st === 'open' ? 0 : 1) - (b.st === 'open' ? 0 : 1) || b.n - a.n || b.last.localeCompare(a.last));
  },
  // แผนที่ sku → จำนวนครั้งที่ถามหา (ยังเปิดอยู่ 30 วันล่าสุด) สำหรับหน้าวางแผนสั่งของ
  skuMap() { const from = addDays(todayISO(), -29), M = {}; this.cache().forEach(r => { if (r.sku && r.date >= from && (r.status === 'open' || !r.status)) M[r.sku] = (M[r.sku] || 0) + 1; }); return M; },

  // ---------- หน้าต่างจดบนหน้าขาย ----------
  sheet(prefill) {
    if (!this.on()) return toast('ฟีเจอร์จดของที่ลูกค้าถามหาปิดอยู่ (ตั้งค่า › ฟีเจอร์)', 1);
    let sku = '', qty = 1;
    this.all().catch(() => { });   // ดึงของเครื่องอื่นมาไว้ (ปุ่ม "ถามบ่อย" ครั้งถัดไป)
    const top = this.group(this.cache().filter(r => r.date >= addDays(todayISO(), -29))).slice(0, 12);
    const ov = sheet('📝 ลูกค้าถามหา', `
      <div class="small muted" style="margin-bottom:8px">จดสินค้าที่ลูกค้าถามแต่ร้านไม่มี/ของหมด — เจ้าของร้านจะเห็นในหน้าหลักและรายงาน</div>
      <label class="f"><span>ลูกค้าถามหาอะไร</span><input class="in" id="akn" placeholder="เช่น ยาสีฟัน Colgate 150g / ถ่านไฟฉาย AA" autocomplete="off" value="${esc(prefill || '')}" style="font-size:19px"></label>
      <div id="aks" class="list" style="margin:-4px 0 8px"></div>
      <div class="row" style="gap:10px;align-items:center;margin-bottom:8px"><span class="small grow">จำนวนที่ลูกค้าต้องการ</span><button class="btn ghost" id="akm" style="min-width:52px;font-size:22px">−</button><b id="akq" style="font-size:24px;min-width:36px;text-align:center">1</b><button class="btn ghost" id="akp" style="min-width:52px;font-size:22px">+</button></div>
      <label class="f"><span>หมายเหตุ (ไม่บังคับ)</span><input class="in" id="akt" placeholder="ยี่ห้อ / ขนาด / สี / เบอร์โทรลูกค้า" autocomplete="off"></label>
      ${top.length ? `<div class="small muted" style="margin:6px 0 4px">ถามบ่อย 30 วัน — แตะเพื่อจดเพิ่ม +1</div><div class="chips" style="flex-wrap:wrap">${top.map((g, i) => `<button class="chip" data-tg="${i}">${esc(g.name)} <b>×${g.n}</b></button>`).join('')}</div>` : ''}`,
      `<button class="btn grow green" id="aksv">${I(IC.check, 18)} จดไว้</button>`, { sticky: true });
    const nm = $('#akn', ov), sg = $('#aks', ov);
    const paintQ = () => { $('#akq', ov).textContent = qty; };
    $('#akm', ov).onclick = () => { qty = Math.max(1, qty - 1); paintQ(); }; $('#akp', ov).onclick = () => { qty++; paintQ(); };
    let t = 0; nm.oninput = () => { sku = ''; clearTimeout(t); t = setTimeout(() => {
      const q = nm.value.trim(); if (q.length < 2 || typeof searchProducts !== 'function') { sg.innerHTML = ''; return; }
      const L = searchProducts(q).slice(0, 4);
      sg.innerHTML = L.map(p => `<div class="item" data-ps="${esc(p.sku)}" style="padding:6px 8px">${pthumb(p, 34)}<div class="grow" style="min-width:0"><div class="t" style="font-size:15px">${esc(p.name)}</div><div class="m">มีในระบบ · คงเหลือ ${num(p.stock)}${p.available === 'N' ? ' · ปิดขาย' : ''}</div></div><span class="tag gray">เลือก</span></div>`).join('');
      $$('[data-ps]', sg).forEach(x => x.onclick = () => { const p = IDX.bySku[x.dataset.ps]; if (!p) return; sku = p.sku; nm.value = p.name; sg.innerHTML = `<div class="tiny" style="color:var(--green);padding:2px 4px">✓ สินค้าในระบบ (ของหมด/ไม่มีหน้าร้าน)</div>`; });
    }, 180); };
    $$('[data-tg]', ov).forEach(b => b.onclick = () => { const g = top[+b.dataset.tg]; this.add(g.name, 1, '', g.sku); ov.remove(); });
    $('#aksv', ov).onclick = () => { if (!nm.value.trim()) { if (!touchUI()) nm.focus(); return toast('ใส่ชื่อสินค้าที่ลูกค้าถามหา', 1); } this.add(nm.value, qty, $('#akt', ov).value.trim(), sku); ov.remove(); };
    if (!touchUI()) setTimeout(() => nm.focus(), 50);
    return ov;
  },

  // ---------- การ์ดหน้าหลักเจ้าของ ----------
  async home(box) {
    if (!box || !this.on()) return;
    const paint = rows => {
      if (!box.isConnected) return;
      const t = todayISO(), w7 = addDays(t, -6), today = rows.filter(r => r.date === t), open7 = rows.filter(r => r.date >= w7 && (r.status === 'open' || !r.status));
      if (!today.length && !open7.length) { box.innerHTML = ''; return; }
      const g = this.group(today.length ? today : open7).slice(0, 3);
      box.innerHTML = `<div class="card ask-h" style="cursor:pointer"><div class="ic2">📝</div><div class="grow" style="min-width:0"><b>${today.length ? `วันนี้ลูกค้าถามหา ${today.length} ครั้ง` : `ลูกค้าถามหา 7 วัน (ยังไม่จัดการ) ${open7.length} ครั้ง`}</b>
        <div class="small muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${g.map(x => `${esc(x.name)} ×${x.n}`).join(' · ')}</div></div><span class="muted">›</span></div>`;
      $('.ask-h', box).onclick = () => go('asks');
    };
    paint(this.cache()); paint(await this.all());
  },

  // ---------- การ์ดสรุปในหน้ารายงาน (ตามช่วงวันที่ที่เลือก) ----------
  async reportCard(box, from, to) {
    if (!box || !this.on()) return;
    const rows = (await this.all()).filter(r => r.date >= from && r.date <= to);
    if (!box.isConnected) return;
    const g = this.group(rows).slice(0, 5);
    box.innerHTML = `<div class="card"><div class="row"><h3 class="grow">📝 ลูกค้าถามหา</h3><a href="#" id="akall" class="small">ดูทั้งหมด ›</a></div>${g.length ? g.map((x, i) => `<div class="kv"><span>${i + 1}. ${esc(x.name)}${x.sku ? '' : ' <span class="tag gray" style="padding:0 6px">ไม่มีในระบบ</span>'}</span><b>${x.n} ครั้ง</b></div>`).join('') + `<div class="tiny muted" style="margin-top:6px">รวม ${rows.length} ครั้ง · ${this.group(rows).length} รายการ</div>` : '<div class="empty small">ช่วงนี้ยังไม่มีการจด</div>'}</div>`;
    $('#akall', box).onclick = e => { e.preventDefault(); S.akR = { from, to }; go('asks'); };
  }
};
window.Asks = Asks;

// ---------- หน้า "ลูกค้าถามหา" (เจ้าของ) ----------
VIEWS.asks = async el => {
  if (ownerOnly(el)) return;
  const R = S.akR || (S.akR = { r: '30d' }); if (!R.from) { R.r = R.r || '30d'; const x = (RANGES.find(y => y[0] === R.r) || RANGES[0])[2]; if (x) [R.from, R.to] = x(); }
  let F = S.akF || (S.akF = { st: 'open' });
  el.innerHTML = vhead('ลูกค้าถามหา', `<button class="btn sm" id="akadd">${I(IC.plus, 16)} จด</button>`, 'reports') + `<div id="akrp"></div><div id="akb"><div class="card center"><span class="spin dark"></span></div></div>`;
  $('#akadd', el).onclick = () => Asks.sheet();
  const draw = async force => {
    const box = $('#akb', el); if (!box) return;
    const all = (await Asks.all(force)).filter(r => r.date >= R.from && r.date <= R.to);
    if (!el.isConnected) return;
    const G = Asks.group(all), cnt = k => G.filter(g => g.st === k).length, list = F.st === 'all' ? G : G.filter(g => g.st === F.st);
    box.innerHTML = `<div class="card small" style="line-height:1.6">ช่วง ${thDate(R.from)} – ${thDate(R.to)} · ถามหา <b>${all.length}</b> ครั้ง · <b>${G.length}</b> รายการ · ไม่มีในระบบ <b>${G.filter(g => !g.sku).length}</b> · มีในระบบแต่ของหมด <b>${G.filter(g => g.sku).length}</b></div>
      <div class="seg" id="akst" style="margin-bottom:8px;overflow-x:auto">${[['open', `รอจัดการ (${cnt('open')})`], ['ordered', `สั่งแล้ว (${cnt('ordered')})`], ['done', `มีขายแล้ว (${cnt('done')})`], ['no', `ไม่สั่ง (${cnt('no')})`], ['all', 'ทั้งหมด']].map(([k, t]) => `<button data-s="${k}" class="${F.st === k ? 'on' : ''}" style="white-space:nowrap">${t}</button>`).join('')}</div>
      ${list.length ? `<div class="list">${list.map((g, i) => { const p = g.sku && IDX.bySku[g.sku], [stt, stc] = Asks.ST[g.st] || Asks.ST.open; return `<div class="item ak-r" data-g="${i}">${p ? `<span data-pinfo="${esc(p.sku)}">${pthumb(p, 44)}</span>` : '<div class="av" style="font-size:22px">❓</div>'}
        <div class="grow" style="min-width:0"><div class="t">${i + 1}. ${esc(g.name)}</div><div class="m">${p ? `มีในระบบ · คงเหลือ ${num(p.stock)}` : '<span style="color:#C25E00">ยังไม่มีในระบบ</span>'} · ล่าสุด ${akT(g.last)}${g.notes.length ? ' · ' + esc(g.notes.slice(0, 2).join(' / ')) : ''}</div><div class="tiny"><span class="tag ${stc}">${stt}</span> จดโดย ${esc([...g.by].slice(0, 3).join(', '))}</div></div>
        <div class="right" style="flex:none"><div style="font-size:22px;font-weight:800">${g.n}</div><div class="tiny muted">ครั้ง${g.qty > g.n ? ` · ${g.qty} ชิ้น` : ''}</div></div></div>`; }).join('')}</div>` : '<div class="card empty">ไม่มีรายการ</div>'}
      <button class="btn ghost block" id="akx" style="margin-top:10px">ส่งออก CSV</button>`;
    $$('#akst button', box).forEach(b => b.onclick = () => { F.st = b.dataset.s; draw(); });
    $('#akx', box).onclick = () => download(`customer_asks_${R.from}_${R.to}.csv`, toCSV([['สินค้า', 'มีในระบบ', 'จำนวนครั้ง', 'จำนวนชิ้น', 'ถามล่าสุด', 'สถานะ', 'หมายเหตุ']].concat(G.map(g => [g.name, g.sku ? 'มี' : 'ไม่มี', g.n, g.qty, g.last.slice(0, 16).replace('T', ' '), (Asks.ST[g.st] || [])[0], g.notes.join(' / ')]))));
    $$('.ak-r', box).forEach(r => r.onclick = e => {
      if (e.target.closest('[data-pinfo]')) return;
      const g = list[+r.dataset.g], p = g.sku && IDX.bySku[g.sku];
      const ov = sheet(esc(g.name), `<div class="small" style="margin-bottom:8px">ถามหา <b>${g.n}</b> ครั้ง${g.qty > g.n ? ` · ${g.qty} ชิ้น` : ''} · ${p ? 'มีในระบบ (ของหมด/ไม่พอ)' : 'ยังไม่มีในระบบ'}</div>
        <div class="list" style="max-height:34vh;overflow:auto;margin-bottom:10px">${g.rows.map(x => `<div class="item" style="cursor:default"><div class="grow"><div class="t" style="font-size:14px">${esc(akT(x.at || x.date))} · ${esc(x.by || '')}</div>${x.note ? `<div class="m">${esc(x.note)}</div>` : ''}</div><span class="tiny">×${num(x.qty) || 1}</span></div>`).join('')}</div>
        <div class="grid2"><button class="btn" data-a="ordered">🛒 สั่งแล้ว</button><button class="btn green" data-a="done">✔ มีขายแล้ว</button><button class="btn ghost" data-a="no">✕ ไม่สั่ง</button><button class="btn ghost" data-a="open">↺ รอจัดการ</button></div>
        <div class="grid2" style="margin-top:8px">${p ? `<button class="btn ghost" id="akpi">📦 ดูสินค้า</button>` : `<button class="btn ghost" id="aknew">＋ สร้างสินค้าใหม่</button>`}<button class="btn ghost" id="akdel" style="color:var(--red)">🗑 ลบ</button></div>`);
      $$('[data-a]', ov).forEach(b => b.onclick = () => { const st = b.dataset.a, at = akNow(); g.rows.forEach(x => Asks.save({ ...x, status: st, doneAt: st === 'open' ? '' : at })); ov.remove(); toast('บันทึกแล้ว'); draw(); });
      const pi = $('#akpi', ov); if (pi) pi.onclick = () => { ov.remove(); productCard(p); };
      const nw = $('#aknew', ov); if (nw) nw.onclick = () => { ov.remove(); editProduct({ name: g.name }); };
      $('#akdel', ov).onclick = async () => { if (!(await confirmDlg(`ลบการจด "${g.name}" ทั้ง ${g.n} ครั้ง?`, 'ลบ'))) return; const ids = g.rows.map(x => x.id); Asks.setCache(Asks.cache().filter(x => !ids.includes(x.id))); try { await api('remove', { table: 'Asks', ids }); } catch (er) { toast(er.message, 1); } ov.remove(); draw(); };
    });
  };
  rangePicker($('#akrp', el), R, () => draw(true));
  draw();
  const re = () => { if (S.view !== 'asks' || !$('#akb', el)) return document.removeEventListener('mm:asks', re); draw(); }; document.addEventListener('mm:asks', re);
};
(function () { const st = document.createElement('style'); st.textContent = `.ask-h{display:flex;gap:12px;align-items:center;border-left:4px solid #F08C00}.ask-h .ic2{width:44px;height:44px;border-radius:13px;background:#FFF3DC;display:flex;align-items:center;justify-content:center;font-size:24px;flex:none}html.dark .ask-h .ic2{background:#3A2E14}`; document.head.appendChild(st); })();
