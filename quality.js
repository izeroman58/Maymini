/* =========================================================
   ความครบถ้วนของข้อมูล — วัดว่าข้อมูลร้านพร้อมแค่ไหน และพาไปแก้ทีละจุด
   ========================================================= */
'use strict';
VIEWS.dataquality = async el => {
  if (ownerOnly(el)) return;
  el.innerHTML = vhead('ความครบถ้วนของข้อมูล', '', 'more') + '<div id="dq"></div>';
  if (!S.products.length) { try { await quick(loadProducts(), 1500); } catch (e) { } } else loadProducts().catch(() => { });
  const [orders, receipts, sales] = await Promise.all([
    quick(fetchOrders(addDays(todayISO(), -29), todayISO()), 700, []),
    quick(loadTable('Receipts'), 700, []), quick(loadTable('Sales'), 700, [])
  ]);
  const P = S.products.filter(p => p.available !== 'N'), N = P.length || 1;
  const isVar = p => !num(p.price);
  const fixed = P.filter(p => !isVar(p));
  const hasCost = fixed.filter(p => num(p.cost) > 0 || num(p.costPct) > 0), hasBar = P.filter(p => p.barcode), hasCat = P.filter(p => p.category), track = P.filter(p => p.trackStock === 'Y');
  const below = fixed.filter(p => num(p.cost) > 0 && num(p.cost) >= num(p.price)), neg = track.filter(p => num(p.stock) < 0), vars = P.filter(isVar);
  const pct = (a, b) => b ? a / b * 100 : 0;
  // จากยอดขาย POS 30 วัน
  let sold = {}, soldTot = 0, varAmt = 0, noCostAmt = 0;
  orders.filter(o => o.status === 'sale' || o.status === 'refunded').forEach(o => o._items.forEach(it => {
    const amt = num(it.qty) * num(it.price), p = IDX.bySku[it.sku];
    soldTot += amt; sold[it.sku] = (sold[it.sku] || 0) + amt;
    if (!p || isVar(p)) varAmt += amt; else if (!num(p.cost) && !num(p.costPct)) noCostAmt += amt;
  }));
  const hasPOS = soldTot > 0;
  // ใบเสร็จร้านส่ง เดือนนี้
  const ym = todayISO().slice(0, 7), rcM = receipts.filter(r => String(r.date).startsWith(ym)), rcImg = rcM.filter(r => r.fileUrl);
  // ต้นทุน/ยอดขาย ที่นำเข้า 12 เดือนล่าสุด
  const last12 = sales.filter(r => r.cost !== '' && r.cost != null && num(r.amount)).sort((a, b) => String(b.date).localeCompare(a.date)).slice(0, 12);
  const costRatio = last12.length ? last12.reduce((s, r) => s + num(r.cost), 0) / last12.reduce((s, r) => s + num(r.amount), 0) * 100 : null;
  // คะแนน
  const parts = [
    ['ต้นทุนสินค้า', pct(hasCost.length, fixed.length), 35],
    ['บาร์โค้ด', pct(hasBar.length, N), 20],
    ['นับสต็อก', pct(track.length, N), 15],
    ['หมวดหมู่', pct(hasCat.length, N), 10],
    ['ใบเสร็จร้านส่งมีรูป', rcM.length ? pct(rcImg.length, rcM.length) : 0, 10],
    ['ขายผ่านปุ่มระบุราคาน้อย', hasPOS ? 100 - pct(varAmt, soldTot) : pct(fixed.length, N), 10]
  ];
  const score = Math.round(parts.reduce((s, p) => s + p[1] * p[2], 0) / 100);
  // ประวัติคะแนน (บันทึกวันละครั้ง)
  let hist = []; try { hist = JSON.parse(S.settings.dqHistory || '[]'); } catch (e) { }
  if (!hist.length || hist[hist.length - 1].d !== todayISO()) {
    hist = hist.filter(h => h.d !== todayISO()).concat([{ d: todayISO(), s: score, c: Math.round(pct(hasCost.length, fixed.length)), b: Math.round(pct(hasBar.length, N)) }]).slice(-60);
    saveSetting('dqHistory', hist).catch(() => { });
  }
  const prev = hist.filter(h => h.d <= addDays(todayISO(), -7)).pop();
  const bar = (label, v, sub, color) => `<div style="margin-bottom:12px"><div class="row small"><span class="grow">${label}</span><b>${v.toFixed(0)}%</b></div><div class="prog" style="margin:4px 0"><i style="width:${Math.min(100, v)}%;background:${color || (v >= 80 ? 'var(--green)' : v >= 50 ? 'var(--amber)' : 'var(--red)')}"></i></div>${sub ? `<div class="tiny muted">${sub}</div>` : ''}</div>`;
  const ring = `<svg width="120" height="120" viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" fill="none" style="stroke:var(--line)" stroke-width="12"/><circle cx="60" cy="60" r="50" fill="none" stroke="${score >= 80 ? '#0B8A3E' : score >= 50 ? '#E09A00' : '#D6001C'}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${score * 3.1416} 400" transform="rotate(-90 60 60)"/><text x="60" y="70" text-anchor="middle" font-size="34" font-weight="700" style="fill:var(--ink);font-family:var(--fh)">${score}</text></svg>`;
  // งานที่ควรทำ (เรียงตามผลกระทบ)
  const todo = [];
  if (hasCost.length < fixed.length) todo.push(['red', `เติมต้นทุน ${fixed.length - hasCost.length} รายการ`, hasPOS && noCostAmt ? `สินค้าที่ไม่มีต้นทุนขายไป ${baht(noCostAmt)} ใน 30 วัน — กำไรในรายงานจึงสูงเกินจริง` : 'ใช้ตารางด้านล่าง หรือถ่ายใบเสร็จร้านส่ง (ระบบอัปเดตต้นทุนให้)', '#fill']);
  if (below.length) todo.push(['red', `ราคาขายต่ำกว่า/เท่าต้นทุน ${below.length} รายการ`, below.slice(0, 4).map(p => esc(p.name)).join(', ') + (below.length > 4 ? ' …' : ''), '#below']);
  if (hasPOS && varAmt / soldTot > .1) todo.push(['amber', `ยอดขาย ${pct(varAmt, soldTot).toFixed(0)}% มาจากปุ่ม “ระบุราคา”`, `${baht(varAmt)} ใน 30 วัน ระบบไม่รู้ว่าขายอะไรและไม่มีต้นทุน — สร้างเป็นสินค้าจริงแล้วพิมพ์บาร์โค้ด/ทำปุ่มลัด`, 'barcodesheet']);
  if (!hasPOS && vars.length) todo.push(['amber', `สินค้าแบบระบุราคา ${vars.length} รายการ`, vars.slice(0, 5).map(p => esc(p.name)).join(', ') + ' — ยอดที่ขายผ่านปุ่มเหล่านี้ไม่มีต้นทุน', 'products']);
  if (rcM.length === 0) todo.push(['amber', 'เดือนนี้ยังไม่มีใบเสร็จร้านส่ง', 'ถ่ายรูปทุกใบที่ซื้อของเข้าร้าน: ได้ต้นทุนจริง + หลักฐานหักค่าใช้จ่ายตามจริงตอนยื่นภาษี', 'receipts']);
  if (neg.length) todo.push(['amber', `สต็อกติดลบ ${neg.length} รายการ`, 'มักเกิดจากรับของเข้าไม่ได้บันทึก — ตรวจนับหมวดนั้นใหม่', 'stockcount']);
  if (hasBar.length < N) todo.push(['blue', `ไม่มีบาร์โค้ด ${N - hasBar.length} รายการ`, 'พิมพ์สมุดบาร์โค้ด A4 ไว้หน้าแคชเชียร์ หรือพิมพ์ฉลากติดสินค้า', 'barcodesheet']);
  if (track.length < N * .5) todo.push(['blue', `นับสต็อกแล้ว ${track.length} จาก ${N} รายการ`, 'เริ่มนับทีละหมวด สัปดาห์ละหมวด — เริ่มจากหมวดที่ราคาสูง/หายบ่อย', 'stockcount']);
  if (costRatio != null && costRatio < 50) todo.push(['blue', `ต้นทุนที่บันทึกใน Loyverse 12 เดือนล่าสุด = ${costRatio.toFixed(0)}% ของยอดขาย`, 'ต่ำผิดปกติสำหรับร้านขายของชำ แปลว่ากำไรที่เห็นสูงเกินจริง — จะถูกต้องขึ้นเมื่อเติมต้นทุนครบ', 'sales']);

  $('#dq', el).innerHTML = `
   <div class="card row" style="gap:16px">${ring}<div class="grow"><div class="disp" style="font-size:20px">คะแนนความพร้อมของข้อมูล</div><div class="small muted">${score >= 80 ? 'ดีมาก — ตัวเลขกำไรและภาษีเชื่อถือได้' : score >= 50 ? 'พอใช้ — ตัวเลขกำไรยังคลาดเคลื่อน' : 'ต้องปรับปรุง — กำไร/ต้นทุนในรายงานยังไม่สะท้อนความจริง'}</div>${prev ? `<div class="small" style="margin-top:4px">${score - prev.s >= 0 ? '▲' : '▼'} ${Math.abs(score - prev.s)} คะแนน จากสัปดาห์ก่อน (${prev.s})</div>` : '<div class="tiny muted" style="margin-top:4px">ระบบเก็บคะแนนรายวัน ไว้เทียบความคืบหน้า</div>'}</div></div>
   <div class="card"><h3>สิ่งที่ควรทำ เรียงตามผลกระทบ</h3>${todo.map(([c, t, d, go2]) => `<div class="alert ${c}" style="cursor:pointer" data-go="${go2}">${I(c === 'red' ? IC.alert : IC.check, 18)}<div><b>${t}</b><div class="small">${d}</div></div></div>`).join('') || '<div class="alert green">ข้อมูลครบถ้วนดีมาก 🎉</div>'}</div>
   <div class="card"><h3>รายละเอียด</h3>
     ${bar('สินค้ามีต้นทุน', pct(hasCost.length, fixed.length), `${hasCost.length} / ${fixed.length} รายการ (ไม่นับสินค้าระบุราคา ${vars.length} รายการ)`)}
     ${hasPOS ? bar('ยอดขาย 30 วันที่รู้ต้นทุน', pct(soldTot - varAmt - noCostAmt, soldTot), `${baht(soldTot - varAmt - noCostAmt)} จาก ${baht(soldTot)}`) : ''}
     ${bar('สินค้ามีบาร์โค้ด', pct(hasBar.length, N), `${hasBar.length} / ${N}`)}
     ${bar('สินค้าที่นับสต็อก', pct(track.length, N), `${track.length} / ${N}${neg.length ? ' · ติดลบ ' + neg.length : ''}`)}
     ${bar('สินค้ามีหมวดหมู่', pct(hasCat.length, N), `${hasCat.length} / ${N}`)}
     ${bar('ใบเสร็จร้านส่งเดือนนี้มีรูปหลักฐาน', rcM.length ? pct(rcImg.length, rcM.length) : 0, `${rcImg.length} / ${rcM.length} ใบ · ยอดซื้อ ${baht(rcM.reduce((s, r) => s + num(r.total), 0))}`)}
     ${!hasPOS ? '<div class="tiny muted">ยังไม่มียอดขายผ่าน POS ของระบบนี้ใน 30 วัน — เมื่อเริ่มขายผ่านระบบ จะวัดได้ว่ายอดขายกี่ % รู้ต้นทุนจริง</div>' : ''}</div>
   <div class="card" id="fill"><div class="row" style="margin-bottom:6px"><h3 class="grow">เติมต้นทุนด่วน</h3><button class="btn sm" onclick="go('costfill')" style="margin-right:6px">⚡ ตารางเติมต้นทุนทั้งหมด</button><select class="in" id="fc" style="width:auto;max-width:50%"><option value="">ทุกหมวด</option>${[...new Set(fixed.filter(p => !num(p.cost)).map(p => p.category || ''))].sort().map(c => `<option value="${esc(c)}">${esc(c || 'ไม่ระบุหมวด')}</option>`).join('')}</select></div>
     <div class="tiny muted" style="margin-bottom:6px">เรียงจากสินค้าที่ขายได้มากที่สุดก่อน · ใส่ต้นทุนต่อหน่วยแล้วกดบันทึกทีเดียว</div><div id="fl"></div>
     <div class="row" style="margin-top:10px"><span class="small muted grow" id="fn"></span><button class="btn green" id="fs">บันทึกต้นทุน</button></div></div>
   ${below.length ? `<div class="card" id="below"><h3>ราคาขาย ≤ ต้นทุน</h3>${below.slice(0, 40).map(p => `<div class="kv" style="align-items:center"><span class="row" style="gap:10px;min-width:0"><span data-pinfo="${esc(p.sku)}">${pthumb(p, 36)}</span><span class="pnm" data-pinfo="${esc(p.sku)}">${esc(p.name)}</span></span><span class="small">ทุน ${money(p.cost)} · ขาย <b style="color:var(--red)">${money(p.price)}</b> <a href="javascript:void 0" data-ed="${esc(p.sku)}">แก้</a></span></div>`).join('')}</div>` : ''}`;
  $$('[data-go]', el).forEach(a => a.onclick = () => { const g = a.dataset.go; if (g[0] === '#') { const t = $(g, el); t && t.scrollIntoView({ behavior: 'smooth' }); } else go(g); });
  $$('[data-ed]', el).forEach(a => a.onclick = () => editProduct(IDX.bySku[a.dataset.ed]));
  const edits = {}; let lim = 30;
  const drawFill = () => {
    const c = $('#fc', el).value;
    const list = fixed.filter(p => !num(p.cost) && !num(p.costPct) && !(p.sku in edits && num(edits[p.sku]) > 0 && false) && (!c || (p.category || '') === c))
      .sort((a, b) => (sold[b.sku] || 0) - (sold[a.sku] || 0) || (b.bestseller === 'Y') - (a.bestseller === 'Y') || a.name.localeCompare(b.name, 'th'));
    $('#fl', el).innerHTML = list.slice(0, lim).map(p => `<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><span data-pinfo="${esc(p.sku)}">${pthumb(p, 40)}</span><div class="grow"><div class="small pnm" style="font-weight:600;line-height:1.3" data-pinfo="${esc(p.sku)}">${esc(p.name)}</div><div class="tiny muted">ขาย ${money(p.price)}${sold[p.sku] ? ' · ขายได้ ' + baht(sold[p.sku]) + '/30วัน' : ''}</div></div><input autocomplete="off" class="in num right" style="width:96px;min-height:38px" type="number" inputmode="decimal" step="any" placeholder="ทุน" data-s="${esc(p.sku)}" value="${esc(edits[p.sku] || '')}"></div>`).join('') + (list.length > lim ? `<button class="btn ghost block sm" id="fm" style="margin-top:8px">แสดงเพิ่ม (${list.length - lim})</button>` : '') || '<div class="muted small">ทุกรายการมีต้นทุนแล้ว</div>';
    $$('#fl [data-s]', el).forEach(i => i.oninput = () => { edits[i.dataset.s] = i.value; const p = IDX.bySku[i.dataset.s]; i.style.borderColor = num(i.value) >= num(p.price) && num(i.value) ? 'var(--red)' : ''; $('#fn', el).textContent = Object.values(edits).filter(v => num(v) > 0).length + ' รายการรอบันทึก'; });
    const fm = $('#fm', el); if (fm) fm.onclick = () => { lim += 50; drawFill(); };
  };
  $('#fc', el).onchange = drawFill;
  $('#fs', el).onclick = async () => {
    const rows = Object.entries(edits).filter(([, v]) => num(v) > 0).map(([sku, v]) => ({ ...IDX.bySku[sku], cost: String(num(v)) }));
    if (!rows.length) return toast('ยังไม่ได้ใส่ต้นทุน', 1);
    try { busy(1, `กำลังบันทึก ${rows.length} รายการ...`); await saveProducts(rows); busy(0); toast(`บันทึกต้นทุน ${rows.length} รายการแล้ว`); go('dataquality'); } catch (e) { busy(0); toast(e.message, 1); }
  };
  drawFill();
};

/* =========================================================
   v2.7.12 เติมต้นทุนสินค้า (ตารางแบบ Excel)
   · รายการสินค้าที่ยังไม่มีต้นทุนทั้งระบบ เรียงจากขายดีก่อน
   · พิมพ์ทุนแล้ว Enter = บันทึกเอง + ไปบรรทัดถัดไป (แท็บเล็ต: แป้นตัวเลข "ถัดไป ›" ต่อเนื่อง)
   · พิมพ์ 70% = ทุน 70% ของราคาขาย
   · ค่าประมาณอัตโนมัติ: ใบเสร็จร้านส่ง › บาร์โค้ดบริษัทเดียวกัน › ยี่ห้อเดียวกัน › กำไรกลางของหมวด › ทั้งร้าน
   · บันทึกในเครื่องทันที ส่ง Google เบื้องหลังเป็นชุด (ส่งเฉพาะช่องต้นทุน) ไม่ทำให้ส่วนอื่นช้า
   ========================================================= */
const CostFill = {
  F: { tab: 'miss', q: '', cat: '', sort: 'sold', lim: 80 },
  miss: p => !(num(p.cost) > 0) && !(num(p.costPct) > 0),
  odd: p => { const pr = num(p.price), c = num(p.cost); if (num(p.costPct) > 0) return num(p.costPct) >= 98 || num(p.costPct) < 5; if (!(pr > 0) || !(c > 0)) return false; const m = (pr - c) / pr; return m <= 0.02 || m > 0.85; },
  est() { return LS.get('costEst', {}); },
  med(a) { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; },
  brand(p) { const w = norm(String(p.name || '').replace(/^\d+\s*/, '')).split(/[\s\-_/()]+/).filter(x => x.length >= 3 && !/^\d/.test(x)); return w[0] ? (p.category || '') + '|' + w[0] : ''; },
  pre9(p) { const b = String(p.barcode || '').split(/[,\s]+/)[0]; return /^\d{12,14}$/.test(b) && !/^2[01]/.test(b) ? b.slice(0, 9) : ''; },
  // ค่าประมาณต้นทุนของทุกสินค้าที่ยังไม่มีทุน (คำนวณครั้งเดียวตอนเปิดหน้า)
  suggest(P, receipts, pos) {
    const R = {}, put = (sku, v, d, src) => { if (!sku || !(v > 0)) return; if (!R[sku] || String(d) > String(R[sku].d)) R[sku] = { v, d, src }; };
    (receipts || []).forEach(r => { let it = []; try { it = typeof r.items === 'string' ? JSON.parse(r.items || '[]') : (r.items || []); } catch (e) { } it.forEach(x => put(x.sku, num(x.unitCost || x.cost), r.date, `ใบเสร็จ ${r.supplier || 'ร้านส่ง'} ${thDate(String(r.date).slice(0, 10))}`)); });
    (pos || []).forEach(o => { let it = []; try { it = typeof o.items === 'string' ? JSON.parse(o.items || '[]') : (o.items || []); } catch (e) { } it.forEach(x => { if (!R[x.sku]) put(x.sku, num(x.cost), o.date, `ใบสั่งซื้อ ${thDate(String(o.date).slice(0, 10))}`); }); });
    const G = { p9: {}, br: {}, cat: {}, all: [] }, pctCat = {}, pctAll = [];
    P.forEach(p => {
      const pr = num(p.price), c = num(p.cost);
      if (num(p.costPct) > 0 && num(p.costPct) < 100) { const cat = p.category || ''; (pctCat[cat] = pctCat[cat] || []).push(num(p.costPct)); pctAll.push(num(p.costPct)); }
      if (!(pr > 0) || !(c > 0)) return; const m = (pr - c) / pr; if (!(m > 0.01 && m < 0.9)) return;
      const k9 = this.pre9(p), kb = this.brand(p), kc = p.category || '';
      if (k9) (G.p9[k9] = G.p9[k9] || []).push(m); if (kb) (G.br[kb] = G.br[kb] || []).push(m); (G.cat[kc] = G.cat[kc] || []).push(m); G.all.push(m);
    });
    const mAll = G.all.length >= 5 ? this.med(G.all) : 0.2, clamp = m => Math.min(0.6, Math.max(0.03, m)), r2 = v => Math.round(v * 100) / 100;
    const out = {};
    P.forEach(p => {
      if (!this.miss(p)) return; const pr = num(p.price);
      if (!(pr > 0)) {   // สินค้าราคาเปิด → ต้นทุนเป็น % ของราคาขาย
        const a = pctCat[p.category || ''] || [], m = a.length >= 2 ? this.med(a) : G.cat[p.category || ''] && G.cat[p.category || ''].length >= 3 ? 100 - clamp(this.med(G.cat[p.category || ''])) * 100 : pctAll.length >= 2 ? this.med(pctAll) : 100 - clamp(mAll) * 100;
        out[p.sku] = { pct: Math.round(m), src: a.length >= 2 ? 'ทุน % ของสินค้าราคาเปิดหมวดเดียวกัน' : 'กำไรกลางของหมวด/ร้าน', lv: 1 }; return;
      }
      const rc = R[p.sku]; if (rc) { out[p.sku] = { v: r2(rc.v), src: rc.src, lv: 3 }; return; }
      const k9 = this.pre9(p), kb = this.brand(p), a9 = k9 && G.p9[k9], ab = kb && G.br[kb], ac = G.cat[p.category || ''];
      let m = null, src = '', lv = 1;
      if (a9 && a9.length >= 2) { m = this.med(a9); src = `บาร์โค้ดบริษัทเดียวกัน ${a9.length} รายการ`; lv = 2; }
      else if (ab && ab.length >= 2) { m = this.med(ab); src = `ยี่ห้อเดียวกัน ${ab.length} รายการ`; lv = 2; }
      else if (ac && ac.length >= 3) { m = this.med(ac); src = `กำไรกลางหมวด ${p.category || 'ไม่ระบุ'} (${ac.length} รายการ)`; }
      else { m = mAll; src = 'กำไรกลางทั้งร้าน'; }
      m = clamp(m); out[p.sku] = { v: r2(pr * (1 - m)), src: `${src} · กำไร ~${Math.round(m * 100)}%`, lv };
    });
    return out;
  },
  // แปลงที่พิมพ์ → แถวที่จะบันทึก (เฉพาะช่องต้นทุน)
  parse(p, raw) {
    raw = String(raw == null ? '' : raw).trim().replace(/,/g, ''); const pr = num(p.price);
    if (raw === '') return { sku: p.sku, cost: '', costPct: '' };
    const pct = /%$/.test(raw) || !(pr > 0), n = num(raw.replace('%', ''));
    if (!(n > 0)) return null;
    if (pct && !(pr > 0)) return n < 100 ? { sku: p.sku, costPct: String(Math.round(n * 100) / 100), cost: '' } : null;
    if (pct) return { sku: p.sku, cost: String(Math.round(pr * n) / 100), costPct: '' };
    return { sku: p.sku, cost: String(Math.round(n * 100) / 100), costPct: '' };
  },
  pend: {}, ft: 0,
  queue(row) { this.pend[row.sku] = row; clearTimeout(this.ft); this.ft = setTimeout(() => this.flush(), 700); },
  async flush() {
    clearTimeout(this.ft); const rows = Object.values(this.pend); this.pend = {}; if (!rows.length) return;
    try { await saveProducts(rows); } catch (e) { toast(e.message, 1); }
  }
};
window.CostFill = CostFill;

VIEWS.costfill = async el => {
  if (ownerOnly(el)) return;
  const F = CostFill.F; F.lim = 80;
  el.innerHTML = vhead('เติมต้นทุนสินค้า', '', 'more') + '<div id="cfb"><div class="card center"><span class="spin dark"></span> <span class="small muted">กำลังวิเคราะห์...</span></div></div>';
  if (!S.products.length) { try { await quick(loadProducts(), 1500); } catch (e) { } }
  const [orders, receipts, pos] = await Promise.all([
    quick(fetchOrders(addDays(todayISO(), -29), todayISO()), 900, []), quick(loadTable('Receipts'), 1200, []), quick(loadTable('POs'), 900, [])]);
  if (!el.isConnected) return;
  const P = S.products.filter(p => p.available !== 'N');
  const sold = {}, amt = {};
  (orders || []).filter(o => o.status === 'sale').forEach(o => (o._items || []).forEach(it => { sold[it.sku] = (sold[it.sku] || 0) + num(it.qty); amt[it.sku] = (amt[it.sku] || 0) + num(it.qty) * num(it.price); }));
  let SUG = CostFill.suggest(P, receipts, pos);
  const draft = {};   // ค่าประมาณที่เติมไว้ ยังไม่บันทึก
  const touch = typeof touchUI === 'function' && touchUI();
  const LV = ['', 'ต่ำ', 'กลาง', 'สูง'], LVC = ['', 'gray', 'amber', 'green'];
  const shown = p => { const d = draft[p.sku]; if (d != null) return d; if (num(p.costPct) > 0) return num(p.costPct) + '%'; return num(p.cost) > 0 ? money(num(p.cost)) : ''; };
  const mg = (p, raw) => { const r = CostFill.parse(p, raw); if (!r) return null; const pr = num(p.price); if (num(r.costPct) > 0) return 100 - num(r.costPct); if (!(pr > 0) || !(num(r.cost) > 0)) return null; return (pr - num(r.cost)) / pr * 100; };
  const mgTxt = m => m == null ? '<span class="muted">–</span>' : `<b style="color:${m <= 0 ? 'var(--red)' : m < 5 ? '#C25E00' : 'var(--green)'}">${m.toFixed(1)}%</b>`;
  const gq = p => `https://www.google.com/search?q=${encodeURIComponent(p.name + ' ราคาส่ง')}`;
  const list = () => {
    const t = norm(F.q), est = CostFill.est();
    let L = P.filter(p => F.tab === 'miss' ? CostFill.miss(p) || draft[p.sku] != null : F.tab === 'est' ? est[p.sku] : F.tab === 'odd' ? CostFill.odd(p) : true);
    if (F.cat) L = L.filter(p => (p.category || 'ไม่ระบุหมวด') === F.cat);
    if (t) L = L.filter(p => norm(p.name + ' ' + (p.barcode || '') + ' ' + p.sku).includes(t));
    return L.sort((a, b) => F.sort === 'name' ? a.name.localeCompare(b.name, 'th') : F.sort === 'price' ? num(b.price) - num(a.price) : (amt[b.sku] || 0) - (amt[a.sku] || 0) || (b.bestseller === 'Y') - (a.bestseller === 'Y') || a.name.localeCompare(b.name, 'th'));
  };
  let L = [];
  const head = () => {
    const miss = P.filter(CostFill.miss), est = CostFill.est(), nEst = P.filter(p => est[p.sku]).length, odd = P.filter(CostFill.odd);
    const tot = Object.values(amt).reduce((a, b) => a + b, 0), noC = miss.reduce((a, p) => a + (amt[p.sku] || 0), 0);
    const nd = Object.keys(draft).length, cats = [...new Set(P.map(p => p.category || 'ไม่ระบุหมวด'))].sort((a, b) => a.localeCompare(b, 'th'));
    return `<div class="card"><div class="row" style="gap:12px;align-items:center;flex-wrap:wrap"><div class="grow"><div style="font-size:22px;font-weight:800">${miss.length ? `ยังไม่มีต้นทุน <span style="color:var(--red)">${miss.length.toLocaleString()}</span> จาก ${P.length.toLocaleString()} รายการ` : '✓ ทุกสินค้ามีต้นทุนแล้ว'}</div>
        <div class="small muted">${tot ? `ยอดขาย 30 วันที่ยังไม่รู้ทุน ${baht(noC)} (${(noC / tot * 100).toFixed(0)}%) · ` : ''}พิมพ์ทุนแล้วกด Enter/ถัดไป = บันทึกเอง ไม่ต้องกดแก้ไขทีละรายการ · พิมพ์ 70% = ทุน 70% ของราคาขาย</div></div></div>
        <div class="cfbar" style="margin-top:10px"><div class="cfpg"><i style="width:${P.length ? (P.length - miss.length) / P.length * 100 : 0}%"></i></div></div></div>
      <div class="card"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><b class="grow">⚡ เติมอัตโนมัติ</b>
        <select class="in" id="cflv" style="width:auto"><option value="2">ค่าประมาณความมั่นใจ สูง–กลาง</option><option value="1">ค่าประมาณทุกระดับ</option></select>
        <button class="btn sm" id="cfauto">เติมค่าประมาณในช่องที่ว่าง</button>
        <span class="row" style="gap:4px;align-items:center"><input autocomplete="off" class="in" id="cfpct" inputmode="decimal" data-nokp placeholder="%" style="width:70px;text-align:center"><button class="btn sm ghost" id="cfpb">ทุน = % ของราคาขาย</button></span></div>
        <div class="tiny muted" style="margin-top:6px">ค่าประมาณคิดจาก: ใบเสร็จร้านส่ง/ใบสั่งซื้อ (สูง) › สินค้าบาร์โค้ดบริษัทเดียวกัน หรือยี่ห้อเดียวกันที่มีทุนแล้ว (กลาง) › กำไรกลางของหมวด/ทั้งร้าน (ต่ำ) — เติมแล้วยังไม่บันทึกจนกด "บันทึก" · ทุนจริงจากบิลแม่นที่สุด ควรแก้ภายหลัง</div></div>
      <div class="search" style="margin-bottom:8px"><svg class="s" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg><input autocomplete="off" class="in" id="cfq" placeholder="ค้นหาชื่อ / บาร์โค้ด" value="${esc(F.q)}"></div>
      <div class="row cfflt" style="gap:8px;flex-wrap:wrap;margin-bottom:8px"><div class="seg grow" id="cftab" style="overflow-x:auto">${[['miss', `ยังไม่มีทุน (${miss.length})`], ['est', `ทุนประมาณ (${nEst})`], ['odd', `ทุนผิดปกติ (${odd.length})`], ['all', 'ทั้งหมด']].map(([k, n]) => `<button data-t="${k}" class="${F.tab === k ? 'on' : ''}" style="white-space:nowrap">${n}</button>`).join('')}</div>
        <select class="in" id="cfcat" style="width:auto;max-width:46%"><option value="">ทุกหมวด</option>${cats.map(c => `<option ${F.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
        <select class="in" id="cfso" style="width:auto"><option value="sold" ${F.sort === 'sold' ? 'selected' : ''}>ขายดีก่อน</option><option value="name" ${F.sort === 'name' ? 'selected' : ''}>ก–ฮ</option><option value="price" ${F.sort === 'price' ? 'selected' : ''}>ราคาสูงก่อน</option></select></div>
      ${nd ? `<div class="cfsave"><span class="grow">ค่าประมาณรอบันทึก <b>${nd}</b> รายการ (สีเหลือง) — ตรวจแล้วกดบันทึก</span><button class="btn ghost sm" id="cfclr">ยกเลิก</button><button class="btn green" id="cfsv">✔ บันทึก ${nd} รายการ</button></div>` : ''}`;
  };
  const rowH = (p, i) => {
    const sg = SUG[p.sku], est = CostFill.est()[p.sku], d = draft[p.sku], v = shown(p), pr = num(p.price), m = mg(p, v);
    const cell = touch ? `<button class="cfi${d != null ? ' dr' : ''}" data-i="${i}">${v ? esc(String(v)) : '<span class="muted">แตะใส่ทุน</span>'}</button>`
      : `<input autocomplete="off" class="in cfi${d != null ? ' dr' : ''}" data-i="${i}" data-nokp inputmode="decimal" value="${esc(String(v))}" placeholder="${pr > 0 ? 'ทุน ฿' : 'ทุน %'}">`;
    return `<div class="cfr${d != null ? ' dr' : ''}" data-s="${esc(p.sku)}"><span data-pinfo="${esc(p.sku)}">${pthumb(p, 42)}</span>
      <div class="cfn"><div class="t pnm" data-pinfo="${esc(p.sku)}">${esc(p.name)}</div><div class="m">${esc(p.category || 'ไม่ระบุหมวด')}${sold[p.sku] ? ` · ขาย 30 วัน ${sold[p.sku].toLocaleString()} ชิ้น` : ''}${est ? ' · <span class="tag amber" style="padding:0 6px">ทุนประมาณ</span>' : ''}</div>
        <div class="cfsg">${sg && CostFill.miss(p) && d == null ? `<button class="cfchip" data-sg="${i}" title="${esc(sg.src)}">≈ ${sg.pct != null ? sg.pct + '%' : money(sg.v)} <span class="tag ${LVC[sg.lv]}" style="padding:0 5px">${LV[sg.lv]}</span> <span class="tiny muted">${esc(sg.src)}</span></button>` : ''}<a class="cfgg" href="${gq(p)}" target="_blank" rel="noopener" title="ค้นราคาส่งในอินเทอร์เน็ต">🔎</a></div></div>
      <div class="cfp"><span class="tiny muted">ขาย</span><b>${pr > 0 ? money(pr) : 'ราคาเปิด'}</b></div>
      <div class="cfc">${cell}<div class="tiny cfm" data-m="${i}">${pr > 0 || num(p.costPct) > 0 ? 'กำไร ' + mgTxt(m) : ''}</div></div></div>`;
  };
  const box = () => $('#cfb', el);
  const draw = (re = true) => {   // re=false: คงลำดับรายการเดิม (ระหว่างกรอกต่อเนื่อง ไม่ให้แถวเลื่อน)
    if (!el.isConnected) return;
    if (re || !L.length) L = list();
    box().innerHTML = head() + `<div class="card" style="padding:4px 10px">${L.length ? L.slice(0, F.lim).map(rowH).join('') : `<div class="empty">${F.tab === 'miss' ? '✓ ไม่มีสินค้าที่ยังไม่มีต้นทุน' : 'ไม่มีรายการ'}</div>`}
      ${L.length > F.lim ? `<button class="btn ghost block" id="cfmore" style="margin:8px 0">แสดงเพิ่ม (${(L.length - F.lim).toLocaleString()} รายการ)</button>` : ''}</div>`;
    bind();
  };
  const commit = (p, raw, fromSug) => {
    const r = CostFill.parse(p, raw);
    if (!r) { toast('ใส่ตัวเลขต้นทุน เช่น 45 หรือ 70%', 1); return false; }
    const same = String(r.cost || '') === String(p.cost || '') && String(r.costPct || '') === String(p.costPct || '');
    delete draft[p.sku];
    if (same) return true;
    if (num(r.cost) > 0 && num(p.price) > 0 && num(r.cost) >= num(p.price)) toast(`⚠ ${p.name}: ทุน ${money(num(r.cost))} ไม่ต่ำกว่าราคาขาย ${money(num(p.price))}`, 1);
    Object.assign(p, r); CostFill.queue(r);
    const est = CostFill.est(); if (fromSug) est[p.sku] = { src: fromSug.src, at: todayISO() }; else delete est[p.sku]; LS.set('costEst', est);
    return true;
  };
  const paintRow = i => {   // อัปเดตแถวเดิม (ไม่สร้างใหม่ — ช่องที่กำลังพิมพ์ไม่หลุดโฟกัส)
    const p = L[i], r = p && el.querySelector(`.cfr[data-s="${CSS.escape(p.sku)}"]`); if (!r) return;
    const v = shown(p), d = draft[p.sku] != null, c = $('.cfi', r), m = $('.cfm', r);
    r.classList.toggle('dr', d); c.classList.toggle('dr', d);
    if (c.tagName === 'INPUT') { if (document.activeElement !== c || d) c.value = String(v); } else c.innerHTML = v ? esc(String(v)) : '<span class="muted">แตะใส่ทุน</span>';
    if (m) m.innerHTML = num(p.price) > 0 || num(p.costPct) > 0 ? 'กำไร ' + mgTxt(mg(p, v)) : '';
    if (!CostFill.miss(p)) { const ch = $('.cfchip', r); if (ch) ch.remove(); r.classList.add('ok'); }
  };
  const ensure = i => { if (i >= F.lim) { F.lim = Math.ceil((i + 1) / 80) * 80; draw(false); } };
  // แท็บเล็ต: แป้นตัวเลขต่อเนื่อง ถัดไป › ถัดไป › …
  const chain = i => {
    const p = L[i]; if (!p) { CostFill.flush(); toast('ครบทุกรายการในหน้านี้แล้ว ✓'); return; }
    ensure(i); const row = el.querySelector(`.cfr[data-s="${CSS.escape(p.sku)}"]`); if (row) { row.scrollIntoView({ block: 'center' }); $$('.cfr.cur', el).forEach(x => x.classList.remove('cur')); row.classList.add('cur'); }
    const sg = SUG[p.sku], pr = num(p.price), cur = draft[p.sku] != null ? String(draft[p.sku]) : num(p.costPct) > 0 && !(pr > 0) ? String(num(p.costPct)) : num(p.cost) > 0 ? String(num(p.cost)) : '';
    const top = `<div class="cftop">${pthumb(p, 52)}<div class="grow" style="min-width:0"><div style="font-weight:700;line-height:1.25">${esc(p.name)}</div>
      <div class="small">ขาย ${pr > 0 ? baht(pr) : 'ราคาเปิด'} · ${pr > 0 ? 'ทุน ฿' : 'ทุน '}<b data-kv>0</b>${pr > 0 ? '' : '% ของราคาขาย'} · กำไร <span id="cfkm">–</span></div>
      <div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap">${sg ? `<button class="btn sm ghost" id="cfks">ใช้ค่าประมาณ ≈ ${sg.pct != null ? sg.pct + '%' : money(sg.v)}</button>` : ''}<button class="btn sm ghost" id="cfkn">ข้าม ›</button><a class="btn sm ghost" href="${gq(p)}" target="_blank" rel="noopener">🔎 ค้นราคาส่ง</a></div></div></div>`;
    keypad(`ต้นทุน ${i + 1}/${L.length}`, cur, v => { if (String(v) !== cur || draft[p.sku] != null) { if (!commit(p, v)) return chain(i); } paintRow(i); chain(i + 1); },
      { raw: true, dock: true, top, okLabel: 'ถัดไป ›', replace: true, money: pr > 0, onShow: (v, ov) => {
        const m = mg(p, pr > 0 ? v : v + '%'), k = $('#cfkm', ov); if (k) k.innerHTML = mgTxt(m);
        if (!ov._cfb) { ov._cfb = 1;
          const s = $('#cfks', ov); if (s) s.onclick = () => { ov.close(); commit(p, sg.pct != null ? sg.pct + '%' : sg.v, sg); paintRow(i); chain(i + 1); };
          $('#cfkn', ov).onclick = () => { ov.close(); chain(i + 1); }; } } });
  };
  const bindRow = r => {
    if (!r) return;
    const inp = $('.cfi', r), i = +inp.dataset.i, p = L[i];
    if (touch) inp.onclick = () => chain(i);
    else {
      const go2 = d => { const n = el.querySelector(`.cfi[data-i="${i + d}"]`); if (n) { n.focus(); n.select && n.select(); } else if (d > 0 && L[i + 1]) { ensure(i + 1); setTimeout(() => { const x = el.querySelector(`.cfi[data-i="${i + 1}"]`); x && x.focus(); }, 30); } };
      inp.oninput = () => { const m = $(`[data-m="${i}"]`, r); if (m) m.innerHTML = 'กำไร ' + mgTxt(mg(p, inp.value)); };
      const save = () => { if (inp.value !== String(shown(p)) || draft[p.sku] != null) { if (!commit(p, inp.value)) return false; } inp.value = String(shown(p)); paintRow(i); return true; };
      inp.onkeydown = e => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); if (save()) go2(1); } else if (e.key === 'ArrowUp') { e.preventDefault(); if (save()) go2(-1); } };
      inp.onchange = () => { if (inp.isConnected) save(); };
      inp.onfocus = () => { $$('.cfr.cur', el).forEach(x => x.classList.remove('cur')); r.classList.add('cur'); };
    }
    const sb = $('[data-sg]', r); if (sb) sb.onclick = () => { const sg = SUG[p.sku]; if (commit(p, sg.pct != null ? sg.pct + '%' : sg.v, sg)) paintRow(i); };
  };
  const bind = () => {
    const b = box();
    $$('.cfr', b).forEach(bindRow);
    $$('#cftab [data-t]', b).forEach(x => x.onclick = () => { F.tab = x.dataset.t; F.lim = 80; draw(); });
    $('#cfcat', b).onchange = e => { F.cat = e.target.value; F.lim = 80; draw(); };
    $('#cfso', b).onchange = e => { F.sort = e.target.value; draw(); };
    let qt = 0; $('#cfq', b).oninput = e => { F.q = e.target.value; clearTimeout(qt); qt = setTimeout(() => { F.lim = 80; draw(); const q = $('#cfq', box()); if (q && !touch) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 250); };
    const mo = $('#cfmore', b); if (mo) mo.onclick = () => { F.lim += 120; draw(false); };
    $('#cfauto', b).onclick = () => { const lv = +$('#cflv', b).value; let n = 0; L.forEach(p => { const sg = SUG[p.sku]; if (sg && CostFill.miss(p) && draft[p.sku] == null && sg.lv >= lv) { draft[p.sku] = sg.pct != null ? sg.pct + '%' : sg.v; n++; } }); toast(n ? `เติมค่าประมาณ ${n} รายการ — ตรวจแล้วกด "บันทึก"` : 'ไม่มีช่องว่างที่มีค่าประมาณระดับนี้', !n); draw(); };
    $('#cfpb', b).onclick = () => { const x = num($('#cfpct', b).value); if (!(x > 0 && x < 100)) return toast('ใส่ % 1–99 เช่น 75', 1); let n = 0; L.forEach(p => { if (CostFill.miss(p) && draft[p.sku] == null) { draft[p.sku] = x + '%'; n++; } }); toast(`เติมทุน ${x}% ของราคาขาย ${n} รายการ — ตรวจแล้วกด "บันทึก"`); draw(); };
    const sv = $('#cfsv', b); if (sv) sv.onclick = () => {
      let n = 0; Object.entries(draft).forEach(([sku, v]) => { const p = IDX.bySku[sku]; if (!p) return; const sg = SUG[sku], fromSug = sg && String(v) === String(sg.pct != null ? sg.pct + '%' : sg.v) ? sg : { src: 'ตั้ง % ของราคาขาย' }; if (commit(p, v, fromSug)) n++; });
      CostFill.flush(); toast(`✔ บันทึกต้นทุน ${n} รายการในเครื่องแล้ว — ส่งขึ้น Google เบื้องหลัง`); draw(); };
    const cl = $('#cfclr', b); if (cl) cl.onclick = () => { Object.keys(draft).forEach(k => delete draft[k]); draw(); };
  };
  draw();
  S.cleanup = () => CostFill.flush();
};
(function () { const st = document.createElement('style'); st.textContent = `
.cfpg{height:10px;border-radius:6px;background:var(--line);overflow:hidden}.cfpg i{display:block;height:100%;background:var(--green);border-radius:6px}
.cfr{display:grid;grid-template-columns:42px minmax(0,1fr) auto 132px;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid var(--line)}.cfr:last-child{border-bottom:0}
.cfr.cur{background:color-mix(in srgb,var(--red) 7%,transparent);border-radius:10px}.cfr.ok .cfi{border-color:var(--green)}.cfr.dr .cfi{background:#FFF6D6;border-color:#E6B800}html.dark .cfr.dr .cfi{background:#3A2D13!important;border-color:#B08A00}
.cfn{min-width:0}.cfn .t{font-weight:700;line-height:1.25;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.cfn .m{font-size:13px;color:var(--ink3)}
.cfsg{display:flex;gap:6px;align-items:center;margin-top:3px;min-width:0}.cfchip{all:unset;cursor:pointer;font-size:13px;padding:3px 8px;border-radius:8px;background:color-mix(in srgb,var(--blue,#2B6CE4) 10%,transparent);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;max-width:100%}.cfchip b{font-weight:700}
.cfgg{text-decoration:none;font-size:15px;flex:none;opacity:.75}
.cfp{text-align:right;line-height:1.15;white-space:nowrap}.cfp b{display:block;font-size:16px}
.cfc{text-align:right}.cfi{width:100%;text-align:right;font-size:18px;font-weight:700;padding:8px 10px;min-height:44px}button.cfi{all:unset;box-sizing:border-box;display:block;width:100%;text-align:right;font-size:18px;font-weight:700;padding:8px 10px;min-height:44px;border:1.5px solid var(--line);border-radius:10px;background:var(--card);cursor:pointer}
.cfm{margin-top:2px}
.cfsave{position:sticky;top:6px;z-index:5;display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 12px;margin-bottom:8px;border-radius:12px;background:#FFF6D6;border:1.5px solid #E6B800;box-shadow:var(--sh)}html.dark .cfsave{background:#3A2D13!important;border-color:#B08A00}
.cftop{display:flex;gap:10px;align-items:flex-start;width:100%;min-width:0}
@media (max-width:760px){.cfflt #cftab{flex-basis:100%}.cfflt select{flex:1 1 40%;max-width:none!important}}
@media (max-width:600px){.cfr{grid-template-columns:42px minmax(0,1fr) 108px;row-gap:4px}.cfr .cfp{grid-column:2;grid-row:2;text-align:left;display:flex;gap:6px;align-items:baseline}.cfr .cfp b{display:inline}.cfr .cfc{grid-column:3;grid-row:1/span 2}.cfsg .tiny{display:none}}
`; document.head.appendChild(st); })();
