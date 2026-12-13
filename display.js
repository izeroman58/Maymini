/* =========================================================
   จอแสดงผลฝั่งลูกค้า (v2.6)
   - เครื่องเดียวกัน: BroadcastChannel (ทันที)
   - อีกเครื่อง: เชื่อมตรงแบบ WebRTC (ทันที ~ไม่กี่สิบมิลลิวินาที) ใช้เซิร์ฟเวอร์แค่ตอนจับคู่
     ถ้าเชื่อมตรงไม่ได้ จะสำรองส่งผ่านเซิร์ฟเวอร์ Google อัตโนมัติ
   - ออกแบบให้อ่านง่ายบนจอเล็ก 5.5" : ตัวอักษรปรับขนาดให้เต็มจอเอง รายการล่างสุดไม่ล้นจอ
   ========================================================= */
'use strict';
const RTC_CFG = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] };
const sig = (code, kind, data) => fetch(S.apiUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: data === undefined ? 'sigGet' : 'sigPut', payload: { code, kind, data } }) }).then(r => r.json()).then(r => { if (!r.ok) throw new Error(r.error || 'sig'); return r.data; });
const iceDone = pc => new Promise(res => { if (pc.iceGatheringState === 'complete') return res(); const t = setTimeout(res, 2500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } }); });

/* ---------- รูปแบบตัวเลข + ธนาคาร/เครือข่าย (ใช้ทั้งเครื่องขายและจอลูกค้า) ----------
   ไม่ใช้โลโก้ของธนาคาร/ค่ายมือถือ (เป็นเครื่องหมายการค้า) — แสดงเป็นป้ายสีประจำ + ชื่อย่อ
   เจ้าของร้านอัปโหลดรูปโลโก้ของตัวเองได้ที่ ค่าบริการหน้าร้าน › โลโก้ธนาคาร/เครือข่าย */
const BANKS = [
  ['KBANK', 'กสิกรไทย', '#138f2d'], ['SCB', 'ไทยพาณิชย์', '#4e2e7f'], ['KTB', 'กรุงไทย', '#1ba5e1'], ['BBL', 'กรุงเทพ', '#1e4598'],
  ['BAY', 'กรุงศรี', '#e3a800'], ['TTB', 'ทหารไทยธนชาต', '#0050f0'], ['GSB', 'ออมสิน', '#eb198d'], ['BAAC', 'ธ.ก.ส.', '#4b9b3e'],
  ['GHB', 'อาคารสงเคราะห์', '#f57d23'], ['UOB', 'ยูโอบี', '#0b3979'], ['CIMB', 'ซีไอเอ็มบี', '#7e2f36'], ['KKP', 'เกียรตินาคินภัทร', '#635f98'],
  ['LHB', 'แลนด์ แอนด์ เฮ้าส์', '#6d6e71'], ['TISCO', 'ทิสโก้', '#12549f'], ['IBANK', 'อิสลาม', '#184615'], ['PP', 'พร้อมเพย์', '#1b3a6b'], ['TMN', 'ทรูมันนี่', '#ff8200']
].map(([code, name, color]) => ({ code, name, color }));
const CARRIERS = [['AIS', 'AIS', '#7cbd1e'], ['TRUE', 'True', '#e3001b'], ['DTAC', 'dtac', '#1d9ad6'], ['NT', 'NT (my)', '#f5a800'], ['TMN', 'TrueMoney Wallet', '#ff8200']].map(([code, name, color]) => ({ code, name, color }));
const fmtNum = (v, kind) => { v = String(v || '').replace(/\D/g, '');
  if (kind === 'phone') return v.replace(/^(\d{3})(\d{0,3})(\d{0,4}).*/, (m, a, b, c) => [a, b, c].filter(Boolean).join('-')) || v;
  if (kind === 'account' && v.length === 10) return v.replace(/^(\d{3})(\d)(\d{5})(\d)$/, '$1-$2-$3-$4');
  return v.replace(/(\d{4})(?=\d)/g, '$1 '); };
const askValid = (a, v, pick) => { v = String(v || ''); if (a.pick && !pick) return false;
  if (a.field === 'phone') return /^0\d{9}$/.test(v); if (a.field === 'account') return v.length >= (a.min || 10) && v.length <= (a.max || 15);
  return v.length >= (a.min || 1) && v.length <= (a.max || 20); };
// ป้ายธนาคาร/เครือข่าย: รูปที่เจ้าของอัปโหลด (ถ้ามี) หรือป้ายสี + ชื่อย่อ
const pickTile = (x, on, big) => `<span class="ptile${on ? ' on' : ''}" style="--pc:${x.color}">${x.logo ? `<img src="${x.logo}" alt="">` : `<b>${esc(x.code === 'TMN' ? 'TrueMoney' : x.code === 'PP' ? 'PromptPay' : x.code)}</b>`}<i>${esc(x.name)}</i></span>`;
const PAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clr', '0', 'del'];
const padHTML = cls => `<div class="${cls || 'npad'}">${PAD_KEYS.map(k => `<button type="button" data-pk="${k}">${k === 'del' ? '⌫' : k === 'clr' ? 'ล้าง' : k}</button>`).join('')}</div>`;
const PICK_CSS = `.ptile{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border-radius:12px;background:var(--pc);color:#fff;padding:6px 4px;min-height:58px;box-shadow:0 0 0 0 transparent;transition:transform .08s;text-align:center;line-height:1.1;width:100%;box-sizing:border-box;border:3px solid transparent}
  .ptile b{font-size:15px;font-weight:800;letter-spacing:.2px}.ptile i{font-style:normal;font-size:11px;opacity:.95}.ptile img{max-width:80%;max-height:36px;object-fit:contain;background:#fff;border-radius:6px;padding:2px}
  .ptile.on{border-color:#111;box-shadow:0 0 0 3px #fff inset;transform:scale(1.04)}
  .npad{--kk:min(92px,12vh,26vw);display:grid;grid-template-columns:repeat(3,var(--kk));gap:10px;justify-content:center}.npad button{aspect-ratio:1/1;min-height:0;border-radius:16px;border:0;background:#eef1f5;font-size:clamp(22px,4vh,30px);font-weight:700;color:#111;cursor:pointer;font-family:inherit;touch-action:manipulation;user-select:none}.npad button:active{transform:scale(.96)}
  .npad.big{grid-template-columns:repeat(3,1fr)}.npad.big button{aspect-ratio:auto}.npad button:active{background:#d7dde6}.npad [data-pk=clr],.npad [data-pk=del]{font-size:18px;background:#f6e7e9;color:#b0001b}`;
if (!document.getElementById('pickcss')) { const st = document.createElement('style'); st.id = 'pickcss'; st.textContent = PICK_CSS; document.head.appendChild(st); }

// เปิด/ปิดให้ลูกค้ากรอกข้อมูลบนจอลูกค้า (จอเสริมที่ไม่ใช่ทัชสกรีน → ปิด: จอลูกค้าแสดงข้อมูลให้ตรวจสอบอย่างเดียว)
const custInputOn = () => (S.settings && S.settings.custInput) !== 'N';
const Display = {
  bc: ('BroadcastChannel' in window) ? new BroadcastChannel('mm-display') : null,
  last: null, t: null, dc: null, pc: null, offerId: '', sigT: null,
  // โลโก้/โฆษณา (ข้อมูลใหญ่) แยกจากรายการขาย — ส่งเฉพาะเมื่อเปลี่ยน ทุกการสแกนส่งแค่รายการ (เล็กมาก → เร็ว)
  assets() {
    const st = S.settings || {}, sm = v => { v = String(v || ''); return v.length + ':' + v.slice(0, 48) + v.slice(-48); }, sig = [st.shopName, sm(st.displayCfg), sm(st.adsCfg), sm(st.displayAds), sm(st.displaySound), sm(st.displaySleep), sm(st.brandLogo), sm(st.brandLogoW), Brand.custom() ? 1 : 0].join('|');
    if (this.A && this.A.sig === sig) return this.A;
    const dc = cfg('displayCfg', { welcome: 'ยินดีต้อนรับ', promo: '' });
    let h = 0; for (let i = 0; i < sig.length; i++) h = (Math.imul(h, 31) + sig.charCodeAt(i)) | 0;
    return this.A = { sig, k: 'a' + (h >>> 0).toString(36) + sig.length.toString(36), v: { shop: st.shopName || 'ร้านเมย์ มินิมาร์ท', welcome: dc.welcome, promo: dc.promo, logoMode: dc.logoMode || 'mark', logo: dc.logoMode === 'image' ? dc.logo || '' : '', brandW: Brand.custom() ? Brand.white() : '', brandC: st.brandLogo || '', ads: adsCfg(), idle: idleCfg(dc), snd: sndCfg(), slp: slpCfg() } };
  },
  dev: (() => { let d = ''; try { d = localStorage.getItem('mm_dispSrc') || ''; if (!d) { d = Math.random().toString(36).slice(2, 10); localStorage.setItem('mm_dispSrc', d); } } catch (e) { } return d; })(),
  seq: 0,
  push(state) {
    if (!feat('display')) return;
    const A = this.assets();
    this.seq = Math.max(this.seq + 1, Date.now());
    const { shop, welcome, promo, logoMode, logo, brandW, brandC, ads, idle, snd, slp, ...dyn } = state || {};   // repush ส่งของเดิมกลับมา → ตัดส่วนใหญ่ออกก่อน
    const s = { ...dyn, ak: A.k, src: this.dev, seq: this.seq, cashier: (S.user && S.user.name) || '', ver: APP_VER, at: Date.now(), ask: this.askSt || null, pv: this.askSt ? null : (this.pvSt || null) };
    const full = { ...s, ...A.v };
    this.last = full;
    // เครื่องเดียวกัน: ส่งแค่รายการ (โลโก้เก็บแยกไว้ในเครื่อง เขียนเฉพาะตอนเปลี่ยน)
    if (this.lsAK !== A.k) { try { localStorage.setItem('mm_dispAssets', JSON.stringify({ k: A.k, v: A.v })); this.lsAK = A.k; } catch (e) { } }
    try { this.bc && this.bc.postMessage(s); } catch (e) { }
    try { localStorage.setItem('mm_dispState', JSON.stringify(s)); } catch (e) { }
    // เชื่อมตรง: ส่งโลโก้ครั้งแรก/เมื่อเปลี่ยน ที่เหลือส่งแค่รายการ
    const direct = this.dcAK === A.k ? this.send(s) : (this.send(full) && (this.dcAK = A.k, true));
    const code = LS.get('dispCode', '');
    // สำรองผ่าน Google: ส่งโลโก้เฉพาะเมื่อเปลี่ยน หรือทุก 60 วิ (ให้จอที่เพิ่งเปิดได้โลโก้ด้วย)
    if (code && S.apiUrl) {
      clearTimeout(this.t);
      this.t = setTimeout(() => { const f = this.rAK !== A.k || Date.now() - (this.rAt || 0) > 60000; apiQuiet('displayPush', { code, state: f ? this.last : { ...this.last, shop: undefined, welcome: undefined, promo: undefined, logoMode: undefined, logo: undefined, brandW: undefined, brandC: undefined, ads: undefined, idle: undefined } }).then(() => { if (f) { this.rAK = A.k; this.rAt = Date.now(); } }).catch(() => { }); }, s.mode === 'cart' ? 150 : 0);
    }
  },
  // ---- ให้ลูกค้ากรอกที่จอลูกค้า ----
  // spec: { title, sub, field: 'phone'|'account'|'digits', min, max, pick: 'bank'|'carrier', picks: [...], value, pickValue }
  // onPartial(r) ระหว่างลูกค้ากด · คืนค่า { value, pick } เมื่อลูกค้ากดยืนยัน หรือ null เมื่อยกเลิก/หมดเวลา
  askSt: null, askCb: null,
  ask(spec, onPartial) {
    this.cancelAsk();
    const id = Math.random().toString(36).slice(2, 10);
    this.askSt = { id, ...spec };
    return new Promise(res => {
      this.askCb = { id, res, onPartial };
      this.askTO = setTimeout(() => this.cancelAsk(), (spec.timeout || 120) * 1000);
      this.repush(); this.pollReply(id);
    });
  },
  // แสดงข้อมูลที่พนักงานกำลังกรอก (เลขบัญชี ธนาคาร เครือข่าย เบอร์ ยอด) ให้ลูกค้าตรวจสอบบนจอลูกค้า
  pvSt: null,
  preview(pv) { const k = JSON.stringify(pv || null); if (k === this.pvKey) return; this.pvKey = k; this.pvSt = pv || null; this.repush(); },
  repush() { this.push(this.last ? { ...this.last } : { mode: 'idle' }); },
  // v2.7.15: ใช้ SetSync (index.html) — ทุกเครื่องทุกสิทธิ์ได้การตั้งค่าใหม่ภายใน ~30 วินาที
  pullSettings(force) { return force ? SetSync.pull() : SetSync.check(); },
  cancelAsk() { if (!this.askSt) return; const cb = this.askCb; this.askSt = null; this.askCb = null; clearTimeout(this.askTO); clearTimeout(this.askPT); this.repush(); cb && cb.res(null); },
  reply(r) {
    const cb = this.askCb; if (!cb || !r || r.id !== cb.id) return;
    if (r.partial) { try { cb.onPartial && cb.onPartial(r); } catch (e) { } return; }
    this.askSt = null; this.askCb = null; clearTimeout(this.askTO); clearTimeout(this.askPT); this.repush(); cb.res(r);
  },
  // จออีกเครื่องที่ไม่ได้เชื่อมตรง: รับคำตอบผ่านเซิร์ฟเวอร์ (ทุก 1 วินาทีระหว่างรอ)
  pollReply(id) {
    const code = LS.get('dispCode', ''); if (!code || !S.apiUrl) return;
    const tick = async () => { if (!this.askCb || this.askCb.id !== id) return; try { const r = await sig(code, 'reply'); if (r && r.id === id) return this.reply(r); } catch (e) { } this.askPT = setTimeout(tick, 1000); };
    this.askPT = setTimeout(tick, 1200);
  },
  // ช่องตรงที่เงียบเกิน 12 วิ (จอลูกค้าปิด/หลับ) = ถือว่าขาด → ส่งผ่าน Google ทันที และรับคำขอเชื่อมใหม่ได้เลย
  alive() { if (this.dc && this.dc.readyState === 'open' && this.rxAt && Date.now() - this.rxAt > 12000) { try { this.dc.close(); } catch (e) { } this.dc = null; } return !!(this.dc && this.dc.readyState === 'open'); },
  send(state) { this.alive(); try { if (this.dc && this.dc.readyState === 'open') { this.dc.send(JSON.stringify(state)); return true; } } catch (e) { } return false; },
  // ฝั่ง POS: คอยรับคำขอเชื่อมตรงจากจอลูกค้า แล้วตอบกลับ
  listen() {
    clearTimeout(this.sigT);
    const code = LS.get('dispCode', '');
    if (!code || !S.apiUrl || !('RTCPeerConnection' in window) || !S.user || !feat('display')) return;
    const tick = async () => {
      const open = this.alive();
      try {
        const off = await sig(code, 'offer');
        // จอลูกค้าขอเชื่อมใหม่ (เช่น เพิ่งรีเฟรช) → ตอบรับทันทีแม้ช่องเดิมยังดูเหมือนเปิดอยู่
        if (off && off.id && off.id !== this.offerId && Date.now() - off.t < 120000) {
          this.offerId = off.id;
          try { this.pc && this.pc.close(); } catch (e) { }
          const pc = this.pc = new RTCPeerConnection(RTC_CFG);
          pc.ondatachannel = ev => {
            const ch = ev.channel; this.dc = ch;
            ch.onopen = () => { this.rxAt = Date.now(); this.dcAK = ''; this.last && this.send(this.last) && (this.dcAK = this.last.ak); };
            ch.onmessage = m => { this.rxAt = Date.now(); if (m.data === 'ping') { try { ch.send('pong'); } catch (e) { } return; } if (m.data === 'need') { this.last && this.send(this.last) && (this.dcAK = this.last.ak); return; } if (m.data === 'hello') { this.last && this.send(this.last); return; } try { const o = JSON.parse(m.data); if (o && o.reply) this.reply(o.reply); } catch (e) { } };
            ch.onclose = () => { if (this.dc === ch) { this.dc = null; clearTimeout(this.sigT); this.sigT = setTimeout(tick, 1500); } };   // ช่องหลุด → รีบรับคำขอเชื่อมใหม่
          };
          await pc.setRemoteDescription(off.sdp);
          await pc.setLocalDescription(await pc.createAnswer());
          await iceDone(pc);
          await sig(code, 'answer', { id: off.id, sdp: pc.localDescription.toJSON ? pc.localDescription.toJSON() : { type: 'answer', sdp: pc.localDescription.sdp } });
        }
      } catch (e) { }
      this.sigT = setTimeout(tick, document.hidden ? 12000 : open ? 20000 : 4000);   // v2.7.31: เชื่อมตรงอยู่ = ถาม Google ห่างขึ้น (เดิม 6 วิ) ลดงานเครื่องขาย
    };
    tick();
  }
};
window.Display = Display;
if (Display.bc) Display.bc.onmessage = e => { if (e.data && e.data.reply) return Display.reply(e.data.reply); if (e.data && e.data.hello && Display.last && S.view === 'pos') Display.bc.postMessage(Display.last); };
addEventListener('storage', e => { if (e.key === 'mm_dispReply' && e.newValue && Display.askCb) { try { Display.reply(JSON.parse(e.newValue)); } catch (x) { } } });
document.addEventListener('mm:booted', () => Display.listen());

/* ===== โฆษณาฝั่งขวาของจอลูกค้า =====
   ไฟล์อยู่ใน Google Drive (โฟลเดอร์ "โฆษณาจอลูกค้า") — ชีตเก็บแค่รายการชื่อไฟล์ ไม่หนักฐานข้อมูล
   จอลูกค้าโหลดแต่ละไฟล์ครั้งเดียวแล้วเก็บไว้ในเครื่อง (IndexedDB) เปิดครั้งต่อไปเล่นได้ทันทีแม้เน็ตช้า */
const ADS_DEF = { on: false, idle: true, fit: 'contain', items: [] };
const adsCfg = () => { const c = cfg('displayAds', ADS_DEF); return { on: !!c.on, idle: c.idle !== false, fit: c.fit === 'cover' ? 'cover' : 'contain', items: (c.items || []).filter(x => x && x.id).map(x => ({ id: x.id, t: x.t === 'v' ? 'v' : 'i', s: Math.max(3, Math.min(60, +x.s || 8)) })) }; };
const AdFiles = {
  urls: {}, wait: {},
  async url(id) {
    if (this.urls[id]) return this.urls[id];
    if (this.wait[id]) return this.wait[id];
    return this.wait[id] = (async () => {
      const ce = await Cache.get('ad_' + id); let du = ce && ce.v;
      if (!du) {
        if (!S.apiUrl) throw new Error('no file');
        const r = await fetch(S.apiUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'adGet', payload: { id } }) }).then(x => x.json());
        if (!r.ok) throw new Error(r.error || 'load');
        du = 'data:' + r.mime + ';base64,' + r.base64; await Cache.set('ad_' + id, du);
      }
      delete Cache.mem['ad_' + id]; // ไม่ค้างไฟล์ใหญ่ไว้ในหน่วยความจำ 2 ชุด
      const blob = await (await fetch(du)).blob();
      return this.urls[id] = URL.createObjectURL(blob);
    })().finally(() => delete this.wait[id]);
  },
  async put(id, dataUrl) { await Cache.set('ad_' + id, dataUrl); delete Cache.mem['ad_' + id]; },
  drop(id) { Cache.del('ad_' + id); if (this.urls[id]) { URL.revokeObjectURL(this.urls[id]); delete this.urls[id]; } },
  drop0(id) { if (this.urls[id]) { URL.revokeObjectURL(this.urls[id]); delete this.urls[id]; } }   // คืนหน่วยความจำ (ไฟล์ยังเก็บในเครื่อง)
};
// เล่นวนทีละรายการ: รูปค้างตามวินาทีที่ตั้ง · วิดีโอเล่นจนจบ (ปิดเสียง) · ไฟล์ไหนโหลดไม่ได้ข้ามไป
const AdPlayer = {
  el: null, key: '', list: [], i: -1, t: null, fails: 0, fit: 'contain',
  set(ads) {
    if (!this.el) { this.el = document.createElement('div'); this.el.className = 'adv'; }
    const list = ads && ads.on ? ads.items : [], key = JSON.stringify([list, ads && ads.fit]);
    this.fit = (ads && ads.fit) || 'contain'; this.el.dataset.fit = this.fit;
    if (key === this.key) return list.length > 0;
    this.key = key; this.list = list; this.i = -1; this.fails = 0; clearTimeout(this.t);
    list.forEach(x => { if (x.t !== 'y') AdFiles.url(x.id).catch(() => { }); }); // โหลดล่วงหน้าทั้งหมด (คลิป YouTube เล่นจากเน็ต)
    this.ytKill();
    if (list.length) this.next(); else this.el.innerHTML = '';
    return list.length > 0;
  },
  async next() {
    clearTimeout(this.t); if (!this.list.length) return;
    if (this.fails >= this.list.length) { this.fails = 0; this.t = setTimeout(() => this.next(), 15000); return; }
    this.i = (this.i + 1) % this.list.length; const it = this.list[this.i], key = this.key;
    this.ytKill();
    if (it.t === 'y') return this.playYT(it, key);
    let u; try { u = await AdFiles.url(it.id); } catch (e) { this.fails++; return key === this.key && this.next(); }
    if (key !== this.key) return; this.fails = 0;
    if (it.t === 'v') {
      const v = document.createElement('video'); v.src = u; v.muted = true; v.playsInline = true; v.autoplay = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
      if (this.list.length === 1) v.loop = true; else v.onended = () => this.next();
      v.onerror = () => { this.fails++; this.next(); };
      this.el.replaceChildren(v); DispSound.apply(v); if (v.paused) v.play().catch(() => { });
      this.t = setTimeout(() => this.next(), 5 * 60000); // กันวิดีโอค้าง
    } else {
      const im = new Image(); im.src = u; im.alt = ''; this.el.replaceChildren(im);
      if (this.list.length > 1) this.t = setTimeout(() => this.next(), it.s * 1000);
    }
  },
  // v2.7.36: คลิป YouTube / Shorts แนวตั้งในช่องโฆษณาฝั่งขวา — ซ่อนชื่อคลิป/ปุ่ม (ขยายกรอบเกินบน-ล่าง + แผ่นใสกันแตะ) · จบแล้วไปรายการถัดไป
  ytKill() { if (this.yt) { try { this.yt.destroy(); } catch (e) { } this.yt = null; } },
  async playYT(it, key) {
    const skip = () => { if (key !== this.key) return; this.ytKill(); this.fails++; this.next(); };
    try { await YTApi.load(); } catch (e) { return skip(); }
    if (key !== this.key) return;
    const d = document.createElement('div'), sh = document.createElement('div'), w = document.createElement('div');
    w.className = 'advyt'; sh.className = 'ytsh'; w.append(d, sh); this.el.replaceChildren(w);
    let started = 0; const one = this.list.length === 1;
    this.yt = new YT.Player(d, {
      videoId: it.yt, host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%',
      playerVars: { autoplay: 1, mute: 1, controls: 0, playsinline: 1, rel: 0, modestbranding: 1, iv_load_policy: 3, disablekb: 1, fs: 0, cc_load_policy: 0 },
      events: {
        onReady: e => { try { e.target.mute(); if (DispSound.want()) { e.target.setVolume(Math.round(DispSound.vol() * 100)); e.target.unMute(); } } catch (er) { } e.target.playVideo(); },
        onStateChange: e => { if (e.data === 1) { started = 1; this.fails = 0; } if (e.data === 2 && this.yt === e.target) { try { e.target.playVideo(); } catch (er) { } } if (e.data === 0) { if (one) { e.target.seekTo(0); e.target.playVideo(); } else this.next(); } },
        onError: () => skip()
      }
    });
    this.t = setTimeout(() => { if (!started && key === this.key) skip(); else if (key === this.key && !one) this.t = setTimeout(() => this.next(), 5 * 60000); }, 20000);
  },
  mount(slot) { if (!slot || !this.el) return; const det = !this.el.isConnected; slot.appendChild(this.el); const ci = this.list[this.i]; if (det && ci && ci.t === 'y' && this.el.querySelector('.advyt')) { clearTimeout(this.t); this.ytKill(); this.playYT(ci, this.key); } /* กลับมาจากหน้า QR/ชำระเงิน → เล่นคลิป YouTube ต่อ */ const v = this.el.querySelector('video'); if (v) { DispSound.apply(v); if (v.paused) v.play().catch(() => { }); } }
};
/* ---------- v2.7.16: เสียงบนจอลูกค้า (เจ้าของตั้งครั้งเดียว ใช้กับจอลูกค้าทุกเครื่อง) ----------
   - เปิด/ปิดเสียง · ระดับเสียง · เงียบระหว่างคิดเงิน (ค่าเริ่มต้น) ให้พนักงานคุยกับลูกค้าได้
   - เบราว์เซอร์ไม่ยอมให้เล่นเสียงเองจนกว่าจะแตะจอ 1 ครั้ง (ยกเว้นติดตั้งเป็นแอป "May จอลูกค้า") → เล่นแบบเงียบไปก่อน + ป้าย "แตะจอเพื่อเปิดเสียง" */
const SND_DEF = { on: false, vol: 80, sale: false };
const sndCfg = () => { const c = cfg('displaySound', SND_DEF); return { on: !!c.on, vol: Math.max(5, Math.min(100, +c.vol || 80)), sale: !!c.sale }; };
const DispSound = {
  c: { ...SND_DEF }, mode: 'idle', blocked: false,
  set(c, mode) { const k = JSON.stringify([c, mode]); this.c = { ...SND_DEF, ...(c || {}) }; this.mode = mode; if (k !== this.k) { this.k = k; this.applyAll(); } },
  want() { return !!this.c.on && (this.mode === 'idle' || (this.mode === 'sale' && this.c.sale)); },   // ask / hold = เงียบ
  vol() { return Math.max(.05, Math.min(1, (+this.c.vol || 80) / 100)); },
  // <video>: ต้องการเสียง → ลองเปิดเสียง ถ้าเบราว์เซอร์ไม่ยอม กลับเป็นเงียบแล้วรอแตะจอ
  apply(v) {
    if (!v || !v.isConnected) return; v.volume = this.vol();
    if (!this.want()) { if (!v.muted) v.muted = true; if (v.paused) v.play().catch(() => { }); return; }
    if (!v.muted && !v.paused) return;
    v.muted = false;
    v.play().then(() => this.ok()).catch(e => { this.err = e && e.name; if (e && e.name === 'AbortError') return setTimeout(() => this.apply(v), 300); v.muted = true; v.play().catch(() => { }); this.need(); });
  },
  applyAll() { [AdPlayer.el, IdleVid.el].forEach(el => el && el.querySelectorAll('video').forEach(v => this.apply(v))); IdleVid.ytSound(); },
  ok() { this.blocked = false; const b = document.getElementById('sndb'); if (b) b.remove(); },
  need() {
    this.blocked = true; if (document.getElementById('sndb') || !document.querySelector('.dsp')) return;
    const b = document.createElement('div'); b.id = 'sndb'; b.textContent = '🔇 แตะจอ 1 ครั้งเพื่อเปิดเสียง';
    b.style.cssText = 'position:fixed;left:50%;bottom:2vmin;transform:translateX(-50%);z-index:60;background:#000b;color:#fff;border-radius:99px;padding:1vmin 3vmin;font-size:2.6vmin;pointer-events:none';
    document.body.appendChild(b);
  },
  // วิดีโอที่ไม่ได้อยู่บนจอแล้ว (เช่น เริ่มคิดเงิน) → หยุด ไม่ให้เสียงค้าง
  sweep() {
    [AdPlayer.el, IdleVid.el].forEach(el => { if (el && !el.isConnected) el.querySelectorAll('video').forEach(v => { try { v.pause(); } catch (e) { } }); });
    if (IdleVid.el && !IdleVid.el.isConnected) IdleVid.park();
  }
};
// แตะจอครั้งแรก = อนุญาตเสียง (ใช้ร่วมกับแตะเพื่อเต็มจอ)
['pointerdown', 'pointerup', 'click', 'touchend', 'keydown'].forEach(ev => addEventListener(ev, () => { if (DispSound.blocked) { DispSound.blocked = false; DispSound.ok(); DispSound.applyAll(); } }, true));   // เรียกเล่นในจังหวะที่แตะทันที (เบราว์เซอร์นับเป็นการอนุญาต)

// YouTube IFrame API (โหลดเมื่อมีคลิป YouTube ในรายการเท่านั้น)
const YTApi = {
  p: null, failAt: 0,
  load() {
    if (window.YT && YT.Player) return Promise.resolve();
    if (Date.now() - this.failAt < 300000) return Promise.reject(new Error('yt-off'));
    if (this.p) return this.p;
    return this.p = new Promise((res, rej) => {
      const prev = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { try { prev && prev(); } catch (e) { } res(); };
      const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => rej(new Error('yt-load')); document.head.appendChild(s);
      setTimeout(() => rej(new Error('yt-timeout')), 15000);
    }).catch(e => { this.p = null; this.failAt = Date.now(); throw e; });
  }
};

// วิดีโอหน้าจอตอนว่าง: หลายคลิปเล่นต่อกันวนไป · ไฟล์ที่อัปโหลดโหลดมาเก็บในเครื่องครั้งเดียว (เล่นได้แม้เน็ตหลุด) · YouTube เล่นเมื่อมีเน็ต · คลิปไหนเล่นไม่ได้ข้ามไป
const IdleVid = {
  el: null, key: '', list: [], i: -1, t: null, fails: 0, yt: null, url: '', slot: null,
  set(list) {
    if (!this.el) { this.el = document.createElement('div'); this.el.className = 'ivp'; }
    const key = JSON.stringify(list || []);
    if (key === this.key) return;
    this.key = key; this.list = list || []; this.i = -1; this.fails = 0; this.stop();
    this.prefetch();
    if (this.list.length) this.next();
  },
  // โหลดไฟล์คลิปทุกตัวมาเก็บในเครื่องล่วงหน้า (ทีละไฟล์ ไม่กินหน่วยความจำ)
  async prefetch() {
    const key = this.key;
    for (const x of this.list) { if (key !== this.key) return; if (x.t !== 'f') continue; try { const ce = await Cache.get('ad_' + x.id); delete Cache.mem['ad_' + x.id]; if (!ce && S.apiUrl) { const r = await fetch(S.apiUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'adGet', payload: { id: x.id } }) }).then(z => z.json()); if (r.ok) await AdFiles.put(x.id, 'data:' + r.mime + ';base64,' + r.base64); } } catch (e) { } }
  },
  stop() { clearTimeout(this.t); if (this.yt) { try { this.yt.destroy(); } catch (e) { } this.yt = null; } if (this.el) this.el.replaceChildren(); if (this.cur) { AdFiles.drop0(this.cur); this.cur = ''; } },
  park() { clearTimeout(this.t); if (this.yt) { try { this.yt.destroy(); } catch (e) { } this.yt = null; } if (this.el) this.el.querySelectorAll('video').forEach(v => { try { v.pause(); } catch (e) { } }); this.parked = 1; },
  mount(slot) {
    if (!slot || !this.el) return; this.slot = slot; slot.appendChild(this.el); this.empty(!!this.isEmpty && this.fails > 0);
    if (this.parked) { this.parked = 0; const v = this.el.querySelector('video'); if (v) DispSound.apply(v); else this.next(); }
    else { const v = this.el.querySelector('video'); if (v) DispSound.apply(v); }
  },
  empty(on) {
    this.isEmpty = !!on; const w = this.slot && this.slot.closest('.ivw'); if (!w) return; w.style.display = on ? 'none' : '';
    const h = (w.classList.contains('ivfull') ? w.parentElement.querySelector('.iright') : w.parentElement); const hd = h && h.querySelector('.ihd'); if (hd && !w.classList.contains('ivfull')) hd.classList.toggle('sm', !on);
    const dd = document.getElementById('d'); if (dd && w.isConnected) dd.classList.toggle('vfs', !on && w.classList.contains('ivfull'));   // ไม่มีคลิปเล่นได้ → กลับเป็นหน้าจอว่างปกติ
  },
  async next() {
    clearTimeout(this.t); if (!this.list.length || this.parked) return;
    if (this.fails >= this.list.length) { this.fails = 0; this.empty(true); this.t = setTimeout(() => this.next(), 60000); return; }   // ไม่มีคลิปไหนเล่นได้ → ซ่อนกรอบ ลองใหม่ทุก 1 นาที
    this.i = (this.i + 1) % this.list.length; const it = this.list[this.i], key = this.key, one = this.list.length === 1;
    const skip = () => { if (key !== this.key) return; this.fails++; this.next(); };
    if (this.yt) { try { this.yt.destroy(); } catch (e) { } this.yt = null; }
    if (it.t === 'yt') {
      if (!navigator.onLine) return skip();
      try { await YTApi.load(); } catch (e) { return skip(); }
      if (key !== this.key || this.parked) return;
      // v2.7.34: ไม่ให้เห็นชื่อคลิป/ปุ่มของ YouTube — ขยายกรอบเกินบน-ล่าง (ตัดแถบชื่อ/โลโก้ออกนอกจอ) + แผ่นใสกันแตะ (แตะแล้วไม่หยุด ไม่ขึ้นปุ่ม)
      const d = document.createElement('div'), sh = document.createElement('div'); sh.className = 'ytsh';
      this.el.classList.add('ivyt'); this.el.replaceChildren(d, sh); if (this.cur) { AdFiles.drop0(this.cur); this.cur = ''; }
      let started = 0;
      this.yt = new YT.Player(d, {
        videoId: it.v, host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%',
        playerVars: { autoplay: 1, mute: 1, controls: 0, playsinline: 1, rel: 0, modestbranding: 1, iv_load_policy: 3, disablekb: 1, fs: 0, cc_load_policy: 0 },
        events: {
          onReady: e => { this.ytNoCC(e.target); this.ytSound(); e.target.playVideo(); },
          onApiChange: e => this.ytNoCC(e.target),   // v2.7.18: ปิดคำบรรยาย (CC) อัตโนมัติ
          onStateChange: e => { if (e.data === 1 && !this.ccOff) { this.ccOff = 1; this.ytNoCC(e.target); } if (e.data === -1 || e.data === 0) this.ccOff = 0; if (e.data === 2 && this.yt === e.target && !this.parked) { try { e.target.mute(); e.target.playVideo(); } catch (er) { } if (DispSound.want()) DispSound.need(); } if (e.data === 1) { started = 1; this.fails = 0; this.empty(false); } if (e.data === 0) { if (one) { e.target.seekTo(0); e.target.playVideo(); } else this.next(); } },
          onError: () => skip()
        }
      });
      this.t = setTimeout(() => { if (!started && key === this.key) skip(); }, 20000);   // โหลดไม่ขึ้นใน 20 วิ → ข้าม
      return;
    }
    let u;
    try { u = it.t === 'f' ? await AdFiles.url(it.id) : it.v; } catch (e) { return skip(); }
    if (key !== this.key || this.parked) return;
    const v = document.createElement('video'); v.src = u; v.muted = true; v.playsInline = true; v.autoplay = true; v.setAttribute('playsinline', '');
    if (one) v.loop = true; else v.onended = () => this.next();
    v.onerror = () => skip(); v.onplaying = () => { this.fails = 0; this.empty(false); };
    const prev = this.cur; this.el.classList.remove('ivyt'); this.el.replaceChildren(v); this.cur = it.t === 'f' ? it.id : '';
    if (prev && prev !== this.cur) AdFiles.drop0(prev);
    DispSound.apply(v); if (v.paused) v.play().catch(() => { });
    this.t = setTimeout(() => this.next(), one ? 6 * 3600e3 : 10 * 60000);   // กันคลิปค้าง
  },
  // ปิดคำบรรยาย/ซับไตเติลของ YouTube (เปิดค้างไว้จากบัญชีหรือเจ้าของคลิปบังคับ) · ซับที่ฝังในภาพมาจากต้นคลิป ปิดไม่ได้
  ytNoCC(p) { try { p.unloadModule && (p.unloadModule('captions'), p.unloadModule('cc')); p.setOption && p.setOption('captions', 'track', {}); } catch (e) { } },
  // YouTube: เปิด/ปิดเสียงตามการตั้งค่า · เบราว์เซอร์ไม่ยอม (ยังไม่แตะจอ) → เงียบไว้ก่อน
  ytSound() {
    const p = this.yt; if (!p || !p.mute) return;
    try {
      if (!DispSound.want()) { p.mute(); return; }
      p.setVolume(Math.round(DispSound.vol() * 100)); p.unMute(); p.playVideo();
      setTimeout(() => { try { if (this.yt !== p) return; if (p.getPlayerState() !== 1 || p.isMuted()) { p.mute(); p.playVideo(); DispSound.need(); } else DispSound.ok(); } catch (e) { } }, 1800);
    } catch (e) { }
  }
};
/* ---------- v2.7.25: ปิดจอลูกค้าตอนปิดร้าน (เจ้าของตั้งครั้งเดียว ใช้กับจอลูกค้าทุกเครื่อง) ----------
   ถึงเวลาปิด → หยุดวิดีโอ/เสียง ขึ้นจอดำ ปล่อย wake lock ให้จอดับเองตามเวลาพักหน้าจอของแท็บเล็ต
   มีการคิดเงินระหว่างนั้น → แสดงรายการตามปกติ · แตะจอดำ = เปิดชั่วคราว 15 นาที
   ทำงานเฉพาะในหน้าจอลูกค้า (เช็กเวลาทุก 30 วิ) — เครื่องขายไม่มีงานเพิ่ม */
const SLP_DEF = { on: true, off: '20:00', open: '06:00' };
const slpCfg = () => { const c = cfg('displaySleep', SLP_DEF), ok = v => /^\d{1,2}:\d{2}$/.test(v || ''); return { on: c.on !== false, off: ok(c.off) ? c.off : SLP_DEF.off, open: ok(c.open) ? c.open : SLP_DEF.open }; };
const hm2m = v => { const [h, m] = String(v).split(':'); return (+h % 24) * 60 + (+m || 0); };
const bkkMin = () => { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).split(':'); return (+h % 24) * 60 + (+m || 0); };
const inSleep = (c, m = bkkMin()) => { if (!c || !c.on) return false; const a = hm2m(c.off), b = hm2m(c.open); if (a === b) return false; return a < b ? (m >= a && m < b) : (m >= a || m < b); };
const hmTxt = v => v === '00:00' ? '00:00 (เที่ยงคืน)' : v + ' น.';
const DispSleep = {
  c: null, until: 0, on: false,
  due(c) {
    if (c && JSON.stringify(c) !== JSON.stringify(this.c)) { this.c = c; try { localStorage.setItem('mm_dispSlp', JSON.stringify(c)); } catch (e) { } }   // จำไว้: เปิดจอใหม่ตอนกลางคืน (เครื่องขายปิดแล้ว) ก็ยังรู้เวลา
    if (!this.c) try { this.c = JSON.parse(localStorage.getItem('mm_dispSlp') || 'null'); } catch (e) { }
    return inSleep(this.c) && Date.now() > this.until;
  }
};
// wake lock เก็บตัวที่ขอไว้ จะได้ปล่อยตอนปิดร้านได้ (เดิมขอไว้ตลอดจอไม่ดับ)
const WakeL = {
  s: null,
  async req() { if (DispSleep.on || document.hidden || !navigator.wakeLock || (this.s && !this.s.released)) return; try { const w = await navigator.wakeLock.request('screen'); this.s = w; if (DispSleep.on) this.rel(); } catch (e) { } },   // ปิดร้านระหว่างรอ → ปล่อยทันที
  rel() { try { this.s && this.s.release(); } catch (e) { } this.s = null; }
};
const dispLogoHTML = (m, img, shop, brandW, big) => m === 'image' && img ? `<img src="${img}" alt="" style="height:${big ? 'clamp(60px,22vmin,200px)' : 'clamp(26px,7vmin,60px)'};width:auto;max-width:${big ? '92%' : '60vw'};object-fit:contain;display:block">` : m === 'name' ? `<b>${esc(shop || 'ร้านเมย์ มินิมาร์ท')}</b>` : `<img src="${brandW || 'logo-white.png'}" alt="ร้านเมย์ Mini Mart" style="height:${big ? 'clamp(60px,22vmin,200px)' : 'clamp(28px,7.5vmin,64px)'};width:auto;max-width:${big ? '92%' : '60vw'};object-fit:contain;display:block">`;
const bkk = () => new Date().toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' });
const LB = v => `<span class="cu">฿</span>${money(v, num(v) % 1 ? 2 : 0)}`;

VIEWS.display = (root, hash) => {
  document.body.classList.add('full');
  const code = (String(hash || '').split('-')[1] || '').trim();
  // จำรหัสจอนี้ไว้ — ติดตั้งเป็นแอป "จอลูกค้า" แล้วเปิดจากไอคอน จะเข้าหน้านี้เต็มจอทันที
  try { if (code) localStorage.setItem('mm_dispOwnCode', code); } catch (e) { }
  try { const lk = document.querySelector('link[rel=manifest]'); if (lk && !/display\.webmanifest/.test(lk.href)) lk.href = 'display.webmanifest?v=2'; } catch (e) { }
  WakeL.req();
  root.innerHTML = `<style>
   .dsp{position:fixed;inset:0;background:#fff;display:flex;flex-direction:column;font-family:var(--fh);color:#111;overflow:hidden}
   .dsp .cu{opacity:.38;font-weight:400;margin-right:.08em}
   .dsp .hd{display:flex;align-items:center;gap:8px;padding:max(8px,1.4vmin) max(28px,5vmin) max(8px,1.4vmin) max(32px,6vmin);background:var(--red);color:#fff;font-size:clamp(14px,3.2vmin,26px);flex:none}
   .dsp .hd .sh{flex:1;min-width:0;display:flex;align-items:center;white-space:nowrap;overflow:hidden}
   .dsp .hd .sh img{height:clamp(26px,7vmin,60px);width:auto;max-width:60vw;object-fit:contain;display:block}
   .dsp .lgo{font-family:var(--flogo);font-style:italic;display:inline-flex;align-items:baseline;gap:.25em;line-height:1}
   .dsp .lgo small{font-size:.55em;font-weight:700;font-style:normal}
   .dsp .lgo b{font-size:1.45em;font-weight:800;letter-spacing:-1px}
   .dsp .lgo i{font-size:.7em;font-weight:600}
   .dsp .hd .ck{font-weight:800;font-variant-numeric:tabular-nums;font-size:clamp(20px,6vmin,48px);line-height:1}
   .dsp [hidden]{display:none!important}
   .dsp .bd{flex:1;display:flex;min-height:0}
.dsp .bd{position:relative}.dsp.vfs .ft{display:none}.dsp.sfs .ft{display:none}.dsp .bd>.ivw.ivfull .ivs,.dsp .bd>.ivw.ivfull .ivp{width:100%;height:100%}.dsp .bd>.ivw.ivfull video,.dsp .bd>.ivw.ivfull iframe{width:100%;height:100%;border:0;display:block;object-fit:contain;background:#000}.dsp .bd>.ivw.ivfull{position:absolute;inset:0;z-index:5;max-width:none;width:100%;height:100%;aspect-ratio:auto;border-radius:0;margin:0;box-shadow:none;background:#000}
/* v2.7.18: เต็มจอจริง — วิดีโอเต็มทั้งจอ แถบแดง (โลโก้+เวลา) วางทับด้านบน · ขยายให้เต็มกรอบไม่มีขอบดำ (ตัดขอบที่เกินเล็กน้อย) */
.dsp.vfs .hd{position:relative;z-index:20;box-shadow:0 2px 10px #0004}
.dsp.vfs .bd>.ivw.ivfull{position:fixed;inset:0;z-index:5;overflow:hidden}
.dsp.vfs .bd>.ivw.ivfull .ivp{position:relative;overflow:hidden}
.dsp.vfs .bd>.ivw.ivfull video{object-fit:cover}
.dsp.vfs .bd>.ivw.ivfull iframe{position:absolute;left:50%;top:50%;width:max(100vw,177.78vh)!important;height:max(100vh,56.25vw)!important;transform:translate(-50%,-50%)}
.ivp.ivyt{position:relative;overflow:hidden}.ivp.ivyt iframe{position:absolute;left:0;top:-64px;width:100%!important;height:calc(100% + 128px)!important;pointer-events:none}.ivp.ivyt .ytsh{position:absolute;inset:0;z-index:2;background:transparent}
.dsp.vfs .bd>.ivw.ivfull .ivp.ivyt iframe{left:50%;top:50%;width:max(100vw,177.78vh)!important;height:calc(max(100vh,56.25vw) + 128px)!important}
   .dsp .lst{flex:2;min-width:0;min-height:0;padding:1.5vmin 3vmin;display:flex;flex-direction:column;justify-content:flex-start}
   .dsp .rp{flex:1;min-width:0;background:var(--red);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:1.2vmin;padding:2vmin}
   .dsp .rp .rl{font-size:clamp(16px,4.6vmin,40px);font-weight:600}
   .dsp .rp .rv{font-size:clamp(34px,15vmin,150px);font-weight:800;line-height:1;white-space:nowrap;font-variant-numeric:tabular-nums}
   .dsp .rp .cu{opacity:.55}
   .dsp .rp .rx{font-size:clamp(14px,3.8vmin,30px)}
   .dsp .rp .co{font-size:clamp(14px,4vmin,32px)}
   .dsp .rp .qrl{font-size:clamp(13px,3.4vmin,26px);opacity:.95}
   .dsp .rp.hasqr .rv{font-size:clamp(28px,10vmin,110px)}
   .dsp .gr{flex:none;display:grid;grid-template-columns:minmax(0,1fr) max-content;column-gap:0;row-gap:0;padding-left:3.5ch;align-items:baseline;justify-content:stretch;line-height:1.22;font-weight:600;--rp:0px}
   .dsp .gr.m{grid-template-columns:max-content max-content}
   .dsp .gr.wr{align-items:stretch}
   .dsp .gr.wr>.n>b{white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere}
   .dsp .gr>.n{display:flex;align-items:baseline;gap:.45ch;min-width:0;padding:calc(.06em + var(--rp)) 2.5ch calc(.06em + var(--rp)) 0;border-bottom:1px solid #00000012}
   .dsp .gr>.n>s{text-decoration:none;color:#bbb;font-weight:400;flex:none;margin-right:.15ch}
   .dsp .gr>.n>b{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
   .dsp .gr>.n>i{font-style:normal;color:#777;font-weight:400;font-size:.8em;white-space:nowrap;flex:none}
   .dsp .gr>.a{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;padding:calc(.06em + var(--rp)) 0;border-bottom:1px solid #00000012}
   .dsp .gr>.more{grid-column:1/-1;color:#888;font-size:.72em;font-weight:400;border-bottom:1px dashed #ddd;padding-bottom:.15em;margin-bottom:.1em}
   .dsp .gr>.ln{grid-column:1/-1;height:1px;background:#eee}
   .dsp .gt{flex:none;margin-top:auto;display:flex;align-items:baseline;justify-content:space-between;gap:2ch;border-top:3px solid #222;padding:.08em 0 0 2.5ch;margin-left:0;font-weight:800;line-height:1.2;color:#111}
   .dsp .gt b{font-weight:800}.dsp .gt i{font-style:normal;font-size:.5em;color:#666;font-weight:500;margin-left:.4ch}
   .dsp .gt .a{font-variant-numeric:tabular-nums;white-space:nowrap}
   .dsp .tot{flex:none;background:var(--red);color:#fff;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:1.2vmin 3vmin}
   .dsp .tot .l{font-size:clamp(16px,4.2vmin,34px);line-height:1.15}
   .dsp .tot .v{font-size:clamp(34px,12vmin,120px);font-weight:800;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap}
   .dsp .tot .cu{opacity:.55}
   .dsp .ft{flex:none;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:3px max(28px,5vmin) 3px max(32px,6vmin);font-size:clamp(10px,2.38vmin,18.7px);color:#666;background:#fafafa;border-top:1px solid #eee}
   .dsp .ft .cs{font-weight:800;color:#222;white-space:nowrap;font-size:clamp(13px,3.4vmin,25.5px)}
   .dsp .side{flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#FFF3F4;padding:2vmin 3vmin;text-align:center;gap:1vmin}
   .dsp .qr{background:#fff;padding:1vmin;border-radius:1.6vmin;box-shadow:0 2px 10px #0001}
   .dsp .qr img{display:block;image-rendering:pixelated;width:min(48vh,30vw);height:auto}
   .dsp .cen{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:1.5vmin;padding:3vmin}
   .dsp .mk{font-family:var(--flogo);font-weight:800;font-style:italic;color:var(--red);font-size:clamp(60px,24vmin,220px);line-height:1;letter-spacing:-3px}
   .dsp .huge{font-size:clamp(48px,20vmin,200px);font-weight:800;line-height:1;font-variant-numeric:tabular-nums}
   .dsp .pill{background:#fff;color:var(--red);border-radius:99px;padding:.3em .9em;font-weight:700}
   .dsp .co{background:#FFF7E0;color:#8a5a00;border-radius:1.5vmin;padding:.3em .7em;font-weight:700}
   .dfs{flex:none;border:0;background:#ffffff26;color:#fff;border-radius:10px;width:clamp(34px,7vmin,54px);height:clamp(34px,7vmin,54px);display:flex;align-items:center;justify-content:center;margin-left:4px;cursor:pointer}
   .dfs svg{width:60%;height:60%}
   .dsp .rp:not(.hasqr){justify-content:flex-start;gap:0}
   .dsp .rp .rlg{flex:1 1 0;min-height:0;width:100%;color:#fff;font-size:clamp(22px,6.5vmin,64px);display:flex;align-items:center;justify-content:center}
   .dsp .rp:not(.hasqr)::after{content:'';flex:.35 1 0}
   .dsp .rp .rlg img{max-height:100%!important;max-width:92%!important}
   .dot{display:inline-block;width:.55em;height:.55em;border-radius:50%;background:#bbb;margin-right:.3em;vertical-align:middle}.dot.on{background:#4ade80}
   .dsp .ask{flex:1;min-height:0;display:flex;gap:3vmin;padding:2.5vmin 4vmin 2.5vmin 6vmin;background:#fff}
   .dsp .ask .askq{flex:1.2;min-width:0;display:flex;flex-direction:column;gap:1.6vmin;overflow:auto}
   .dsp .ask .askt{font-size:clamp(20px,5vmin,46px);font-weight:800;line-height:1.2}
   .dsp .ask .asks{font-size:clamp(14px,2.8vmin,24px);color:#555}
   .dsp .ask .askv{font-size:clamp(28px,8vmin,80px);font-weight:800;letter-spacing:1px;border-bottom:4px solid var(--red);padding:.1em 0;font-variant-numeric:tabular-nums;line-height:1.15}
   .dsp .ask .askv.ph{color:#c4c4c4;font-weight:600;font-size:clamp(20px,5vmin,48px)}
   .dsp .ask .askl{font-size:clamp(14px,2.6vmin,22px);font-weight:700;margin-top:.5vmin}
   .dsp .ask .askg{display:grid;grid-template-columns:repeat(auto-fill,minmax(clamp(84px,14vmin,140px),1fr));gap:1.2vmin}
   .dsp .ask .askg button{all:unset;cursor:pointer;display:block}
   .dsp .ask .askg .ptile{min-height:clamp(54px,10vmin,96px)}.dsp .ask .askg .ptile b{font-size:clamp(13px,2.6vmin,22px)}.dsp .ask .askg .ptile i{font-size:clamp(10px,1.8vmin,15px)}
   .dsp .ask .askk{flex:1;min-width:0;display:flex;flex-direction:column;gap:1.4vmin;max-width:62vh}
   .dsp .ask .npad.big{flex:1;gap:1.4vmin;grid-auto-rows:1fr}.dsp .ask .npad.big button{min-height:0;font-size:clamp(24px,6vmin,56px)}
   .dsp .ask .askok{min-height:clamp(52px,11vmin,96px);border:0;border-radius:16px;background:#1f9d4c;color:#fff;font-size:clamp(20px,5vmin,44px);font-weight:800;font-family:inherit;cursor:pointer}
   .dsp .ask .askok:disabled{background:#c9d2cc}
   @media (orientation:portrait){.dsp .ask{flex-direction:column}.dsp .ask .askk{max-width:none;flex:1.3}}
   .dsp .ask .pvr{display:flex;justify-content:space-between;align-items:baseline;gap:2vmin;border-bottom:1px solid #eee;padding:.6vmin 0;font-size:clamp(16px,3.4vmin,30px)}
   .dsp .ask .pvr span{color:#666}.dsp .ask .pvr b{font-weight:800;text-align:right}
   .dsp .ask .pvr b.pvb{font-size:clamp(26px,7vmin,66px);letter-spacing:1px;font-variant-numeric:tabular-nums;color:#111}
   .dsp .ask .pvtile{width:clamp(140px,26vmin,260px)}.dsp .ask .pvtile .ptile{min-height:clamp(70px,13vmin,120px)}.dsp .ask .pvtile .ptile b{font-size:clamp(18px,4vmin,34px)}.dsp .ask .pvtile .ptile i{font-size:clamp(12px,2.4vmin,20px)}
   .dsp .ask .pvsum{justify-content:center;background:#fff5f6;border-radius:2vmin;padding:2vmin 3vmin}.dsp .ask .pvsum .pvr.pvt{border:0;font-size:clamp(22px,5.5vmin,54px)}.dsp .ask .pvsum .pvr.pvt b{color:var(--red)}.dsp .ask .pvsum .pvr.pvt span{font-size:.55em;white-space:nowrap;color:#333;font-weight:700}
   .dsp .ask .pvr.pvbig{flex-direction:column;align-items:flex-start;gap:0}.dsp .ask .pvr.pvbig b{text-align:left;white-space:nowrap}
   .dsp .rp.ad{padding:0;gap:0;justify-content:stretch}
   .dsp .rp.ad::after{display:none}
   .dsp .adslot{flex:1 1 0;min-height:0;width:100%;display:flex}
   .dsp .adv{flex:1;min-width:0;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden}
   .dsp .adv img,.dsp .adv video{width:100%;height:100%;object-fit:contain;display:block}
   .dsp .adv[data-fit=cover] img,.dsp .adv[data-fit=cover] video{object-fit:cover}
   .dsp .adv .advyt{position:relative;width:100%;height:100%;overflow:hidden}.dsp .adv .advyt iframe{position:absolute;left:0;top:-64px;width:100%!important;height:calc(100% + 128px)!important;pointer-events:none;border:0}.dsp .adv .advyt .ytsh{position:absolute;inset:0;z-index:2}
   .dsp .rp.ad .adx{flex:none;display:flex;flex-wrap:wrap;gap:1vmin;justify-content:center;padding:1vmin}
   .dsp .idl{flex:2;min-width:0}
   @media (orientation:portrait){.dsp .rp.ad{flex:0 0 40%}.dsp .bd{flex-direction:column}.dsp .lst{flex:1}.dsp .rp{flex:none;padding:1.5vmin 3vmin}.dsp .qr img{width:min(64vw,40vh)}}
  </style><div class="dsp" id="d"><div class="hd"><span class="sh" id="sh"></span><span class="ck" id="ck"></span><button class="dfs" id="fs" title="ย่อ/ขยายเต็มจอ"></button></div><div class="bd" id="bd"></div><div class="tot" id="tt" hidden></div><div class="ft"><span id="cnt"><span class="dot" id="lk"></span></span><span class="cs" id="cs"></span></div></div>`;
  const bd = $('#bd', root), tt = $('#tt', root);
  // v2.7.25: จอดำตอนปิดร้าน — แตะ = เปิดชั่วคราว 15 นาที
  root.insertAdjacentHTML('beforeend', '<div id="zz" style="position:fixed;inset:0;z-index:85;background:#000;color:#555;display:none;flex-direction:column;align-items:center;justify-content:center;font-family:var(--fh);text-align:center;gap:1.2vmin;cursor:pointer"><div style="font-size:5vmin">🌙 ปิดร้านแล้ว</div><div id="zzt" style="font-size:2.8vmin"></div><div style="font-size:2.4vmin;color:#444">แตะจอเพื่อเปิดชั่วคราว 15 นาที</div></div>');
  $('#zz', root).addEventListener('click', () => { DispSleep.until = Date.now() + 15 * 60000; draw(cur); });
  // ---- หน้ากรอกข้อมูลของลูกค้า (เครื่องขายขอ) ----
  const askSt = { id: '', v: '', pick: '', el: null };
  const sendReply = r => {
    try { Display.bc && Display.bc.postMessage({ reply: r }); } catch (e) { }
    try { localStorage.setItem('mm_dispReply', JSON.stringify({ ...r, t: Date.now() })); } catch (e) { }
    try { Display.rx && Display.rx.readyState === 'open' && Display.rx.send(JSON.stringify({ reply: r })); } catch (e) { }
    if (code && S.apiUrl && !r.partial) sig(code, 'reply', r).catch(() => { });
  };
  const pvDraw = p => {
    if (!askSt.el) { askSt.el = document.createElement('div'); askSt.el.className = 'ask'; bd.after(askSt.el); }
    askSt.id = 'pv'; bd.style.display = 'none'; tt.hidden = true;
    const row = (k, v, big) => v ? `<div class="pvr${big ? ' pvbig' : ''}"><span>${esc(k)}</span><b class="${big ? 'pvb' : ''}">${esc(v)}</b></div>` : '';
    askSt.el.innerHTML = `<div class="askq"><div class="askt">${esc(p.title || 'กรุณาตรวจสอบข้อมูล')}</div><div class="asks">กรุณาตรวจสอบความถูกต้องกับพนักงานก่อนชำระเงิน</div>
        ${p.tile ? `<div class="pvtile">${pickTile(p.tile, 1)}</div>` : ''}
        ${(p.rows || []).map(r => row(r[0], r[1], r[2])).join('')}</div>
      <div class="askk pvsum">${(p.sum || []).map(r => `<div class="pvr${r[2] ? ' pvt' : ''}"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('')}</div>`;
  };
  const askDraw = (a, pv) => {
    if (!a && pv) return pvDraw(pv);
    if (!a) { if (askSt.el) { askSt.el.remove(); askSt.el = null; askSt.id = ''; } bd.style.display = ''; return; }
    if (askSt.id !== a.id) { askSt.id = a.id; askSt.v = String(a.value || ''); askSt.pick = a.pickValue || ''; }
    bd.style.display = 'none'; tt.hidden = true;
    if (!askSt.el) { askSt.el = document.createElement('div'); askSt.el.className = 'ask'; bd.after(askSt.el); }
    const ok = askValid(a, askSt.v, askSt.pick), max = a.field === 'phone' ? 10 : (a.max || 15);
    askSt.el.innerHTML = `<div class="askq"><div class="askt">${esc(a.title || 'กรุณากรอกข้อมูล')}</div>${a.sub ? `<div class="asks">${esc(a.sub)}</div>` : ''}
        <div class="askv${askSt.v ? '' : ' ph'}">${askSt.v ? esc(fmtNum(askSt.v, a.field)) : esc(a.field === 'phone' ? '0XX-XXX-XXXX' : 'แตะตัวเลขด้านขวา')}</div>
        ${a.picks && a.picks.length ? `<div class="askl">${a.pick === 'bank' ? 'เลือกธนาคาร' : 'เลือกเครือข่าย'}</div><div class="askg">${a.picks.map(x => `<button data-pv="${esc(x.code)}">${pickTile(x, askSt.pick === x.code)}</button>`).join('')}</div>` : ''}</div>
      <div class="askk">${padHTML('npad big')}<button class="askok" ${ok ? '' : 'disabled'}>ยืนยัน</button></div>`;
    $$('[data-pk]', askSt.el).forEach(b => b.onclick = () => { const k = b.dataset.pk; if (k === 'del') askSt.v = askSt.v.slice(0, -1); else if (k === 'clr') askSt.v = ''; else if (askSt.v.length < max) askSt.v += k; askDraw(a); sendReply({ id: a.id, partial: 1, value: askSt.v, pick: askSt.pick }); });
    $$('[data-pv]', askSt.el).forEach(b => b.onclick = () => { askSt.pick = b.dataset.pv; askDraw(a); sendReply({ id: a.id, partial: 1, value: askSt.v, pick: askSt.pick }); });
    $('.askok', askSt.el).onclick = () => { if (!askValid(a, askSt.v, askSt.pick)) return; sendReply({ id: a.id, value: askSt.v, pick: askSt.pick }); askSt.el.innerHTML = '<div class="askq" style="justify-content:center;align-items:center;display:flex"><div class="askt">✓ ส่งข้อมูลแล้ว ขอบคุณค่ะ</div></div>'; };
  };
  const tick = () => { const c = $('#ck', root); if (!c) return clearInterval(tk); c.textContent = bkk() + ' น.'; };
  const tk = setInterval(tick, 5000); tick();
  let cur = null, lastAt = 0;
  const fit = (box, grid, items, tot) => {
    // ตัวอักษรใหญ่ที่สุดที่ทุกรายการแสดงครบ (ไม่ล้นจอ ไม่ตัดชื่อ) · แถวรวมชิดขอบล่าง · พื้นที่ที่เหลือกระจายเป็นระยะห่างระหว่างแถว
    const gt = box.querySelector('.gt'), cs = getComputedStyle(box);
    const H = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 2, W = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + 1;
    const minF = Math.max(15, Math.min(22, Math.round(Math.min(innerWidth, innerHeight) / 22)));
    const maxF = Math.max(minF, Math.min(150, Math.round(H / 3.4)));
    const TK = 1.4; // แถวรวมใหญ่กว่ารายการ 1.4 เท่า
    const render = (skip, f, L = items) => {
      const shown = L.slice(skip), old = L.slice(0, skip);
      grid.style.fontSize = f + 'px'; grid.style.setProperty('--rp', '0px');
      grid.innerHTML = (old.length ? `<div class="more">+ ${old.length} รายการก่อนหน้า · ${LB(old.reduce((a, x) => a + num(x.a), 0))}</div>` : '') +
        shown.map(it => { const q = it.w === 'Y' ? num(it.q).toFixed(3).replace(/\.?0+$/, '') + ' กก.' : (num(it.q) !== 1 ? '×' + num(it.q) : ''); return `<div class="n"><s>-</s><b>${esc(it.n)}</b>${q ? `<i>${q}</i>` : ''}</div><div class="a">${LB(it.a)}</div>`; }).join('');
      if (gt) { gt.style.fontSize = Math.round(f * TK) + 'px'; gt.innerHTML = tot ? `<span><b>รวม</b><i>${tot.c} ชิ้น</i></span><span class="a">${LB(tot.a)}</span>` : ''; }
    };
    const used = () => grid.scrollHeight + (gt ? gt.offsetHeight + 4 : 0);
    const fitsH = () => used() <= H;
    const fitsW = () => { grid.classList.add('m'); const ok = grid.scrollWidth <= grid.clientWidth - 2; grid.classList.remove('m'); return ok && (!gt || gt.scrollWidth <= gt.clientWidth + 1); };
    let skip = 0, lo = minF, hi = maxF, best = minF;
    grid.classList.remove('wr'); render(0, minF);
    if (!fitsH()) { // เล็กสุดแล้วยังล้น → ยุบรายการเก่า
      while (skip < items.length - 1) { skip++; render(skip, minF); if (fitsH()) break; }
      return;
    }
    // v2.7.28: 1 รายการ = 1 บรรทัดเสมอ (ไม่ขึ้นบรรทัดที่ 2)
    // 1) ใหญ่สุดที่ทุกแถวพอดีความสูง  2) ย่อทั้งรายการเท่าที่ชื่อทั่วไปต้องการ  3) ชื่อที่ยาวผิดปกติ ย่อเฉพาะแถวนั้น (ไม่ทำให้ทุกรายการเล็กตาม)
    const gtOk = () => !gt || gt.scrollWidth <= gt.clientWidth + 1;
    // v2.7.28: 1–5 รายการ ใช้ขนาดเท่ากับตอนมี 5 รายการ (ใหญ่สุด) · มากกว่า 5 ย่อลงให้พอดีจอ
    if (items.length < 5) { const pad = items.concat(Array.from({ length: 5 - items.length }, () => ({ n: 'ก', q: 1, a: 0 }))); let c5 = minF, l = minF, h = maxF; while (l <= h) { const m = (l + h) >> 1; render(0, m, pad); if (fitsH()) { c5 = m; l = m + 1; } else h = m - 1; } hi = Math.min(hi, c5); }
    while (lo <= hi) { const m = (lo + hi) >> 1; render(0, m); if (fitsH() && gtOk()) { best = m; lo = m + 1; } else hi = m - 1; }
    render(0, best);
    const need = () => [...grid.querySelectorAll('.n>b')].map(b => Math.min(1, b.clientWidth / (b.scrollWidth || 1)));
    render(0, minF); const ws = [...grid.querySelectorAll('.n>b')].map(b => b.scrollWidth), med = ws.slice().sort((x, y) => x - y)[ws.length >> 1] || 1;
    const out = ws.map(w => ws.length > 1 && w > med * 1.5);   // ชื่อยาวกว่าทั่วไปมาก → ย่อเฉพาะแถวนั้น
    let f = minF; lo = minF; hi = best;
    while (lo <= hi) { const m = (lo + hi) >> 1; render(0, m); const ks = need(); if (ks.every((k, i) => k >= (out[i] ? .4 : .9))) { f = m; lo = m + 1; } else hi = m - 1; }
    grid.classList.remove('wr');
    render(0, f);
    grid.querySelectorAll('.n>b').forEach(el => { const k = el.clientWidth / (el.scrollWidth || 1); if (k < 1) el.style.fontSize = Math.max(.4, k * .97).toFixed(3) + 'em'; });
    // ความสูงที่เหลือ → กระจายเป็นระยะห่างแต่ละแถว (ไม่เกินครึ่งตัวอักษร) ให้รายการเต็มพื้นที่ ไม่เว้นว่างก้อนใหญ่
    const rows = grid.querySelectorAll('.a').length, spare = H - used();
    if (rows && spare > 0) grid.style.setProperty('--rp', Math.max(0, Math.min(f * .28, spare / rows / 2 - .5)).toFixed(1) + 'px');
  };
  // ย่อตัวเลขยอดรวมให้พอดีกว้างของแถบแดง
  const fitOne = el => { if (!el) return; const W = el.parentElement.clientWidth * .92; let f = parseFloat(getComputedStyle(el).fontSize); el.style.fontSize = ''; f = parseFloat(getComputedStyle(el).fontSize); while (el.scrollWidth > W && f > 18) { f -= 2; el.style.fontSize = f + 'px'; } };
  let saleAt = 0, holdT = null;
  const draw = s => {
    askDraw(s && s.ask, s && s.pv);
    cur = s;
    // v2.7.24: ลูกค้ากดเบอร์/เลขบัญชีบนจอ (ask) หรือดูข้อมูลที่พนักงานกรอก (pv) = เงียบเสมอ · หลังคิดเงินเสร็จ รอ x วินาทีก่อนเล่นวิดีโอต่อ (เจ้าของตั้ง)
    const busyAsk = !!(s && (s.ask || s.pv)), isIdle = !s || !s.mode || s.mode === 'idle';
    if (!isIdle) saleAt = Date.now();
    const vdl = Math.max(0, Math.min(120, s && s.idle && s.idle.vdelay != null && s.idle.vdelay !== '' ? +s.idle.vdelay : 15)) * 1000;
    const hold = isIdle && saleAt > 0 && Date.now() - saleAt < vdl;
    clearTimeout(holdT); if (hold) holdT = setTimeout(() => { if (Display.cur) draw(Display.cur); }, vdl - (Date.now() - saleAt) + 80);
    // v2.7.25: ช่วงปิดร้าน + จอว่าง → จอดำ หยุดวิดีโอ/เสียง ปล่อยให้จอดับ
    const zz = (DispSleep.want = DispSleep.due(s ? s.slp : undefined)) && isIdle && !hold && !busyAsk;
    if (zz !== DispSleep.on) { DispSleep.on = zz; if (zz) { WakeL.rel(); const h = document.getElementById('fshint'); h && h.remove(); } else WakeL.req(); }
    { const z = $('#zz', root); if (z) { z.style.display = zz ? 'flex' : 'none'; if (zz) $('#zzt', z).textContent = 'จอลูกค้าจะกลับมาเวลา ' + hmTxt(DispSleep.c.open); } }
    IdleVid.hold = hold || busyAsk || zz;
    if (window.DispFx) DispFx.apply($('#d', root), s && s.idle, zz ? 'off' : isIdle && !busyAsk ? 'idle' : 'sale');   // v2.7.26: เอฟเฟกต์ (ตอนขายอยู่หลังรายการ)
    DispSound.set(s && s.snd, busyAsk ? 'ask' : isIdle ? (hold || zz ? 'hold' : 'idle') : 'sale');
    if (zz) { const dd = $('#d', root); dd && dd.classList.remove('vfs'); bd.dataset.ik = ''; bd.innerHTML = ''; tt.hidden = true; clearTimeout(AdPlayer.t); AdPlayer.key = ''; queueMicrotask(() => DispSound.sweep()); return; }
    { const dd = $('#d', root); if (dd) { dd.classList.remove('sfs'); } }
    { const dd = $('#d', root); if (dd) dd.classList.toggle('vfs', !!(IdleVid.full && (!s || !s.mode || s.mode === 'idle') && s && s.idle && s.idle.style !== 'off' && IdleVid.slot && IdleVid.slot.isConnected && !IdleVid.isEmpty)); }
    queueMicrotask(() => DispSound.sweep());
    const lg = (s && s.logo) || '', lm = (s && s.logoMode) || 'mark';
    $('#sh', root).innerHTML = dispLogoHTML(lm, lg, (s && s.shop) || S.settings.shopName, s && s.brandW);
    $('#cs', root).textContent = s && s.cashier ? 'พนักงาน: ' + s.cashier : '';
    const cnt = $('#cnt', root); cnt.innerHTML = `<span class="dot ${Display.rx && Display.rx.readyState === 'open' ? 'on' : ''}" id="lk"></span>` + (s && s.mode !== 'idle' && s.mode !== 'done' && s.count ? `${s.count} รายการ` : '');
    if (!s || s.mode === 'idle' || !s.mode) {
      tt.hidden = true;
      // หน้าจอว่างแบบใหม่ (ภาพเคลื่อนไหว) — ไม่วาดซ้ำถ้าเนื้อหาเดิม (ไม่ให้ภาพ/วิดีโอเริ่มใหม่ทุกครั้ง)
      if (s && s.idle && s.idle.style !== 'off' && window.idleScene) {
        const vids = (window.idleVidsOn ? idleVidsOn(s.idle) : window.idleVids ? idleVids(s.idle) : []);
        // v2.7.26: ช่วงรอเล่นวิดีโอ (หลังคิดเงิน/ลูกค้ากดเบอร์) = หน้าจอแบบไม่มีวิดีโอ (จัดวางแยกได้) · ธีมตามวันที่
        const hide = !!(vids.length && IdleVid.hold), th = window.idleTheme ? idleTheme(s.idle) : '';
        DispSleep.th = th;
        const vfull = vids.length && !hide && idleVLay(s.idle) === 'full';   // v2.7.17: วิดีโอเต็มจอ เหลือแถบแดงบน (ค่าเริ่มต้น)
        IdleVid.full = !!vfull;
        const adsIdle = !vids.length && s.ads && s.ads.on && s.ads.idle && s.ads.items && s.ads.items.length;
        const ik = JSON.stringify([s.idle, s.welcome, s.promo, s.shop, (s.brandC || '').length, adsIdle ? s.ads : 0, hide ? 1 : 0, th]);
        const vfsFix = () => { const dd = $('#d', root); if (dd) { dd.classList.toggle('vfs', !!(IdleVid.full && IdleVid.slot && IdleVid.slot.isConnected && !IdleVid.isEmpty)); dd.classList.toggle('sfs', !!$('.idsc.still', bd)); } };
        const vidOn = slot => { if (!vids.length || !slot) return IdleVid.set([]); IdleVid.set(vids); IdleVid.slot = slot;
          if (IdleVid.hold) { IdleVid.park(); IdleVid.empty(true); IdleVid.isEmpty = true; return; }   // พักวิดีโอ: แสดงหน้าจอว่างปกติแทน
          if (!IdleVid.el.isConnected || IdleVid.parked || IdleVid.el.parentElement !== slot) { IdleVid.isEmpty = false; IdleVid.mount(slot); } else IdleVid.empty(false); };
        if (bd.dataset.ik === ik && $('.idsc', bd)) { if (hide) { IdleVid.set(vids); IdleVid.park(); } else vidOn($('.ivs', bd)); vfsFix(); return; }
        bd.dataset.ik = ik;
        if (hide) { IdleVid.set(vids); IdleVid.park(); }
        bd.innerHTML = idleScene(s, false, { novid: hide });
        if (hide) { /* วิดีโอพักไว้ เล่นต่อเมื่อพ้นช่วงรอ */ } else if (vids.length && $('.ivs', bd)) { if (vfull) { const w = $('.ivs', bd).closest('.ivw'); if (w) { w.classList.add('ivfull'); bd.appendChild(w); } } vidOn($('.ivs', bd)); } else IdleVid.set([]);
        if (adsIdle && $('.iright', bd)) { const r = $('.iright', bd); r.insertAdjacentHTML('afterbegin', '<div class="ivw"><div class="adslot" id="ads" style="width:100%;height:100%"></div></div>'); const h = $('.ihd', r); h && h.classList.add('sm'); AdPlayer.set(s.ads); AdPlayer.mount($('#ads', root)); }
        idleAfter(bd); vfsFix();
        return;
      }
      bd.dataset.ik = '';
      const idleAd = s && s.ads && s.ads.idle && AdPlayer.set(s.ads);
      bd.innerHTML = `<div class="cen${idleAd ? ' idl' : ''}"><img src="${(s && s.brandC) || 'logo.png'}" alt="ร้านเมย์ Mini Mart" style="width:auto;height:min(46vh,${s && s.ads && s.ads.on && s.ads.idle && s.ads.items.length ? '38vw' : '60vw'});max-width:80vw;object-fit:contain"><div style="font-size:6vmin;margin-top:1vmin">${esc((s && s.welcome) || 'ยินดีต้อนรับ')}</div>${s && s.promo ? `<div style="font-size:4.5vmin;background:var(--green);color:#fff;border-radius:2vmin;padding:1vmin 3vmin">${esc(s.promo)}</div>` : ''}</div>${idleAd ? '<div class="rp ad"><div class="adslot" id="ads"></div></div>' : ''}`;
      if (idleAd) AdPlayer.mount($('#ads', root));
      return;
    }
    if (s.mode === 'done') {
      tt.hidden = true;
      bd.innerHTML = `<div class="cen"><div style="font-size:8vmin;color:var(--green);font-weight:800">ขอบคุณค่ะ 🙏</div>${num(s.change) > 0 ? `<div style="font-size:5vmin">เงินทอน</div><div class="huge" style="color:var(--green)">${LB(s.change)}</div><div style="font-size:4vmin;color:#555">รับเงิน ${LB(s.cash)} · ยอด ${LB(s.total)}</div>` : `<div style="font-size:6vmin">ยอดชำระ ${LB(s.total)}</div>`}${num(s.cashOut) ? `<div class="co" style="font-size:5vmin">รับเงินสด ${LB(s.cashOut)}</div>` : ''}</div>`;
      return;
    }
    const amt = s.mode === 'pay' && s.amount != null ? s.amount : s.total;
    // ฝั่งขวา 1/3 สีแดง: ยอดรวม · QR ชำระเงิน · ส่วนลด · สมาชิก · เงินสดที่ลูกค้าได้รับ (แนวตั้ง: อยู่ด้านล่าง)
    const qr = s.mode === 'pay' && s.qr ? `<div class="qr"><img src="${s.qr}"></div><div class="qrl">สแกนจ่าย${s.qrLabel ? ' · ' + esc(s.qrLabel) : ''}</div>` : '';
    const extras = `${num(s.disc) ? `<div class="rx">ส่วนลด ${LB(s.disc)}</div>` : ''}${s.customer ? `<div class="rx"><span class="pill">${esc(s.customer)}</span></div>` : ''}${num(s.cashOut) ? `<div class="co">รับเงินสด ${LB(s.cashOut)}</div>` : ''}`;
    // โฆษณา: แสดงตอนสแกนสินค้า · ตอนรับชำระ/โชว์ QR กลับเป็นยอดเงินตัวใหญ่ตามเดิม
    const showAd = s.mode === 'cart' && !qr && s.ads && AdPlayer.set(s.ads);
    // v2.7.36: สแกนชิ้นถัดไปไม่สร้างช่องโฆษณาใหม่ (เดิมคลิปเริ่มใหม่/กระตุกทุกครั้งที่สแกน — คลิป YouTube โหลดใหม่ทั้งคลิป) → เปลี่ยนเฉพาะรายการสินค้า
    const rpa = showAd && $('.rp.ad', bd), lst0 = rpa && $('#lst', bd);
    if (rpa && lst0 && AdPlayer.el && rpa.contains(AdPlayer.el)) {
      lst0.className = 'lst'; lst0.removeAttribute('style'); lst0.innerHTML = '<div class="gr" id="gr"></div><div class="gt"></div>';
      const ax = $('.adx', rpa); if (extras) { if (ax) ax.innerHTML = extras; else rpa.insertAdjacentHTML('beforeend', `<div class="adx">${extras}</div>`); } else if (ax) ax.remove();
    }
    else if (showAd) { bd.innerHTML = `<div class="lst" id="lst"><div class="gr" id="gr"></div><div class="gt"></div></div><div class="rp ad"><div class="adslot" id="ads"></div>${extras ? `<div class="adx">${extras}</div>` : ''}</div>`; AdPlayer.mount($('#ads', root)); }
    else bd.innerHTML = `<div class="lst" id="lst"><div class="gr" id="gr"></div><div class="gt"></div></div><div class="rp${qr ? ' hasqr' : ''}">${qr || `<div class="rlg">${dispLogoHTML(s.logoMode || 'mark', s.logo || '', s.shop || S.settings.shopName, s.brandW, true)}</div>`}<div class="rl">${s.mode === 'pay' ? 'ยอดที่ต้องชำระ' : 'รวมทั้งหมด'}</div><div class="rv" id="rv">${LB(amt)}</div>${extras}</div>`;
    tt.hidden = true;
    const items = s.items || [];
    // จำนวนที่ถูกตัดตั้งแต่ฝั่ง POS (ส่งมาแค่ 60 ล่าสุด)
    const extra = Math.max(0, (s.count || items.length) - items.length);
    const all = extra ? [{ n: `(+${extra} รายการ)`, q: 1, a: 0 }].concat(items) : items;
    requestAnimationFrame(() => { const box = $('#lst', root), gr = $('#gr', root); if (box && gr) fit(box, gr, all, { a: amt, c: items.reduce((a, x) => a + (x.w === 'Y' ? 1 : num(x.q) || 1), 0) + extra }); fitOne($('#rv', root)); });
  };
  // โลโก้/โฆษณาที่ได้รับล่าสุด (ส่งมาเฉพาะตอนเปลี่ยน)
  let AS = null, rawLast = null; try { AS = JSON.parse(localStorage.getItem('mm_dispAssets') || 'null'); } catch (e) { }
  // v2.7.17: เครื่องเดียวกัน — ข้อมูลหน้าจอ (โลโก้/หน้าจอว่าง/โฆษณา) มาถึงทีหลังรายการ → วาดใหม่เมื่อมาถึง (เดิมค้างค่าเก่าจนกว่าจะเปลี่ยนอีกครั้ง)
  addEventListener('storage', e => {
    if (e.key !== 'mm_dispAssets' || !rawLast || !rawLast.ak || 'brandC' in rawLast) return;
    try { const L = JSON.parse(e.newValue || 'null'); if (L && L.k === rawLast.ak && (!AS || AS.k !== L.k || JSON.stringify(AS.v) !== JSON.stringify(L.v))) { AS = L; const m = { ...AS.v, ...rawLast }; Display.cur = m; draw(m); } } catch (er) { }
  });
  const AK = ['shop', 'welcome', 'promo', 'logoMode', 'logo', 'brandW', 'brandC', 'ads', 'idle', 'snd', 'slp'];
  let lastSrc = '', lastSeq = 0;
  const accept = s => {
    // เครื่องขายใช้เวอร์ชันใหม่กว่า → จอลูกค้าโหลดตัวเองใหม่ (ไม่ต้องไปกดรีเฟรชที่จอลูกค้า)
    if (s && s.ver && s.ver !== APP_VER && sessionStorage.getItem('mm_dver') !== s.ver) { sessionStorage.setItem('mm_dver', s.ver); location.reload(); return; }
    if (!s) return;
    // ลำดับ: เทียบเลขลำดับของเครื่องที่ส่ง (ไม่พึ่งนาฬิกาที่อาจต่างกันระหว่างเครื่อง)
    if (s.src) { if (s.src === lastSrc ? s.seq <= lastSeq : (s.at && s.at < lastAt - 3000)) return; lastSrc = s.src; lastSeq = s.seq; }
    else if (s.at && s.at <= lastAt) return;
    lastAt = Math.max(lastAt, s.at || 0);
    rawLast = s;
    if ('brandC' in s && s.brandC !== undefined) { AS = { k: s.ak, v: {} }; AK.forEach(k => AS.v[k] = s[k]); }
    else {
      if (!AS || AS.k !== s.ak) { try { const L = JSON.parse(localStorage.getItem('mm_dispAssets') || 'null'); if (L && L.k === s.ak) AS = L; } catch (e) { } }
      if (s.ak && (!AS || AS.k !== s.ak)) { try { Display.rx && Display.rx.readyState === 'open' && Display.rx.send('need'); } catch (e) { } }
      if (AS) s = { ...AS.v, ...s };
    }
    if (s.mode && s.mode !== 'idle') Display.actAt = Date.now();   // กำลังคิดเงิน → ถามเครื่องขายถี่ขึ้น
    Display.cur = s; draw(s); };
  // สถานะล่าสุดที่เครื่องขายเก็บไว้ในเครื่องนี้ (เปิดหน้าขาย + จอลูกค้าในเครื่องเดียวกัน)
  const local = maxAge => { try { const s = JSON.parse(localStorage.getItem('mm_dispState') || 'null'); if (s && (!maxAge || Date.now() - (s.at || 0) < maxAge)) accept(s); } catch (e) { } };
  addEventListener('storage', e => { if (e.key === 'mm_dispState' && e.newValue) { try { accept(JSON.parse(e.newValue)); } catch (x) { } } });
  draw(null); local(30 * 60000);
  addEventListener('resize', () => { clearTimeout(VIEWS.display.rt); VIEWS.display.rt = setTimeout(() => draw(cur), 150); });
  // ฟอนต์โหลดเสร็จทีหลัง (ตัวอักษรกว้างขึ้น) → คำนวณขนาดใหม่ ไม่ให้ชื่อถูกตัด
  if (document.fonts) { document.fonts.ready.then(() => draw(cur)); document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', () => { clearTimeout(VIEWS.display.ft); VIEWS.display.ft = setTimeout(() => draw(cur), 80); }); }
  if (!code) {
    if (Display.bc) { Display.bc.onmessage = e => { if (e.data && !e.data.hello) accept(e.data); }; Display.bc.postMessage({ hello: 1 }); }
  } else if (!S.apiUrl) {
    bd.innerHTML = '<div class="cen" style="font-size:4vmin">เครื่องนี้ยังไม่ได้ตั้งค่า URL เซิร์ฟเวอร์ — ให้เจ้าของร้านตั้งค่าการเชื่อมต่อก่อน แล้วเปิดลิงก์จอลูกค้าอีกครั้ง</div>';
  } else {
    // 1) เชื่อมตรง WebRTC (เร็วที่สุด)
    const connect = async () => {
      if (!('RTCPeerConnection' in window)) return;
      try {
        try { Display.rpc && Display.rpc.close(); } catch (e) { }
        const pc = Display.rpc = new RTCPeerConnection(RTC_CFG);
        const ch = Display.rx = pc.createDataChannel('mm', { ordered: true });
        let rx = Date.now();
        ch.onopen = () => { rx = Date.now(); ch.send('hello'); draw(cur); clearInterval(VIEWS.display.hb); VIEWS.display.hb = setInterval(() => { if (Display.rx !== ch) return clearInterval(VIEWS.display.hb); if (ch.readyState !== 'open') return; try { ch.send('ping'); } catch (e) { } if (Date.now() - rx > 12000) { clearInterval(VIEWS.display.hb); try { ch.close(); pc.close(); } catch (e) { } Display.rx = null; draw(cur); connect(); } }, 4000); };
        ch.onmessage = m => { rx = Date.now(); if (m.data === 'pong') return; try { accept(JSON.parse(m.data)); } catch (e) { } };
        ch.onclose = () => { if (Display.rx !== ch) return; draw(cur); setTimeout(connect, 1000); };
        await pc.setLocalDescription(await pc.createOffer());
        await iceDone(pc);
        const id = Math.random().toString(36).slice(2);
        await sig(code, 'offer', { id, t: Date.now(), sdp: pc.localDescription.toJSON ? pc.localDescription.toJSON() : { type: 'offer', sdp: pc.localDescription.sdp } });
        for (let i = 0; i < 40; i++) {
          await new Promise(r => setTimeout(r, 1500));
          if (Display.rpc !== pc) return;
          const ans = await sig(code, 'answer').catch(() => null);
          if (ans && ans.id === id) { await pc.setRemoteDescription(ans.sdp); setTimeout(() => { if (ch.readyState !== 'open' && Display.rpc === pc) connect(); }, 15000); return; }
        }
        if (Display.rpc === pc) setTimeout(connect, 5000);
      } catch (e) { setTimeout(connect, 8000); }
    };
    connect();
    // 2) สำรองผ่านเซิร์ฟเวอร์ (ถี่เมื่อยังไม่เชื่อมตรง)
    let v = '';
    const poll = async () => {
      const direct = Display.rx && Display.rx.readyState === 'open';
      try {
        const r = await fetch(S.apiUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'displayPull', payload: { code, v } }) }).then(x => x.json());
        if (r && r.ok && !r.same && r.v) { v = r.v; accept(r.state); }
      } catch (e) { }
      // v2.7.31 ลดความร้อน/แบตจอลูกค้า: เดิมถาม Google ทุก 0.7–3 วิ ทั้งวัน (Wi-Fi ทำงานตลอด)
      //   เชื่อมตรงอยู่ = ข้อมูลมาทางช่องตรงทันทีอยู่แล้ว → ถามสำรองทุก 5 วิตอนคิดเงิน / 15 วิตอนว่าง
      //   ไม่ได้เชื่อมตรง = ทุก 0.7 วิตอนคิดเงิน (เร็วเหมือนเดิม) / 2 วิตอนว่าง (ลูกค้าคนแรกช้าขึ้นไม่เกิน ~1 วิ)
      const act = Date.now() - (Display.actAt || 0) < 120000;
      clearTimeout(VIEWS.display.pt); VIEWS.display.pt = setTimeout(poll, document.hidden ? 5000 : direct ? (act ? 5000 : 15000) : DispSleep.on ? 4000 : act ? 700 : 2000);
    };
    VIEWS.display.poll = poll;
    poll();
  }
  // เต็มจอ: ปุ่มย่อ/ขยาย · เปิดเต็มจอเองอัตโนมัติ (เบราว์เซอร์ยอมให้เต็มจอเมื่อมีการแตะ/คลิกครั้งแรก) · จำว่าผู้ใช้ปิดเองหรือไม่
  const fsb = $('#fs', root), isFS = () => !!document.fullscreenElement;
  const paintFS = () => { fsb.innerHTML = I(isFS() ? IC.shrink : IC.expand, 22); };
  const goFS = async () => { try { if (!isFS() && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { } WakeL.req(); paintFS(); };
  fsb.onclick = async e => { e.stopPropagation(); if (isFS()) { LS.set('dispFS', false); try { await document.exitFullscreen(); } catch (x) { } } else { LS.set('dispFS', true); await goFS(); } paintFS(); };
  document.addEventListener('fullscreenchange', paintFS);
  const autoFS = () => { if (LS.get('dispFS', true) && !isFS() && location.hash.indexOf('#display') === 0) goFS(); };
  ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, autoFS, true));
  autoFS(); paintFS();
  // ทางออกสำหรับเครื่องที่ล็อกอิน POS อยู่: แตะค้างที่นาฬิกา 2 วินาที → กลับหน้าขาย (ลูกค้าแตะเล่นไม่เจอ · เครื่องจอลูกค้าที่ไม่ได้ล็อกอินจะไม่มีผล)
  { const ck = $('#ck', root); let ht = 0; const stop = () => clearTimeout(ht);
    if (ck) { ck.addEventListener('pointerdown', () => { stop(); ht = setTimeout(() => { if (!S.user || !S.token) return; try { localStorage.removeItem('mm_dispDev'); } catch (e) { } history.replaceState(null, '', location.pathname); location.reload(); }, 2000); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => ck.addEventListener(ev, stop)); } }
  // เบราว์เซอร์ไม่ยอมให้เต็มจอเองโดยไม่มีการแตะ → ขึ้นป้ายใหญ่ให้แตะ 1 ครั้ง (ถ้าเปิดจากไอคอนแอป "จอลูกค้า" จะเต็มจอเองทันที ไม่ขึ้นป้ายนี้)
  const appMode = () => matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches;
  const hint = () => {
    let h = document.getElementById('fshint');
    const need = LS.get('dispFS', true) && !isFS() && !appMode() && !DispSleep.on && location.hash.indexOf('#display') === 0;   // ปิดร้าน (จอดำ) ไม่ขึ้นป้ายสว่าง
    if (!need) { h && h.remove(); return; }
    if (h) return;
    h = document.createElement('div'); h.id = 'fshint';
    h.style.cssText = 'position:fixed;inset:0;z-index:90;background:rgba(0,0,0,.55);display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-family:var(--fh);text-align:center;padding:4vmin;cursor:pointer';
    h.innerHTML = '<div style="font-size:9vmin;font-weight:800">แตะจอ 1 ครั้ง</div><div style="font-size:4.5vmin;margin-top:1vmin">เพื่อเปิดเต็มจอ</div><div style="font-size:2.6vmin;opacity:.8;margin-top:4vmin;max-width:80vw">ไม่อยากแตะทุกครั้ง: Chrome ⋮ › ติดตั้งแอป / เพิ่มลงในหน้าจอหลัก (ชื่อ "May จอลูกค้า") แล้วเปิดจากไอคอน จะเต็มจอเองทันที</div>';
    h.addEventListener('pointerdown', e => { e.stopPropagation(); h.remove(); goFS(); });   // แตะแล้วป้ายหายเสมอ (กลับมาเมื่อออกจากเต็มจอ)
    document.body.appendChild(h);
  };
  document.addEventListener('fullscreenchange', hint);
  setTimeout(hint, 600);
  // กลับมาแสดงผล (สลับแท็บ/ปลดล็อกจอ): อ่านสถานะล่าสุดทันที ไม่ต้องรอรอบดึงข้อมูลถัดไป
  const wake = () => { if (document.hidden) return; local(); if (Display.bc) try { Display.bc.postMessage({ hello: 1 }); } catch (e) { } if (VIEWS.display.poll) { clearTimeout(VIEWS.display.pt); VIEWS.display.poll(); } };
  document.addEventListener('visibilitychange', () => { wake(); if (!document.hidden) WakeL.req(); });
  addEventListener('pageshow', wake); addEventListener('focus', wake);
  WakeL.req();
  // v2.7.25: เช็กเวลาปิด/เปิดจอทุก 30 วิ (เปลี่ยนสถานะเมื่อไรค่อยวาดใหม่)
  clearInterval(VIEWS.display.zt); VIEWS.display.zt = setInterval(() => { if (location.hash.indexOf('#display') !== 0) return clearInterval(VIEWS.display.zt); const z = DispSleep.due(), t2 = cur && cur.idle && window.idleTheme ? idleTheme(cur.idle) : ''; if (z !== DispSleep.want || (t2 && DispSleep.th && t2 !== DispSleep.th)) draw(cur); }, 30000);
};

// v2.7.26: หน้าตั้งค่าจอลูกค้าแบ่งเป็นแท็บ
const DS_TABS = [['look', '🖼️', 'ภาพนิ่ง · เทศกาล', 'ภาพนิ่งตอนจอว่าง (เปลี่ยนตามเทศกาลได้)'], ['video', '🎬', 'วิดีโอ', 'เปิด/ปิดวิดีโอ คลิป YouTube/อัปโหลด ภาพพื้นหลังหน้าวิดีโอ และเวลารอหลังคิดเงิน'], ['pos', '📐', 'จัดวาง', 'วิดีโอเต็มจอ หรือวางกรอบวิดีโอบนภาพนิ่ง (ลากย้าย/ย่อขยาย)'], ['fx', '✨', 'เอฟเฟกต์', 'หิมะ ริบบิ้น กระดาษสี หยดน้ำ ใบไม้ — ตอนคิดเงินอยู่หลังรายการ ตัวหนังสือชัดเสมอ'], ['ads', '🖼️', 'โฆษณาตอนขาย', 'รูป/วิดีโอฝั่งขวาตอนสแกนสินค้า'], ['time', '🔊', 'เสียง · เวลาปิดจอ', 'เสียงบนจอลูกค้า และปิดจอตอนปิดร้าน'], ['gen', '⚙️', 'โลโก้ · เชื่อมต่อ', 'โลโก้แถบบน การให้ลูกค้ากรอกข้อมูล และการจับคู่จอกับเครื่องนี้']];
(function () { const st = document.createElement('style'); st.textContent = `.dstabs{position:sticky;top:0;z-index:6;display:flex;gap:6px;overflow-x:auto;padding:8px 2px;margin:0 -2px 6px;background:var(--bg);scrollbar-width:none}.dstabs::-webkit-scrollbar{display:none}
.dstabs button{flex:none;display:flex;flex-direction:column;align-items:center;gap:2px;min-width:78px;border:1px solid var(--line);background:var(--card,#fff);color:var(--ink);border-radius:12px;padding:7px 10px;font-size:12.5px;font-weight:700;cursor:pointer;white-space:nowrap}
.dstabs button span{font-size:20px;line-height:1}.dstabs button.on{background:var(--red);border-color:var(--red);color:#fff;box-shadow:0 2px 8px #E3183740}
@media (min-width:900px){.dstabs button{flex:1}}`; document.head.appendChild(st); })();
VIEWS.displayset = el => {
  const code = LS.get('dispCode', ''); const dc = cfg('displayCfg', { welcome: 'ยินดีต้อนรับ', promo: '' });
  const base = location.href.split('#')[0];
  // v2.7.14: การตั้งค่าหน้าจอ/โฆษณา/โลโก้ = ค่ากลางของร้าน (เก็บใน Google) เจ้าของตั้งจากมือถือหรือเครื่องไหนก็ได้ → จอลูกค้าของทุกเครื่องขาย (รวมเครื่องพนักงาน) ดึงไปใช้เอง
  //   ส่วนการจับคู่จอ (แบบที่ 1/2) เป็นของแต่ละเครื่องขาย
  const pairH = `
   <div class="card"><h3>แบบที่ 1 · จอที่สองของเครื่องนี้</h3><p class="small muted" style="margin-top:0">สำหรับคอมพิวเตอร์ที่ต่อจอเสริม หรือแท็บเล็ตที่ต่อจอ — เปิดหน้าต่างจอลูกค้า ลากไปไว้จอที่ 2 แล้วกด “เต็มจอ”</p><button class="btn block" id="op">${I(IC.monitor, 18)} เปิดหน้าต่างจอลูกค้า</button></div>
   <div class="card"><h3>แบบที่ 2 · ใช้แท็บเล็ต/มือถืออีกเครื่องเป็นจอลูกค้า</h3>
     ${!S.apiUrl ? '<div class="alert amber">ต้องเชื่อมต่อเซิร์ฟเวอร์ Google ก่อน (โหมดทดลองใช้ได้เฉพาะแบบที่ 1)</div>' : ''}
     ${code ? `<div class="center"><div class="small muted">รหัสจอของเครื่อง POS นี้</div><div class="disp" style="font-size:40px;letter-spacing:6px;color:var(--red)">${code}</div><div id="qr" style="margin:8px auto;width:160px"></div><div class="small">บนเครื่องจอลูกค้า: เปิดแอปและตั้ง URL เซิร์ฟเวอร์ให้เรียบร้อย แล้วเปิดลิงก์นี้ (หรือสแกน QR)</div><div class="tiny" style="word-break:break-all;background:#fff;padding:6px;border-radius:8px;margin-top:6px">${esc(base)}#display-${code}</div></div>
       <div class="row" style="margin-top:10px"><button class="btn ghost grow" id="cp">คัดลอกลิงก์</button><button class="btn ghost grow" id="off" style="color:var(--red)">ยกเลิกการจับคู่</button></div>`
      : `<button class="btn block" id="pair" ${S.apiUrl ? '' : 'disabled'}>สร้างรหัสจับคู่จอลูกค้า</button>`}
   </div>
`;
  const shH = (t, sub) => `<div style="margin:16px 2px 8px"><div style="font-weight:800;font-size:17px">${t}</div>${sub ? `<div class="small muted">${sub}</div>` : ''}</div>`;
  el.innerHTML = vhead('จอแสดงผลฝั่งลูกค้า', '', 'more') + (isOwner()
    ? shH('🌐 ตั้งค่ากลาง · ใช้กับจอลูกค้าทุกเครื่องขาย', 'ตั้งจากมือถือหรือเครื่องไหนก็ได้ — จอลูกค้าทุกเครื่อง (รวมเครื่องที่พนักงานใช้) เปลี่ยนเองภายใน ~30 วินาที') +
      `<div class="dstabs" id="dstabs">${DS_TABS.map(([k, ic, t]) => `<button data-t="${k}"><span>${ic}</span>${t}</button>`).join('')}</div><div class="small muted" id="dstd" style="margin:-2px 2px 10px"></div>
      <div class="card" id="idc" data-tab="look video pos fx"></div>
      <div class="card" id="adc" data-tab="ads"></div>
      <div data-tab="time"><div class="card" id="snc"></div><div class="card" id="slc"></div></div>
      <div data-tab="gen"><div class="card" id="lgw"><h3>โลโก้แถบบนของจอลูกค้า</h3>
     <label class="row" style="margin-bottom:6px"><input type="radio" name="lgm" value="mark" ${(dc.logoMode || 'mark') === 'mark' ? 'checked' : ''}> โลโก้ร้าน (ตั้งที่ ตั้งค่า › โลโก้ร้าน) — ค่าเริ่มต้น</label>
     <label class="row" style="margin-bottom:6px"><input type="radio" name="lgm" value="image" ${dc.logoMode === 'image' ? 'checked' : ''}> รูปโลโก้ของร้าน (แนวนอน · พื้นโปร่งใสจะสวยที่สุด)</label>
     <label class="row" style="margin-bottom:8px"><input type="radio" name="lgm" value="name" ${dc.logoMode === 'name' ? 'checked' : ''}> ชื่อร้านแบบตัวอักษร</label>
     <div id="lgup" style="margin-bottom:8px"><label class="btn ghost sm">อัปโหลดรูปโลโก้<input type="file" accept="image/*" id="lgf" hidden></label></div>
     <div id="lgp"></div><div class="tiny muted" style="margin-top:6px">กดบันทึก แล้วจอลูกค้าทุกเครื่องจะเปลี่ยนภายใน ~30 วินาที</div><button class="btn green block" id="sv" style="margin-top:10px">💾 บันทึกโลโก้</button></div><div class="card" id="cic"></div>` + shH('🔌 เชื่อมจอลูกค้ากับเครื่องนี้', 'ทำที่เครื่องขายแต่ละเครื่อง (ครั้งเดียว)') + pairH + '</div>'
    : pairH + `<div class="card"><h3>หน้าจอ · โฆษณา · โลโก้บนจอลูกค้า</h3><div class="small muted" style="margin-bottom:10px">เจ้าของร้านเป็นผู้ตั้งค่า (จากมือถือหรือเครื่องไหนก็ได้) — เครื่องนี้ดึงการตั้งค่าใหม่ไปแสดงบนจอลูกค้าเองภายใน ~30 วินาทีหลังเจ้าของบันทึก</div><button class="btn ghost block" id="dpull">🔄 ดึงการตั้งค่าล่าสุดตอนนี้</button></div>`);
  const dpl = $('#dpull', el); if (dpl) dpl.onclick = async () => { if (!S.apiUrl) return toast('ยังไม่ได้เชื่อมต่อเซิร์ฟเวอร์', 1); dpl.disabled = true; const ch = await Display.pullSettings(true); dpl.disabled = false; toast(ch ? '✓ อัปเดตจอลูกค้าตามการตั้งค่าล่าสุดแล้ว' : ch === false ? '✓ การตั้งค่าเป็นล่าสุดแล้ว' : 'ดึงการตั้งค่าไม่สำเร็จ — ตรวจอินเทอร์เน็ต', ch == null ? 1 : 0); };
  $('#op', el).onclick = async () => {
    // ถ้ามีจอที่สอง: เปิดหน้าต่างจอลูกค้าเต็มพื้นที่จอนั้นเลย (Chrome จะถามสิทธิ์ "จัดการหน้าต่าง" ครั้งแรก)
    try { if ('getScreenDetails' in window) { const sd = await window.getScreenDetails(); const ext = sd.screens.find(x => x !== sd.currentScreen) || null; if (ext) { const w2 = window.open(base + '#display', 'mmdisplay', `popup,left=${ext.availLeft},top=${ext.availTop},width=${ext.availWidth},height=${ext.availHeight}`); if (w2) { toast('เปิดจอลูกค้าบนจอที่สองแล้ว — คลิกที่จอลูกค้า 1 ครั้งเพื่อเต็มจอ'); return; } } } } catch (e) { }
    const w = window.open(base + '#display', 'mmdisplay', 'popup,width=1024,height=640'); if (!w) toast('เบราว์เซอร์บล็อกหน้าต่างใหม่ — อนุญาต pop-up ก่อน', 1); };
  const pair = $('#pair', el); if (pair) pair.onclick = () => { LS.set('dispCode', String(Math.floor(100000 + Math.random() * 900000))); Display.listen(); go('displayset'); };
  const off = $('#off', el); if (off) off.onclick = () => { LS.del('dispCode'); go('displayset'); };
  const cp = $('#cp', el); if (cp) cp.onclick = async () => { try { await navigator.clipboard.writeText(base + '#display-' + code); toast('คัดลอกแล้ว'); } catch (e) { toast('คัดลอกไม่ได้', 1); } };
  if (code) qrDataUrl(base + '#display-' + code, 4).then(src => { const q = $('#qr', el); if (q) q.innerHTML = `<img src="${src}" style="width:100%">`; }).catch(() => { });
  let lgImg = dc.logo || '';
  const lw = $('#lgw', el);
  if (lw) {
    const pv = () => { const m = $('[name=lgm]:checked', el).value; $('#lgp', el).innerHTML = `<div style="background:var(--red);color:#fff;border-radius:10px;padding:8px 14px;display:flex;align-items:center;justify-content:space-between;font-size:22px"><span style="display:flex;align-items:center;min-width:0;overflow:hidden">${dispLogoHTML(m, lgImg, S.settings.shopName, Brand.custom() ? Brand.white() : '')}</span><b style="font-size:28px">12:00 น.</b></div>`; $('#lgup', el).style.display = m === 'image' ? '' : 'none'; };
    $$('[name=lgm]', el).forEach(r => r.onchange = pv);
    $('#lgf', el).onchange = async e => { const f = e.target.files[0]; if (!f) return; const im = await loadImg(URL.createObjectURL(f)); const h = Math.min(120, im.height), w = Math.round(im.width * h / im.height), cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(im, 0, 0, w, h); lgImg = cv.toDataURL('image/png'); if (lgImg.length > 60000) lgImg = cv.toDataURL('image/webp', .85); pv(); };
    pv();
  }
  const adc = $('#adc', el); if (adc) adSettings(adc);
  const tabs = $('#dstabs', el), curTab = () => LS.get('dsTab', 'look');
  const idc = $('#idc', el); if (idc) idleSettings(idc, curTab);
  if (tabs) {
    const show = t => { if (!DS_TABS.some(x => x[0] === t)) t = 'look'; LS.set('dsTab', t);
      $$('[data-t]', tabs).forEach(b => b.classList.toggle('on', b.dataset.t === t)); $('#dstd', el).textContent = (DS_TABS.find(x => x[0] === t) || [])[3] || '';
      $$('[data-tab]', el).forEach(n => n.style.display = n.dataset.tab.split(' ').includes(t) ? '' : 'none');
      if (idc && idc.refresh && ['look', 'video', 'pos', 'fx'].includes(t)) idc.refresh(); };
    $$('[data-t]', tabs).forEach(b => b.onclick = () => { show(b.dataset.t); b.scrollIntoView({ block: 'nearest', inline: 'center' }); });
    show(curTab());
  }
  const snc = $('#snc', el); if (snc) soundSettings(snc);
  const slc = $('#slc', el); if (slc) sleepSettings(slc);
  const cic = $('#cic', el);
  if (cic) { const dr = () => { cic.innerHTML = `<h3>ลูกค้ากรอกข้อมูลบนจอลูกค้า</h3><label class="row" style="margin:4px 0"><input type="checkbox" id="ci" ${custInputOn() ? 'checked' : ''}> <b>เปิดให้ลูกค้ากดกรอกเลขบัญชี / เบอร์โทร / เลขบิล ที่จอลูกค้า</b></label>
      <div class="small muted">ใช้ได้เมื่อจอลูกค้าเป็นจอทัชสกรีน (แท็บเล็ต/มือถือ) · ถ้าเป็นจอเสริมที่แตะไม่ได้ ให้ปิด — จอลูกค้าจะแสดงเลขบัญชี ธนาคาร เครือข่าย เบอร์ และยอด ที่พนักงานกรอก ให้ลูกค้าตรวจสอบอย่างเดียว (แสดงทั้งเปิดและปิด)</div>`;
      $('#ci', cic).onchange = async e => { try { busy(1); await saveSetting('custInput', e.target.checked ? 'Y' : 'N'); busy(0); toast(e.target.checked ? 'เปิดให้ลูกค้ากรอกบนจอลูกค้าแล้ว' : 'ปิดแล้ว — จอลูกค้าแสดงข้อมูลให้ตรวจสอบอย่างเดียว'); } catch (x) { busy(0); toast(x.message, 1); dr(); } }; };
    dr(); }
  const sv = $('#sv', el); if (sv) sv.onclick = async () => { try { busy(1); await saveSetting('displayCfg', { ...cfg('displayCfg', {}), welcome: $('#wc', el).value, promo: $('#pm', el).value, logoMode: ($('[name=lgm]:checked', el) || {}).value || 'mark', logo: lgImg }); busy(0); toast('บันทึกแล้ว'); } catch (e) { busy(0); toast(e.message, 1); } };
};

// หน้าจอตอนว่าง (เจ้าของร้าน) — v2.7.26 แบ่งเป็นแท็บ: 🎨 หน้าจอ·ธีม · 🎬 วิดีโอ · 📐 จัดวาง · ✨ เอฟเฟกต์ (ตัวอย่างสดใช้ร่วมกัน)
function idleSettings(box, tabOf = () => 'look') {
  const dc0 = cfg('displayCfg', { welcome: 'ยินดีต้อนรับ', promo: '' });
  let c = idleCfg(dc0);
  // v2.7.29: ตัดหน้าจอภาพเคลื่อนไหวออก — เหลือภาพนิ่ง / วิดีโอ (พื้นหลังภาพนิ่ง) + เอฟเฟกต์เทศกาล
  c.style = 'still'; c.vbg = 'still';
  if (c.theme === 'clean' || c.theme === 'country') c.theme = 'normal';
  c.vids = idleVids(c); c.yt = '';
  let pvMode = 'idle', posDirty = false;
  const F = (k, label, ph, ta) => `<label class="f"><span>${label}</span>${ta ? `<textarea class="in" data-k="${k}" rows="3" placeholder="${esc(ph || '')}">${esc(c[k] || '')}</textarea>` : `<input autocomplete="off" class="in" data-k="${k}" value="${esc(c[k] || '')}" placeholder="${esc(ph || '')}">`}</label>`;
  const H = (n, t, sub) => `<div style="margin:14px 0 6px"><div style="font-weight:800;font-size:16px">${n ? `<span style="display:inline-flex;width:22px;height:22px;border-radius:50%;background:var(--red);color:#fff;font-size:13px;align-items:center;justify-content:center;margin-right:6px">${n}</span>` : ''}${t}</div>${sub ? `<div class="small muted">${sub}</div>` : ''}</div>`;
  const G = c.greets || {};
  box.innerHTML = `<div id="ipvw" data-tab="look video pos fx">
      <div class="row" style="gap:8px;margin-bottom:6px;flex-wrap:wrap"><span class="small muted">ตัวอย่าง:</span><div class="seg" id="ipm" style="flex:1;min-width:240px"><button data-m="idle">🖼️ จอว่าง / จอรอเล่นวิดีโอ</button><button data-m="vid">🎬 ตอนเล่นวิดีโอ</button></div></div>
      <div id="ipv" style="position:relative;aspect-ratio:16/9;width:min(100%,calc(44vh * 16 / 9));margin:0 auto 6px;border-radius:12px;overflow:hidden;box-shadow:0 2px 10px #0002"></div>
      <div class="tiny muted" id="ipvn" style="margin-bottom:4px"></div></div>
    <section data-tab="look">
      <div id="ist" hidden></div>
      <div id="ithw">${H(1, 'เทศกาล', 'ใช้เลือกภาพนิ่งและเอฟเฟกต์ตามเทศกาล · แตะเลือก = บันทึกทันที · จอลูกค้าทุกเครื่องเปลี่ยนภายใน ~30 วินาที')}
        <div id="ith" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px">${IDLE_THEME_LIST.filter(x => x[0] !== 'country').map(([k, ic, t]) => `<button class="btn ghost" data-th="${k}" style="flex-direction:column;min-height:72px;padding:8px 4px;font-size:13px;line-height:1.25"><span style="font-size:26px">${ic}</span>${t}</button>`).join('')}</div>
        <div id="ithauto" class="small" style="margin-top:8px;background:var(--bg);border-radius:10px;padding:8px 10px"></div>
        <details hidden><summary>ข้อความเทศกาล</summary>
          <label class="row small" style="margin:8px 0"><input type="checkbox" id="igron" ${c.greetOn !== false ? 'checked' : ''}> แสดงข้อความเทศกาล</label>
          ${[['xmas', '🎄 คริสต์มาส'], ['newyear', '🎆 ปีใหม่'], ['songkran', '💦 สงกรานต์']].map(([k, t]) => `<label class="f"><span>${t}</span><input autocomplete="off" class="in" data-g="${k}" value="${esc(G[k] || '')}" placeholder="${esc(IDLE_GREET[k]())}"></label>`).join('')}
          <div class="tiny muted">เว้นว่าง = ใช้ข้อความในช่องสีเทา (ปีใหม่เปลี่ยนเลข พ.ศ. ให้เอง)</div></details></div>
      <div id="isl"></div>
      <div id="ifs" hidden>${H(3, 'ข้อความบนจอ')}<div class="small muted" id="ifsh" style="margin:-4px 0 8px"></div>
        <label class="f"><span>ข้อความต้อนรับ (ใต้โลโก้)</span><input autocomplete="off" class="in" id="wc" value="${esc(dc0.welcome || '')}"></label>
        ${F('info', 'ข้อความใต้ข้อความต้อนรับ (บรรทัดละ 1 ข้อ เช่น ที่อยู่ เวลาเปิด-ปิด)', 'บ้านกะเลา ต.หมื่นศรี อ.สำโรงทาบ จ.สุรินทร์\nเปิดทุกวัน 06.00 - 20.00 น.', true)}
        <div class="grid2">${F('sub', 'ข้อความตัวหนา', 'เช่น สั่งสินค้าตั้งแต่ 300 บาทขึ้นไป')}${F('note', 'หมายเหตุตัวเล็ก', 'เช่น ในระยะทางไม่เกิน 5 กิโลเมตร')}</div>
        <label class="f"><span>ป้ายโปรโมชัน (พื้นเขียว)</span><input autocomplete="off" class="in" id="pm" value="${esc(dc0.promo || '')}" placeholder="เช่น ส่งฟรี! สั่งครบ 300 บาท"></label>
        <div class="grid2">${F('phone', 'เบอร์โทรสั่งสินค้า', 'เช่น 092-806-5163')}${F('qr', 'QR (ลิงก์ LINE / เพจ)', 'https://lin.ee/...')}</div>
        <details style="margin-bottom:10px"><summary class="small" style="cursor:pointer;font-weight:700">หัวข้อตัวใหญ่ด้านขวา (ไม่ใส่ก็ได้)</summary><div class="grid2" style="margin-top:8px">${F('top', 'บรรทัดบน', 'เช่น ยินดีต้อนรับสู่')}${F('big', 'ตัวใหญ่', 'เช่น ร้านเมย์')}</div>${F('tag', 'ป้ายเอียงข้างตัวใหญ่', 'เช่น MINI MART')}</details>
        <div id="ifn"><label class="f"><span>ฟอนต์ข้อความ (แบบไม่มีหัว)</span><select class="in" id="ifont"><option value="prompt">Prompt (ค่าเริ่มต้น)</option><option value="kanit">Kanit</option><option value="mitr">Mitr (มน)</option><option value="anuphan">Anuphan</option><option value="baij">Bai Jamjuree</option><option value="custom">ไฟล์ฟอนต์ของร้าน${c.fontName ? ' — ' + esc(c.fontName) : ''}</option></select></label>
          <div class="row small" style="gap:8px;margin:-4px 0 10px"><label class="btn ghost sm">อัปโหลดไฟล์ฟอนต์ (.ttf .otf .woff2)<input type="file" id="iff" accept=".ttf,.otf,.woff,.woff2" hidden></label><span class="tiny muted">เช่น PSL Omyim — ใช้ไฟล์ที่ร้านมีสิทธิ์ใช้งาน</span></div></div>
        <label class="row small" style="margin-bottom:10px"><input type="checkbox" id="iride" ${c.ride !== false ? 'checked' : ''}> รถส่งของวิ่งผ่าน</label>
        <button class="btn green block" id="isv">💾 บันทึกข้อความ</button></div>
    </section>
    <section data-tab="video"><div id="ivsw"></div><div id="ivbg"></div><div id="ivl"></div></section>
    <section data-tab="pos"><div id="ipos"></div></section>
    <section data-tab="fx"><div id="ifxw"></div></section>`;
  const read = () => { $$('[data-k]', box).forEach(i => c[i.dataset.k] = i.value.trim()); c.info = ($('[data-k=info]', box).value || '').trim(); c.ride = $('#iride', box).checked; c.greetOn = $('#igron', box).checked; c.greets = {}; $$('[data-g]', box).forEach(i => { if (i.value.trim()) c.greets[i.dataset.g] = i.value.trim(); }); return c; };
  const sObj = () => ({ idle: { ...c }, welcome: $('#wc', box).value, promo: $('#pm', box).value, shop: S.settings.shopName, brandC: S.settings.brandLogo });
  const thName = t => t === 'normal' ? 'วันปกติ' : (IDLE_THEME_LIST.find(x => x[0] === t) || [, '', t])[2];
  // ---- ตัวอย่างสด ----
  const pv = () => {
    read();
    const tab = tabOf(), vids = idleVidsOn(c), sep = c.ilay === 'std' || c.ilay === 'free' || c.style === 'still' || c.style === 'slides';
    if (!vids.length) pvMode = 'idle';
    $$('#ipm button', box).forEach(b => { b.classList.toggle('on', b.dataset.m === pvMode); b.disabled = b.dataset.m === 'vid' && !vids.length; });
    $$('#ist button', box).forEach(b => b.classList.toggle('on', b.dataset.s === (c.style === 'clean' ? 'festive' : c.style)));
    $$('#ith [data-th]', box).forEach(b => { const on = b.dataset.th === (c.theme || 'normal'); b.classList.toggle('primary', on); b.classList.toggle('ghost', !on); });
    const th = idleTheme(c), fxt = fxType(c);
    $('#ithauto', box).innerHTML = c.theme === 'auto' ? `🗓️ คริสต์มาส 1–25 ธ.ค. · ปีใหม่ 26 ธ.ค.–7 ม.ค. · สงกรานต์ 1–20 เม.ย. · <b>ตอนนี้: ${thName(th)}</b>
 · วันอื่น = ภาพวันปกติ` : `เทศกาลตอนนี้: <b>${thName(th)}</b>`;
    const t0 = $('#ith0', box); if (t0) t0.onchange = () => { c.theme0 = t0.value; saveQ('บันทึกธีมวันปกติแล้ว'); };
    $('#ifs', box).style.display = 'none';
    $('#ifsh', box).textContent = c.style === 'still' || c.style === 'slides' ? 'ใช้กับหน้าเล่นวิดีโอ (ข้อความข้าง ๆ วิดีโอ) · แก้แล้วกดบันทึกด้านล่าง' : 'แก้แล้วดูตัวอย่างด้านบน แล้วกดบันทึกด้านล่าง';
    drawSlides();
    $('#ipvn', box).innerHTML = c.style === 'off' ? '' : `เทศกาล: <b>${thName(th)}</b> · เอฟเฟกต์: <b>${(FX_LIST.find(x => x[0] === fxt) || [, , 'ไม่มี'])[2]}</b>${pvMode === 'idle' && vids.length ? ' · แสดงช่วงรอเล่นวิดีโอหลังคิดเงิน' : ''}`;
    const p = $('#ipv', box);
    if (c.style === 'off') { p.innerHTML = '<div class="center muted" style="height:100%;display:flex;align-items:center;justify-content:center">แบบเดิม: โลโก้ร้าน + ข้อความต้อนรับ + โปรโมชัน</div>'; DispFx.apply(p, c, 'idle'); return; }
    const novid = pvMode === 'idle';
    p.innerHTML = idleScene(sObj(), true, { novid: novid && (sep || !vids.length) });
    if (novid && vids.length && !sep) { const w = $('.ivw', p); if (w) w.style.visibility = 'hidden'; }   // ผังเดียวกับตอนเล่นวิดีโอ ซ่อนกรอบวิดีโอ
    if (!novid && idleVLay(c) === 'full') { const w = $('.ivw', p), sc = $('.idsc', p); if (w && sc) { sc.style.position = 'relative'; w.style.cssText = 'position:absolute;inset:0;z-index:5;max-width:none;width:100%;height:100%;border-radius:0;margin:0'; sc.appendChild(w); } }
    if (tab === 'pos' && ((novid && c.style === 'festive' && c.ilay === 'free') || (!novid && vids.length && (c.vbg === 'still' ? idleVLay(c) !== 'full' : idleVLay(c) === 'free')))) posEdit(p, novid);
    idleAfter(p);
    DispFx.apply(p, c, 'idle');
  };
  box.refresh = () => { if (tabOf() === 'pos' && idleVidsOn(c).length) pvMode = 'vid'; else if (tabOf() === 'look') pvMode = 'idle'; pv(); drawPos(); drawFx(); drawVsw(); drawVbg(); };
  const saveNow = async () => { await saveSetting('displayCfg', { ...cfg('displayCfg', {}), idle: { ...c } }); Display.repush && Display.repush(); };
  const saveQ = msg => { read(); pv(); return saveNow().then(() => msg && toast(msg)).catch(e => toast(e.message, 1)); };
  // ---- 📐 ลากย้าย/ย่อขยายบนตัวอย่าง ----  I = จอว่าง/จอรอ (posI) · ไม่ใช่ = ตอนเล่นวิดีโอ (pos + กรอบวิดีโอ)
  const posEdit = (p, I) => {
    const sc = $('.idsc', p); if (!sc) return;
    const handle = el => { const hd = document.createElement('div'); hd.className = 'vbh'; hd.style.cssText = 'position:absolute;right:-9px;bottom:-9px;width:20px;height:20px;border-radius:50%;background:#4E9BD6;border:3px solid #fff;cursor:nwse-resize;z-index:9;touch-action:none'; el.appendChild(hd); return hd; };
    const dirty = () => { posDirty = true; const sv = $('#vbsv', box); if (sv) sv.disabled = false; };
    const drag = (el, hd, get, set) => {
      el.style.cursor = 'move'; el.style.outline = '2px dashed #4E9BD6'; el.style.outlineOffset = '2px'; el.style.touchAction = 'none';
      const start = (e, mode) => {
        e.preventDefault(); e.stopPropagation(); const R = sc.getBoundingClientRect(), b0 = get(), x0 = e.clientX, y0 = e.clientY, ew = el.getBoundingClientRect().width || 1;
        const mv = ev => { const dx = ev.clientX - x0, dy = ev.clientY - y0; set(b0, mode, dx / R.width * 100, dy / R.height * 100, dx / ew); dirty(); };
        const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
        addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
      };
      el.addEventListener('pointerdown', e => start(e, 'm')); hd.addEventListener('pointerdown', e => start(e, 'r'));
    };
    const r2 = v => Math.round(v * 2) / 2;
    const w = !I && $('.ivw', sc);
    if (w) {
      w.style.overflow = 'visible'; const tip = $('.ivph', w); if (tip) tip.textContent = '🎬 วิดีโอ — ลากย้าย · จุดฟ้า = ย่อ/ขยาย';
      drag(w, handle(w), () => idleVBox(c), (b0, m, dx, dy) => {
        c.vbox = m === 'm' ? { ...b0, x: r2(b0.x + dx), y: r2(b0.y + dy) } : { ...b0, w: r2(b0.w + dx) };
        const b = idleVBox(c); c.vbox = b; sc.style.setProperty('--vx', b.x + '%'); sc.style.setProperty('--vy', b.y + '%'); sc.style.setProperty('--vw', b.w + '%');
      });
    }
    $$('.ifx', sc).forEach(el => {
      const k = el.dataset.fk;
      drag(el, handle(el), () => idlePos(c, [k], I)[k], (b0, m, dx, dy, rel) => {
        const P = idlePos(c, [k], I);
        P[k] = m === 'm' ? { ...b0, x: r2(b0.x + dx), y: r2(b0.y + dy) } : { ...b0, s: Math.max(.3, Math.min(5, Math.round(b0.s * (1 + (el.classList.contains('ifc') ? 2 * rel : rel)) * 20) / 20)) };
        c[I ? 'posI' : 'pos'] = P; const q = idlePos(c, [k], I)[k]; el.style.left = q.x + '%'; el.style.top = q.y + '%'; el.style.setProperty('--s', q.s);
      });
    });
  };
  // ---- 📐 แท็บจัดวาง ----
  const drawPos = () => {
    const w = $('#ipos', box); if (!w) return; const vids = idleVidsOn(c), il = c.ilay === 'std' || c.ilay === 'free' ? c.ilay : vids.length ? 'auto' : 'std';
    const seg = (attr, cur, L) => `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:6px;margin-top:6px">${L.map(([k, t, ic]) => `<button class="btn ${cur === k ? 'primary' : 'ghost'}" ${attr}="${k}" style="flex-direction:column;padding:8px 4px;font-size:13px;line-height:1.25;min-height:64px"><span style="font-size:22px">${ic}</span>${t}</button>`).join('')}</div>`;
    const editing = pvMode === 'idle' ? (c.style === 'festive' || c.style === 'clean') && il === 'free' : vids.length && (c.vbg === 'still' ? idleVLay(c) !== 'full' : idleVLay(c) === 'free');
    const mv = false;   // v2.7.29: จอว่างเป็นภาพนิ่งเต็มจอเสมอ
    w.innerHTML = H(1, '🖼️ จอว่าง / จอรอเล่นวิดีโอ', vids.length ? 'หน้าที่แสดงตอนไม่มีลูกค้า และช่วงรอหลังคิดเงินก่อนเล่นวิดีโอต่อ' : 'หน้าที่แสดงตอนไม่มีลูกค้า') +
      (mv ? seg('data-il', il, (vids.length ? [['auto', 'เหมือนตอนเล่นวิดีโอ', '⧉']] : []).concat([['std', 'มาตรฐาน', '▦'], ['free', 'จัดวางเอง (ลากวาง)', '✥']]))
        : `<div class="small muted" style="background:var(--bg);border-radius:10px;padding:8px 10px">🖼️ จอว่างแสดงภาพนิ่งเต็มจอ — ไม่ต้องจัดวาง</div>`) +
      (vids.length ? H(2, '🎬 ตอนเล่นวิดีโอ', c.vbg === 'still' ? 'พื้นหลังเป็นภาพนิ่ง — วางกรอบวิดีโอบนภาพ' : '') + (c.vbg === 'still' ? seg('data-vl', idleVLay(c) === 'full' ? 'full' : 'free', [['full', 'วิดีโอเต็มจอ', '🖥️'], ['free', 'วางกรอบวิดีโอบนภาพ (ลากวาง)', '✥']])
        : seg('data-vl', idleVLay(c), [['full', 'เต็มจอ', '🖥️'], ['split', 'ซ้ายข้อมูล ขวาวิดีโอ', '◧'], ['band', 'วิดีโอใหญ่ + แถบล่าง', '⬒'], ['pip', 'วิดีโอมุมขวาบน', '◳'], ['free', 'จัดวางเอง (ลากวาง)', '✥']])) : `<div class="tiny muted" style="margin-top:8px">${c.vidOff ? 'ปิดวิดีโออยู่' : 'ยังไม่มีวิดีโอ'} — ตั้งได้ที่แท็บ 🎬 วิดีโอ</div>`) +
      `<div style="margin-top:12px;border-radius:12px;padding:10px 12px;background:${editing ? 'rgba(78,155,214,.16);border:1px solid rgba(78,155,214,.5)' : 'var(--bg)'}">${editing
        ? `<div class="small"><b>กำลังจัดวาง: ${pvMode === 'idle' ? '🖼️ จอว่าง / จอรอ' : '🎬 ตอนเล่นวิดีโอ'}</b> — บน <b>ตัวอย่างด้านบน</b> ลากย้ายโลโก้ ข้อความทีละบรรทัด QR เบอร์โทร${pvMode === 'idle' ? ' หัวข้อใหญ่ ป้ายเทศกาล' : ' ป้ายเทศกาล และกรอบวิดีโอ'} · ลากจุดฟ้ามุมขวาล่างเพื่อย่อ/ขยาย</div>
          <div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><button class="btn ghost" id="vbbig">⛶ จัดบนจอใหญ่</button><button class="btn primary grow" id="vbsv" ${posDirty ? '' : 'disabled'}>💾 บันทึกตำแหน่ง</button><button class="btn ghost" id="vbrs">↺ ค่าเริ่มต้น</button></div>`
        : `<div class="small muted">เลือก <b>✥ จัดวางเอง</b> ด้านบน แล้วลากย้ายโลโก้ ข้อความ QR บนตัวอย่างได้อิสระ · สลับตัวอย่าง "🖼️ จอว่าง" / "🎬 ตอนเล่นวิดีโอ" ที่ด้านบนเพื่อจัดแต่ละหน้า (จัดแยกกัน)</div>`}</div>`;
    $$('[data-il]', w).forEach(b => b.onclick = () => { if (b.dataset.il === 'auto') delete c.ilay; else c.ilay = b.dataset.il; pvMode = 'idle'; posDirty = false; drawPos(); saveQ('เปลี่ยนผังจอว่างแล้ว'); });
    $$('[data-vl]', w).forEach(b => b.onclick = () => { c.vlay = b.dataset.vl; delete c.vfull; pvMode = 'vid'; posDirty = false; drawPos(); saveQ('เปลี่ยนผังตอนเล่นวิดีโอแล้ว'); });
    const savePos = () => { const I = pvMode === 'idle'; if (I) c.posI = idlePos(c, null, true); else { c.vbox = idleVBox(c); c.pos = idlePos(c); } posDirty = false; drawPos(); saveQ('บันทึกตำแหน่งแล้ว — จอลูกค้าทุกเครื่องเปลี่ยนภายใน ~30 วินาที'); };
    const vbs = $('#vbsv', w); if (vbs) vbs.onclick = savePos;
    const vbr = $('#vbrs', w); if (vbr) vbr.onclick = async () => { if (!(await confirmDlg('กลับเป็นตำแหน่งและขนาดเริ่มต้นของหน้านี้?', 'กลับค่าเริ่มต้น'))) return; if (pvMode === 'idle') delete c.posI; else { c.vbox = { ...IDLE_VBOX }; delete c.pos; } posDirty = false; drawPos(); saveQ('กลับเป็นค่าเริ่มต้นแล้ว'); };
    const vbb = $('#vbbig', w); if (vbb) vbb.onclick = () => {
      const ip = $('#ipv', box); if (!ip) return; const ph = document.createComment('ipv'); ip.before(ph);
      const ov = document.createElement('div'); ov.style.cssText = 'position:fixed;inset:0;z-index:300;background:#111d;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:10px';
      const bar = document.createElement('div'); bar.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;justify-content:center';
      bar.innerHTML = '<span style="color:#fff;align-self:center;font-size:13px">ลากชิ้นงานเพื่อย้าย · จุดฟ้า = ย่อ/ขยาย · มือถือหมุนแนวนอนจะจัดง่ายขึ้น</span><button class="btn primary" data-s>💾 บันทึกตำแหน่ง</button><button class="btn ghost" data-x style="background:#fff">ปิด</button>';
      const fit = () => { const W = innerWidth - 20, Hh = innerHeight - 90; ip.style.width = Math.min(W, Hh * 16 / 9) + 'px'; };
      ov.append(ip, bar); document.body.appendChild(ov); ip.style.marginBottom = '0'; fit(); addEventListener('resize', fit);
      const close = () => { removeEventListener('resize', fit); ip.style.width = ''; ip.style.marginBottom = '6px'; ph.replaceWith(ip); ov.remove(); };
      ov.close = close; $('[data-x]', bar).onclick = close; $('[data-s]', bar).onclick = () => { close(); savePos(); };
    };
  };
  // ---- ✨ แท็บเอฟเฟกต์ ----
  const drawFx = () => {
    const w = $('#ifxw', box); if (!w) return; const f = fxCfg(c), cur = FX_LIST.find(x => x[0] === fxType(c));
    w.innerHTML = H(1, 'ชนิดเอฟเฟกต์', 'ลอยบนจอลูกค้า เช่น หิมะโปรยปราย · แตะเลือก = บันทึกทันที') +
      `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px">${FX_LIST.map(([k, ic, t]) => `<button class="btn ${f.t === k ? 'primary' : 'ghost'}" data-fx="${k}" style="flex-direction:column;min-height:68px;padding:8px 4px;font-size:13px;line-height:1.25"><span style="font-size:24px">${ic}</span>${t}${k === 'theme' ? `<span class="tiny" style="opacity:.8">ตอนนี้: ${cur ? cur[2] : 'ไม่มี'}</span>` : ''}</button>`).join('')}</div>` +
      H(2, 'แสดงเมื่อไร') + `<label class="row" style="margin-bottom:6px"><input type="checkbox" id="fxi" ${f.idle ? 'checked' : ''}> ตอนจอว่าง / เล่นวิดีโอ</label>
      <label class="row" style="margin-bottom:4px;align-items:flex-start"><input type="checkbox" id="fxs" ${f.sale ? 'checked' : ''} style="margin-top:3px"> <span>ตอนคิดเงิน <span class="small muted">— เอฟเฟกต์อยู่ <b>ด้านหลัง</b>รายการสินค้า จำนวนน้อยลง ตัวหนังสือชัดเสมอ</span></span></label>` +
      H(3, 'ความหนาแน่น') + `<div class="seg" id="fxn">${[[.6, 'น้อย'], [1, 'กลาง'], [1.6, 'มาก']].map(([v, t]) => `<button data-n="${v}" class="${+f.n === v ? 'on' : ''}">${t}</button>`).join('')}</div>
      ${H(0, 'ตัวอย่างตอนคิดเงิน')}<div id="fxdemo" style="position:relative;aspect-ratio:16/9;border-radius:12px;overflow:hidden;box-shadow:0 2px 10px #0002;display:flex;flex-direction:column;background:#FFFFFE;color:#111;font-family:var(--fh)">
        <div style="background:var(--red);color:#fff;padding:2.2% 4%;display:flex;justify-content:space-between;font-weight:800;font-size:clamp(12px,2.6vw,22px)"><span style="font-style:italic">เมย์</span><span>14:05 น.</span></div>
        <div style="flex:1;display:flex;min-height:0"><div style="flex:2;padding:2% 4%;font-size:clamp(12px,2.6vw,24px);font-weight:700;line-height:1.9">${[['น้ำดื่มสิงห์ 1.5 ลิตร', 14], ['มาม่า ต้มยำกุ้ง', 7], ['ไข่ไก่ (ฟอง)', 5], ['นมเปรี้ยวบีทาเก้น', 15]].map(([n, p]) => `<div style="display:flex;justify-content:space-between;border-bottom:1px solid #eee"><span>- ${n}</span><span>฿${p}</span></div>`).join('')}</div>
        <div style="flex:1;background:var(--red);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center"><span style="font-size:clamp(11px,2vw,18px)">รวมทั้งหมด</span><b style="font-size:clamp(24px,7vw,64px);line-height:1">฿41</b></div></div></div>`;
    $$('[data-fx]', w).forEach(b => b.onclick = () => { c.fxs = { ...fxCfg(c), t: b.dataset.fx }; drawFx(); saveQ('เปลี่ยนเอฟเฟกต์แล้ว'); });
    $('#fxi', w).onchange = e => { c.fxs = { ...fxCfg(c), idle: e.target.checked }; drawFx(); saveQ(); };
    $('#fxs', w).onchange = e => { c.fxs = { ...fxCfg(c), sale: e.target.checked }; drawFx(); saveQ(); };
    $$('#fxn button', w).forEach(b => b.onclick = () => { c.fxs = { ...fxCfg(c), n: +b.dataset.n }; drawFx(); saveQ(); });
    DispFx.apply($('#fxdemo', w), c, 'sale');
  };
  // ---- v2.7.16: วิดีโอหลายคลิป (เล่นต่อกันวนไป) ----
  const drawVids = () => {
    const w = $('#ivl', box); if (!w) return; const L = c.vids;
    w.innerHTML = `${H(1, 'คลิปวิดีโอตอนจอว่าง', 'เล่นต่อกันวนไป · ไม่มีคลิป = แสดงภาพนิ่ง')}
      ${L.length ? L.map((x, i) => `<div class="row" style="gap:6px;padding:6px 0;border-bottom:1px solid var(--line)">
        <div style="width:56px;height:32px;border-radius:4px;overflow:hidden;background:#000;flex:none;display:flex;align-items:center;justify-content:center;font-size:18px">${x.t === 'yt' ? `<img src="https://i.ytimg.com/vi/${esc(x.v)}/mqdefault.jpg" alt="" style="width:100%;height:100%;object-fit:cover" onerror="this.replaceWith('▶️')">` : x.t === 'f' ? '💾' : '🔗'}</div>
        <div class="grow" style="min-width:0"><div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(x.t === 'f' ? (x.name || 'คลิป') : x.t === 'yt' ? 'YouTube · ' + x.v : x.v)}</div>
          <div class="tiny ${x.t === 'f' ? '' : 'muted'}" style="${x.t === 'f' ? 'color:var(--green)' : ''}">${x.t === 'f' ? `เก็บในเครื่องจอลูกค้า · เล่นได้แม้เน็ตหลุด${x.kb ? ' · ' + (x.kb / 1024).toFixed(1) + ' MB' : ''}` : 'เล่นจากเน็ต (เน็ตหลุด = ข้ามคลิปนี้)'}</div></div>
        <button class="btn ghost sm" data-vu="${i}" ${i ? '' : 'disabled'}>▲</button><button class="btn ghost sm" data-vd="${i}" ${i < L.length - 1 ? '' : 'disabled'}>▼</button>
        <button class="btn ghost sm" data-vr="${i}" style="color:var(--red)">${I(IC.trash, 16)}</button></div>`).join('') : '<div class="small muted" style="padding:6px 0">ยังไม่มีวิดีโอ</div>'}
      ${L.length ? `<div class="tiny muted" style="margin-top:8px">วิดีโอเต็มจอ หรือวางกรอบวิดีโอบนภาพนิ่ง ตั้งที่แท็บ 📐 จัดวาง</div>` : ''}
      ${L.length ? `<label class="row small" style="margin-top:10px;gap:8px;flex-wrap:wrap"><span>⏱️ หลังคิดเงินเสร็จ เล่นวิดีโอต่อเมื่อผ่านไป</span><select class="in" id="ivdl" style="width:auto;min-height:38px">${[0, 5, 10, 15, 20, 30, 45, 60, 90].map(v => `<option value="${v}" ${(c.vdelay != null && c.vdelay !== '' ? +c.vdelay : 15) === v ? 'selected' : ''}>${v ? v + ' วินาที' : 'ทันที'}</option>`).join('')}</select><span class="tiny muted">ระหว่างรอ แสดงภาพนิ่ง ไม่มีเสียง</span></label>` : ''}
      <div class="row" style="gap:8px;margin-top:8px"><input autocomplete="off" class="in grow" id="iyt" placeholder="วางลิงก์ YouTube (วางหลายลิงก์พร้อมกันได้)"><button class="btn ghost" id="iyta">+ เพิ่มลิงก์</button></div>
      <label class="btn ghost block" style="margin-top:8px" ${L.length >= 20 ? 'style="opacity:.5;pointer-events:none"' : ''}>💾 อัปโหลดคลิปวิดีโอ (MP4 ไม่เกิน 10 MB) — เล่นได้แม้ไม่มีเน็ต<input type="file" id="ivf" accept="video/mp4,video/webm" hidden multiple></label>
      <div class="tiny muted" style="margin-top:6px;line-height:1.55">• <b>คลิปที่อัปโหลด</b> เก็บใน Google Drive แล้วจอลูกค้าโหลดมาเก็บในเครื่องครั้งเดียว เล่นวนได้แม้เน็ตหลุด ไม่เปลืองเน็ต<br>• <b>ลิงก์ YouTube</b> เล่นจาก YouTube ทุกรอบ ต้องมีเน็ต (ระบบดาวน์โหลดคลิปจาก YouTube ไม่ได้ — ถ้าเป็นคลิปของช่องร้านเอง ดาวน์โหลด MP4 ได้จาก YouTube Studio แล้วอัปโหลดที่ปุ่ม 💾)<br>• แนะนำคลิปแนวนอน 16:9 เช่น 1280×720 ยาวไม่เกิน 30–60 วินาที · เสียงตั้งที่การ์ด 🔊 เสียงบนจอลูกค้า</div>`;
    const sv = msg => saveNow().then(() => { drawVids(); drawVsw(); pv(); drawPos(); if (msg) toast(msg); }).catch(e => toast(e.message, 1));
    const mv = (i, j) => { [c.vids[i], c.vids[j]] = [c.vids[j], c.vids[i]]; sv(); };
    $$('[data-vu]', w).forEach(b => b.onclick = () => mv(+b.dataset.vu, +b.dataset.vu - 1));
    $$('[data-vd]', w).forEach(b => b.onclick = () => mv(+b.dataset.vd, +b.dataset.vd + 1));
    $$('[data-vr]', w).forEach(b => b.onclick = async () => { const x = c.vids[+b.dataset.vr]; if (!(await confirmDlg('ลบวิดีโอนี้ออกจากรายการ?', 'ลบ', true))) return; c.vids.splice(+b.dataset.vr, 1); if (x.t === 'f') { api('adDelete', { id: x.id }).catch(() => { }); AdFiles.drop(x.id); } sv('ลบแล้ว'); });
    const vd = $('#ivdl', w); if (vd) vd.onchange = () => { c.vdelay = +vd.value; sv(c.vdelay ? `หลังคิดเงินเสร็จ รอ ${c.vdelay} วินาทีแล้วค่อยเล่นวิดีโอต่อ` : 'เล่นวิดีโอต่อทันทีหลังคิดเงิน'); };
    $('#iyta', w).onclick = () => {
      const raw = $('#iyt', w).value.split(/[\s,]+/).map(x => x.trim()).filter(Boolean); if (!raw.length) return toast('วางลิงก์ YouTube ก่อน', 1);
      let n = 0, bad = 0;
      raw.forEach(u => { const id = ytId(u); if (id) { if (!c.vids.some(x => x.t === 'yt' && x.v === id)) { c.vids.push({ t: 'yt', v: id }); n++; } } else if (/^https?:\/\/.+\.(mp4|webm)(\?.*)?$/i.test(u)) { c.vids.push({ t: 'url', v: u }); n++; } else bad++; });
      if (!n) return toast(bad ? 'ลิงก์ไม่ถูกต้อง — ใช้ลิงก์ YouTube (youtu.be/… หรือ youtube.com/watch?v=…)' : 'มีลิงก์นี้อยู่แล้ว', 1);
      sv(`เพิ่ม ${n} ลิงก์แล้ว${bad ? ` · ข้าม ${bad} ลิงก์ที่ไม่ถูกต้อง` : ''}`);
    };
    $('#ivf', w).onchange = async e => {
      const files = [...e.target.files]; e.target.value = ''; let n = 0;
      for (const f of files) {
        if (f.size > 10 * 1024 * 1024) { toast(`${f.name} ${(f.size / 1048576).toFixed(1)} MB ใหญ่เกิน 10 MB — ย่อขนาดก่อน (เช่น 1280×720 ยาวไม่เกิน 60 วินาที)`, 1, 7000); continue; }
        try {
          busy(1, `กำลังอัปโหลด ${f.name}...`); const du = await fileToDataURL(f);
          const up = await api('upload', { kind: 'ad', name: f.name, mime: f.type || 'video/mp4', base64: du });
          await AdFiles.put(up.fileId, du); c.vids.push({ t: 'f', id: up.fileId, name: f.name, kb: Math.round(du.length * .75 / 1024) }); n++;
          await saveNow(); busy(0);
        } catch (er) { busy(0); toast('อัปโหลดไม่สำเร็จ: ' + er.message, 1); }
      }
      drawVids(); pv(); if (n) toast(`เพิ่มคลิปแล้ว ${n} ไฟล์ — จอลูกค้าจะโหลดเก็บไว้ในเครื่องเอง`);
    };
  };
const upSlides = async (e, done) => {
    const files = [...e.target.files]; if (!files.length) return;
    try {
      for (let k = 0; k < files.length; k++) {
        busy(1, `กำลังอัปโหลดภาพ ${k + 1}/${files.length}...`);
        const im = await loadImg(URL.createObjectURL(files[k])), sc = Math.min(1, 1920 / im.width, 1080 / im.height), cv = document.createElement('canvas');
        cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc); const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(im, 0, 0, cv.width, cv.height);
        const du = cv.toDataURL('image/jpeg', .88);
        const up = await api('upload', { kind: 'ad', name: files[k].name, mime: 'image/jpeg', base64: du });
        await AdFiles.put(up.fileId, du);
        (c.slides || (c.slides = [])).push({ id: up.fileId, name: files[k].name });
      }
      await saveNow(); busy(0); toast('เพิ่มภาพแล้ว'); done();
    } catch (er) { busy(0); toast(er.message, 1); }
  };
  // v2.7.27: ภาพนิ่ง — ภาพเดียวเต็มจอ ไม่ซูม ไม่มีข้อความ ไม่สไลด์ · เลือกว่าภาพไหนใช้ช่วงเทศกาลไหน (ใช้รายการภาพเดียวกับสไลด์โชว์)
  // v2.7.27–28: ภาพนิ่ง — ภาพเดียวเต็มจอ ไม่ซูม ไม่มีข้อความ ไม่สไลด์ · แต่ละภาพตั้ง "ใช้ช่วง" (เทศกาล) และ "ใช้กับ" (จอว่าง / หน้าเล่นวิดีโอ / ทั้งสอง)
  // ctx = 'idle' (แท็บหน้าจอ · ธีม) | 'vid' (แท็บวิดีโอ — พื้นหลังหน้าเล่นวิดีโอ) · รายการภาพชุดเดียวกัน
  const drawStill = (w, L, ctx = 'idle') => {
    const TH = [['all', 'ทุกช่วง'], ['normal', '🎉 วันปกติ'], ['country', '🌾 ชนบท'], ['xmas', '🎄 คริสต์มาส'], ['newyear', '🎆 ปีใหม่'], ['songkran', '💦 สงกรานต์']];
    const US = [['', 'ทั้งจอว่างและหน้าวิดีโอ'], ['idle', 'จอว่าง / จอรอ เท่านั้น'], ['vid', 'หน้าเล่นวิดีโอ เท่านั้น']];
    const pick = idleStillPick(c, idleTheme(c), ctx), sfx = ctx === 'vid' ? 'v' : '';
    w.innerHTML = (ctx === 'vid' ? H(0, '🖼️ ภาพพื้นหลังหน้าเล่นวิดีโอ', 'ภาพเต็มจอ + กรอบวิดีโอวางบนภาพ (ลากย้าย/ย่อขยายที่แท็บ 📐 จัดวาง) · ออกแบบภาพให้เว้นที่ว่างไว้วางวิดีโอ · เลือกภาพตามเทศกาลได้เหมือนจอว่าง')
        : H(0, '🖼️ ภาพนิ่ง', 'อัปโหลดภาพที่ออกแบบไว้ (แนวนอน 16:9 เช่น 1920×1080) · แสดงภาพเดียว ไม่ซูม ไม่มีข้อความ ไม่สไลด์ · ตั้งว่าภาพไหนใช้ช่วงไหน แล้วเลือกธีม "อัตโนมัติตามวันที่" ภาพจะเปลี่ยนเองตามเทศกาล')) +
      (L.length ? '' : '<div class="small muted" style="padding:8px 0">ยังไม่มีภาพ — กด ＋ เพิ่มภาพ</div>') +
      L.map((x, i) => `<div class="row" style="gap:8px;padding:8px 0;border-bottom:1px solid var(--line);flex-wrap:wrap"><div class="slt" data-id="${esc(x.id)}" style="width:112px;height:63px;border-radius:6px;background:#eee;overflow:hidden;flex:none;${pick === x ? 'outline:3px solid var(--green);outline-offset:1px' : ''}"></div>
        <div class="grow" style="min-width:160px"><div class="small" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.name || 'ภาพ ' + (i + 1))}${pick === x ? ' <b style="color:var(--green)">· แสดงอยู่ตอนนี้</b>' : ''}</div>
        <div class="row" style="gap:6px;margin-top:4px;flex-wrap:wrap"><select class="in" data-sth="${i}" style="min-height:36px;width:auto;flex:1">${TH.map(([k, t]) => `<option value="${k}" ${(x.th || 'all') === k ? 'selected' : ''}>ช่วง: ${t}</option>`).join('')}</select>
        <select class="in" data-suse="${i}" style="min-height:36px;width:auto;flex:1">${US.map(([k, t]) => `<option value="${k}" ${(x.use || '') === k ? 'selected' : ''}>ใช้กับ: ${t}</option>`).join('')}</select></div></div>
        <button class="btn ghost sm" data-rm="${i}">🗑</button></div>`).join('') +
      `<div class="row" style="gap:8px;margin:10px 0;flex-wrap:wrap"><label class="btn sm">＋ เพิ่มภาพ<input type="file" id="isf${sfx}" accept="image/*" multiple hidden></label>
        <select class="in" id="isfit${sfx}" style="width:auto;min-height:36px"><option value="contain">แสดงทั้งภาพ (ขอบข้างเติมภาพเบลอ)</option><option value="cover">เต็มพื้นที่ (ตัดขอบบน-ล่าง)</option></select></div>`;
    const redraw = () => { drawSlides(); drawVbg(); pv(); };
    $('#isfit' + sfx, w).value = c.sfit === 'cover' ? 'cover' : 'contain';
    $$('.slt', w).forEach(t => AdFiles.url(t.dataset.id).then(u => t.innerHTML = `<img src="${u}" style="width:100%;height:100%;object-fit:cover">`).catch(() => { }));
    $$('[data-sth]', w).forEach(sl => sl.onchange = () => { const x = c.slides[+sl.dataset.sth]; if (sl.value === 'all') delete x.th; else x.th = sl.value; redraw(); saveQ('บันทึกแล้ว'); });
    $$('[data-suse]', w).forEach(sl => sl.onchange = () => { const x = c.slides[+sl.dataset.suse]; if (!sl.value) delete x.use; else x.use = sl.value; redraw(); saveQ('บันทึกแล้ว'); });
    $('#isfit' + sfx, w).onchange = e => { c.sfit = e.target.value; redraw(); saveQ(); };
    $$('[data-rm]', w).forEach(b => b.onclick = async () => { const x = c.slides[+b.dataset.rm]; if (!(await confirmDlg('ลบภาพนี้?', 'ลบ', true))) return; c.slides.splice(+b.dataset.rm, 1); try { busy(1); await saveNow(); api('adDelete', { id: x.id }).catch(() => { }); AdFiles.drop(x.id); busy(0); redraw(); } catch (e) { busy(0); toast(e.message, 1); } });
    $('#isf' + sfx, w).onchange = e => upSlides(e, redraw);
  };
  // v2.7.28: แท็บวิดีโอ — สวิตช์แสดงวิดีโอ + พื้นหลังหน้าเล่นวิดีโอ (ภาพเคลื่อนไหว / ภาพนิ่ง)
  const drawVsw = () => {
    const w = $('#ivsw', box); if (!w) return; const on = !c.vidOff, n = idleVids(c).length;
    w.innerHTML = `<div style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:12px;margin-top:4px;background:${on ? 'rgba(31,179,91,.12)' : 'var(--bg)'};border:1px solid ${on ? 'rgba(31,179,91,.45)' : 'var(--line)'}">
        <div class="grow"><div style="font-weight:800;font-size:16px">🎬 แสดงวิดีโอบนจอลูกค้า: ${on ? '<span style="color:var(--green)">เปิด</span>' : '<span class="muted">ปิด</span>'}</div>
        <div class="small muted">${on ? (n ? `เล่น ${n} คลิปตอนจอว่าง · คิดเงินเสร็จแสดงจอรอ แล้วเล่นต่อ` : 'ยังไม่มีคลิป — เพิ่มด้านล่าง') : 'ไม่เล่นวิดีโอ — จอว่างแสดงภาพนิ่งอย่างเดียว (แท็บ 🖼️ ภาพนิ่ง · เทศกาล) · คลิปยังเก็บไว้ เปิดกลับได้'}</div></div>
        <button class="btn ${on ? 'ghost' : 'green'}" id="vonb" style="min-width:96px">${on ? 'ปิดวิดีโอ' : 'เปิดวิดีโอ'}</button></div>
`;
    $('#vonb', w).onclick = () => { c.vidOff = on; if (!on) pvMode = 'vid'; else pvMode = 'idle'; drawVsw(); drawVbg(); drawPos(); saveQ(on ? 'ปิดวิดีโอแล้ว — จอลูกค้าแสดงภาพนิ่งอย่างเดียว' : 'เปิดวิดีโอแล้ว'); };
    $$('[data-vbg]', w).forEach(b => b.onclick = () => { if (b.dataset.vbg === 'still') { c.vbg = 'still'; if (idleVLay(c) !== 'full') c.vlay = 'free'; } else delete c.vbg; pvMode = 'vid'; drawVsw(); drawVbg(); drawPos(); saveQ('เปลี่ยนพื้นหลังหน้าเล่นวิดีโอแล้ว'); });
    const l = $('#ivl', box); if (l) l.style.opacity = on ? '' : '.55';
  };
  const drawVbg = () => { const w = $('#ivbg', box); if (!w) return; if (c.vidOff) { w.innerHTML = ''; return; } drawStill(w, c.slides || (c.slides = []), 'vid'); };
  const drawSlides = () => {
    const w = $('#isl', box); if (c.style !== 'slides' && c.style !== 'still') { w.innerHTML = ''; return; }
    const L = c.slides || (c.slides = []);
    if (c.style === 'still') return drawStill(w, L, 'idle');
    w.innerHTML = `<div class="small muted" style="margin-bottom:6px">อัปโหลดภาพที่ออกแบบไว้ (แนวนอน 16:9 เช่น 1920×1080) — แสดงเต็มจอ เปลี่ยนภาพแบบค่อย ๆ จาง ซูมช้า ๆ และมีเอฟเฟกต์เคลื่อนไหวซ้อนด้านบน</div>
      ${L.map((x, i) => `<div class="row" style="gap:8px;padding:6px 0;border-bottom:1px solid var(--line)"><div class="slt" data-id="${esc(x.id)}" style="width:96px;height:54px;border-radius:6px;background:#eee;overflow:hidden;flex:none"></div><div class="grow small" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.name || 'ภาพ ' + (i + 1))}</div><button class="btn ghost sm" data-up="${i}" ${i ? '' : 'disabled'}>▲</button><button class="btn ghost sm" data-dn="${i}" ${i < L.length - 1 ? '' : 'disabled'}>▼</button><button class="btn ghost sm" data-rm="${i}" style="color:var(--red)">ลบ</button></div>`).join('')}
      <div class="row" style="gap:8px;margin:8px 0;flex-wrap:wrap"><label class="btn sm">＋ เพิ่มภาพ<input type="file" id="isf" accept="image/*" multiple hidden></label>
        <label class="row small" style="gap:6px">เปลี่ยนภาพทุก <input autocomplete="off" class="in" id="isec" type="number" min="3" max="60" value="${c.sec || 8}" style="width:70px;min-height:36px"> วินาที</label>
        <select class="in" id="ifit" style="width:auto;min-height:36px"><option value="contain">แสดงทั้งภาพ</option><option value="cover">เต็มจอ (ตัดขอบ)</option></select>
        <label class="row small" style="gap:6px"><input type="checkbox" id="ifx" ${c.fx !== false ? 'checked' : ''}> เอฟเฟกต์ พลุ·กระดาษสี·ประกาย</label>
        <input autocomplete="off" class="in" id="iphs" placeholder="เบอร์โทรมุมขวาล่าง (ไม่ใส่ก็ได้)" value="${esc(c.phone || '')}" style="max-width:240px;min-height:36px"></div>`;
    $('#ifit', w).value = c.fit || 'contain';
    $$('.slt', w).forEach(t => AdFiles.url(t.dataset.id).then(u => t.innerHTML = `<img src="${u}" style="width:100%;height:100%;object-fit:cover">`).catch(() => { }));
    const mv = (i, j) => { const L2 = c.slides; [L2[i], L2[j]] = [L2[j], L2[i]]; saveNow().then(pv).catch(e => toast(e.message, 1)); };
    $$('[data-up]', w).forEach(b => b.onclick = () => mv(+b.dataset.up, +b.dataset.up - 1));
    $$('[data-dn]', w).forEach(b => b.onclick = () => mv(+b.dataset.dn, +b.dataset.dn + 1));
    $$('[data-rm]', w).forEach(b => b.onclick = async () => { const x = c.slides[+b.dataset.rm]; if (!(await confirmDlg('ลบภาพนี้?', 'ลบ', true))) return; c.slides.splice(+b.dataset.rm, 1); try { busy(1); await saveNow(); api('adDelete', { id: x.id }).catch(() => { }); AdFiles.drop(x.id); busy(0); pv(); } catch (e) { busy(0); toast(e.message, 1); } });
    $('#isec', w).onchange = e => { c.sec = Math.max(3, Math.min(60, +e.target.value || 8)); saveNow().then(pv).catch(er => toast(er.message, 1)); };
    $('#ifit', w).onchange = e => { c.fit = e.target.value; saveNow().then(pv).catch(er => toast(er.message, 1)); };
    $('#ifx', w).onchange = e => { c.fx = e.target.checked; saveNow().then(pv).catch(er => toast(er.message, 1)); };
    $('#iphs', w).onchange = e => { c.phone = e.target.value.trim(); const ph = $('[data-k=phone]', box); if (ph) ph.value = c.phone; saveNow().then(pv).catch(er => toast(er.message, 1)); };
    $('#isf', w).onchange = e => upSlides(e, pv);
  };
  $('#ifont', box).value = c.font || 'prompt';
  $('#ifont', box).onchange = e => { if (e.target.value === 'custom' && !c.fontId) { e.target.value = c.font || 'prompt'; return toast('อัปโหลดไฟล์ฟอนต์ก่อน', 1); } c.font = e.target.value; pv(); };
  $('#iff', box).onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const ext = (f.name.split('.').pop() || '').toLowerCase(), mime = { ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' }[ext];
    if (!mime) return toast('รองรับไฟล์ .ttf .otf .woff .woff2', 1);
    if (f.size > 4e6) return toast('ไฟล์ฟอนต์ใหญ่เกิน 4 MB', 1);
    try {
      busy(1, 'กำลังอัปโหลดฟอนต์...');
      const du = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).replace(/^data:[^,]*,/, 'data:' + mime + ';base64,')); r.onerror = rej; r.readAsDataURL(f); });
      const up = await api('upload', { kind: 'ad', name: f.name, mime, base64: du });
      await AdFiles.put(up.fileId, du);
      if (c.fontId) api('adDelete', { id: c.fontId }).catch(() => { });
      c.font = 'custom'; c.fontId = up.fileId; c.fontName = f.name; delete IdleFont.loaded['custom:' + up.fileId];
      await saveNow(); busy(0); toast('อัปโหลดฟอนต์แล้ว'); idleSettings(box, tabOf);
    } catch (er) { busy(0); toast(er.message, 1); }
  };
  let t; box.addEventListener('input', () => { clearTimeout(t); t = setTimeout(pv, 300); });
  $('#iride', box).onchange = pv;
  $$('#ist button', box).forEach(b => b.onclick = () => { read(); c.style = b.dataset.s; pv(); drawPos(); saveNow().then(() => toast('บันทึกแบบหน้าจอตอนว่างแล้ว — จอลูกค้าเปลี่ยนภายใน ~30 วินาที')).catch(e => toast(e.message, 1)); });   // v2.7.13: แตะเลือกแบบ = บันทึกเลย
  $$('#ith [data-th]', box).forEach(b => b.onclick = () => { c.theme = b.dataset.th; if (c.style === 'clean') c.style = 'festive'; drawFx(); saveQ('เปลี่ยนธีมเป็น ' + thName(b.dataset.th) + ' แล้ว — จอลูกค้าเปลี่ยนภายใน ~30 วินาที'); });
  $('#igron', box).onchange = () => saveQ();
  $$('#ipm button', box).forEach(b => b.onclick = () => { if (b.disabled) return; pvMode = b.dataset.m; posDirty = false; pv(); drawPos(); });
  $('#isv', box).onclick = async () => { read(); try { busy(1); await saveSetting('displayCfg', { ...cfg('displayCfg', {}), idle: { ...c }, welcome: $('#wc', box).value, promo: $('#pm', box).value }); busy(0); toast('บันทึกแล้ว — จอลูกค้าเปลี่ยนภายในไม่กี่วินาที'); Display.repush && Display.repush(); } catch (e) { busy(0); toast(e.message, 1); } };
  pv(); drawVids(); drawVsw(); drawVbg(); drawPos(); drawFx();
}


// v2.7.25: ปิดจอลูกค้าตอนปิดร้าน (เจ้าของร้าน) — เปลี่ยนแล้วบันทึกทันที ใช้กับจอลูกค้าทุกเครื่อง
function sleepSettings(box) {
  const c = slpCfg();
  box.innerHTML = `<h3 style="margin-bottom:4px">🌙 ปิดจอลูกค้าตอนปิดร้าน</h3>
    <div class="small muted" style="margin-bottom:8px">ถึงเวลาปิด จอลูกค้าหยุดวิดีโอและเสียง ขึ้นจอดำ แล้วจอดับเองตามเวลาพักหน้าจอของแท็บเล็ต (ประหยัดแบต) · ใช้กับจอลูกค้าทุกเครื่อง</div>
    <label class="row" style="margin-bottom:2px"><input type="checkbox" id="z_on" ${c.on ? 'checked' : ''}> <b style="white-space:nowrap">เปิดใช้</b></label>
    <div class="tiny muted" style="margin:0 0 10px 28px">ช่วงเทศกาลเปิดดึก: ปิดสวิตช์นี้ หรือกด “เทศกาล · ปิดเที่ยงคืน”</div>
    <div id="z_more" style="${c.on ? '' : 'opacity:.45;pointer-events:none'}">
      <div class="row" style="gap:12px;flex-wrap:wrap;margin-bottom:8px">
        <label class="row small" style="gap:6px">ปิดจอ <input autocomplete="off" class="in" type="time" id="z_off" value="${c.off}" style="width:130px"></label>
        <label class="row small" style="gap:6px">เปิดจอ <input autocomplete="off" class="in" type="time" id="z_open" value="${c.open}" style="width:130px"></label>
      </div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:8px"><span class="small muted">ตั้งเร็ว:</span><button class="btn ghost sm" data-zp="20:00">ปกติ · ปิด 20:00</button><button class="btn ghost sm" data-zp="00:00">เทศกาล · ปิดเที่ยงคืน</button></div>
    </div>
    <div class="small" id="z_st" style="margin-bottom:6px"></div>
    <div class="tiny muted" style="line-height:1.6">• ตั้ง “ระยะหมดเวลาหน้าจอ” ของแท็บเล็ตจอลูกค้าไว้ 1–2 นาที (ตั้งค่า › หน้าจอ) จอจะดับหลังขึ้นจอดำ<br>• ตอนเช้าหน้าเว็บสั่งเปิดจอเองไม่ได้ — กดปุ่มเปิดหรือแตะจอ 1 ครั้ง (ถ้าแท็บเล็ตไม่ได้ตั้งรหัสล็อก จะกลับมาเล่นทันที)<br>• ระหว่างปิดจอ ถ้าพนักงานคิดเงิน จอลูกค้ายังแสดงรายการตามปกติ · แตะจอดำ = เปิดชั่วคราว 15 นาที</div>`;
  const st = () => { const n = $('#z_st', box); if (n) n.innerHTML = !c.on ? '<span class="muted">ปิดใช้อยู่ — จอลูกค้าเปิดตลอด</span>' : c.off === c.open ? '<span style="color:var(--red)">เวลาปิดกับเวลาเปิดต้องไม่เท่ากัน</span>' : inSleep(c) ? `ตอนนี้อยู่ในช่วงปิดจอ · กลับมาเวลา <b>${hmTxt(c.open)}</b>` : `ตอนนี้จอเปิดอยู่ · ปิดจอเวลา <b>${hmTxt(c.off)}</b> เปิดอีกครั้ง <b>${hmTxt(c.open)}</b>`; };
  let t;
  const save = () => { st(); clearTimeout(t); t = setTimeout(() => saveSetting('displaySleep', c).then(() => { Display.A = null; Display.repush && Display.repush(); toast(c.on ? `ตั้งปิดจอลูกค้า ${hmTxt(c.off)} – เปิด ${hmTxt(c.open)} แล้ว` : 'ปิดการปิดจออัตโนมัติแล้ว — จอลูกค้าเปิดตลอด'); }).catch(e => toast(e.message, 1)), 500); };
  $('#z_on', box).onchange = e => { c.on = e.target.checked; $('#z_more', box).style.cssText = c.on ? '' : 'opacity:.45;pointer-events:none'; save(); };
  $('#z_off', box).onchange = e => { if (e.target.value) { c.off = e.target.value; save(); } };
  $('#z_open', box).onchange = e => { if (e.target.value) { c.open = e.target.value; save(); } };
  $$('[data-zp]', box).forEach(b => b.onclick = () => { c.off = b.dataset.zp; $('#z_off', box).value = c.off; save(); });
  st();
}

// v2.7.16: เสียงบนจอลูกค้า (เจ้าของร้าน) — เปลี่ยนแล้วบันทึกทันที ใช้กับจอลูกค้าทุกเครื่อง
function soundSettings(box) {
  const c = sndCfg();
  box.innerHTML = `<h3 style="margin-bottom:4px">🔊 เสียงบนจอลูกค้า</h3>
    <div class="small muted" style="margin-bottom:8px">เสียงของวิดีโอหน้าจอตอนว่างและวิดีโอโฆษณา · ใช้กับจอลูกค้าทุกเครื่อง (เปลี่ยนภายใน ~30 วินาที)</div>
    <label class="row" style="margin-bottom:8px"><input type="checkbox" id="s_on" ${c.on ? 'checked' : ''}> <b>เปิดเสียง</b></label>
    <div id="s_more" style="${c.on ? '' : 'opacity:.45;pointer-events:none'}">
      <label class="row small" style="gap:10px;margin-bottom:8px">ระดับเสียง <input type="range" id="s_vol" min="10" max="100" step="5" value="${c.vol}" class="grow"> <b id="s_vl" style="min-width:42px;text-align:right">${c.vol}%</b></label>
      <label class="row small" style="margin-bottom:6px;align-items:flex-start"><input type="checkbox" id="s_sale" ${c.sale ? 'checked' : ''} style="margin-top:3px"> <span>มีเสียงระหว่างคิดเงินด้วย <span class="muted">(ไม่ติ๊ก = เงียบตอนมีลูกค้า ให้พนักงานคุยกับลูกค้าได้)</span></span></label>
    </div>
    <div class="tiny muted" style="margin-top:6px;line-height:1.55">• เสียงดังสุดยังขึ้นกับปุ่มเสียงของเครื่องจอลูกค้าเอง<br>• เบราว์เซอร์ไม่ยอมเปิดเสียงเองจนกว่าจะ <b>แตะจอลูกค้า 1 ครั้ง</b> (จอจะขึ้นป้าย "แตะจอเพื่อเปิดเสียง") — ถ้าติดตั้งเป็นแอป "May จอลูกค้า" มักเปิดเสียงได้เองเลย</div>`;
  let t;
  const save = () => { clearTimeout(t); t = setTimeout(() => saveSetting('displaySound', c).then(() => { Display.A = null; Display.repush && Display.repush(); toast(c.on ? `เปิดเสียงจอลูกค้า ${c.vol}% แล้ว` : 'ปิดเสียงจอลูกค้าแล้ว'); }).catch(e => toast(e.message, 1)), 500); };
  $('#s_on', box).onchange = e => { c.on = e.target.checked; $('#s_more', box).style.cssText = c.on ? '' : 'opacity:.45;pointer-events:none'; save(); };
  $('#s_vol', box).oninput = e => { c.vol = +e.target.value; $('#s_vl', box).textContent = c.vol + '%'; };
  $('#s_vol', box).onchange = () => save();
  $('#s_sale', box).onchange = e => { c.sale = e.target.checked; save(); };
}

// ตั้งค่าโฆษณาฝั่งขวาของจอลูกค้า (เจ้าของร้าน) — เปลี่ยนแล้วบันทึกทันที
function adSettings(box) {
  const A = { ...ADS_DEF, ...cfg('displayAds', ADS_DEF) }; A.items = (A.items || []).slice();
  const save = async (msg) => { await saveSetting('displayAds', A); if (Display.last) Display.push({ ...Display.last }); if (msg) toast(msg); };
  const render = () => {
    box.innerHTML = `<h3 style="margin-bottom:4px">โฆษณาบนจอลูกค้า (พื้นที่ฝั่งขวา)</h3>
     <div class="small muted" style="margin-bottom:8px">ตอนสแกนสินค้า ฝั่งขวาจะเล่นรูป/วิดีโอวนไป ยอดรวมย้ายไปอยู่ใต้รายการ · ตอนรับชำระเงินหรือแสดง QR จะกลับเป็นยอดเงินตัวใหญ่เหมือนเดิม</div>
     <label class="row" style="margin-bottom:6px"><input type="checkbox" id="a_on" ${A.on ? 'checked' : ''}> <b>เปิดแสดงโฆษณา</b></label>
     <label class="row small" style="margin-bottom:6px"><input type="checkbox" id="a_idle" ${A.idle !== false ? 'checked' : ''}> แสดงตอนจอว่าง (ยังไม่มีลูกค้า) ด้วย</label>
     <div class="row small" style="gap:14px;margin-bottom:10px;flex-wrap:wrap"><label class="row"><input type="radio" name="a_fit" value="contain" ${A.fit !== 'cover' ? 'checked' : ''}> แสดงทั้งภาพ (ไม่ตัดขอบ)</label><label class="row"><input type="radio" name="a_fit" value="cover" ${A.fit === 'cover' ? 'checked' : ''}> เต็มกรอบ (ตัดขอบเกินออก)</label></div>
     <div id="a_list">${A.items.length ? A.items.map((x, i) => `<div class="row" style="gap:8px;padding:6px 0;border-bottom:1px solid var(--line)">
        <div data-th="${i}" style="width:48px;height:64px;border-radius:6px;background:var(--red);overflow:hidden;flex:none;display:flex;align-items:center;justify-content:center;color:#fff;font-size:20px">${x.t === 'v' ? '▶' : x.t === 'y' ? '▶' : ''}</div>
        <div class="grow" style="min-width:0"><div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x.t === 'v' ? '🎬 ' : x.t === 'y' ? '▶️ YouTube · ' : '🖼 '}${esc(x.name || 'ไฟล์')}</div><div class="tiny muted">${x.kb ? x.kb.toLocaleString() + ' KB' : ''}${x.t === 'v' ? ' · เล่นจนจบแล้วต่อรายการถัดไป' : ''}</div>
          ${x.t !== 'v' && x.t !== 'y' ? `<label class="tiny row" style="gap:4px;margin-top:2px">แสดง <input autocomplete="off" class="in" type="number" min="3" max="60" data-s="${i}" value="${x.s || 8}" style="width:56px;min-height:30px;padding:2px 6px"> วินาที</label>` : ''}</div>
        <button class="btn ghost sm" data-up="${i}" ${i ? '' : 'disabled'}>▲</button><button class="btn ghost sm" data-dn="${i}" ${i < A.items.length - 1 ? '' : 'disabled'}>▼</button>
        <button class="btn ghost sm" data-rm="${i}" style="color:var(--red)">${I(IC.trash, 16)}</button></div>`).join('') : '<div class="small muted center" style="padding:10px">ยังไม่มีรูป/วิดีโอ</div>'}</div>
     <div class="row" style="gap:8px;margin-top:10px"><label class="btn ghost grow" ${A.items.length >= 10 ? 'style="opacity:.5;pointer-events:none"' : ''}>+ เพิ่มรูปภาพ<input type="file" accept="image/*" id="a_img" hidden multiple></label><label class="btn ghost grow" ${A.items.length >= 10 ? 'style="opacity:.5;pointer-events:none"' : ''}>+ เพิ่มวิดีโอ<input type="file" accept="video/mp4,video/webm" id="a_vid" hidden></label></div>
     <div class="row" style="gap:8px;margin-top:8px"><input autocomplete="off" class="in grow" id="a_yt" placeholder="วางลิงก์ YouTube / Shorts (คลิปแนวตั้ง)" ${A.items.length >= 10 ? 'disabled' : ''}><button class="btn ghost" id="a_ytb" ${A.items.length >= 10 ? 'disabled' : ''}>+ เพิ่มลิงก์</button></div>
     <div class="tiny muted" style="margin-top:4px">ลิงก์ YouTube เล่นจากเน็ตทุกครั้ง (ไม่มีเน็ต = ข้ามไปรายการถัดไป) · ไม่โชว์ชื่อคลิป/ปุ่ม · ตอนแสดง QR รับเงินยังเป็นยอดเงิน + QR เต็มแถบเหมือนเดิม</div>
     <div style="display:block;margin-top:10px;background:#F4F7FB;border-radius:10px;padding:10px 12px;font-size:13px;line-height:1.55">
      <b>ขนาดที่แนะนำ</b> (จอลูกค้าไม่เกิน 11 นิ้ว)<br>
      • <b>รูปภาพ</b>: แนวตั้ง สัดส่วน 2:3 เช่น <b>800×1200 px</b> (JPG/PNG) — ระบบย่อให้อัตโนมัติ เหลือไฟล์ละประมาณ 100–250 KB<br>
      • <b>วิดีโอ</b>: MP4 (H.264) แนวตั้ง <b>720×1080</b> ยาว 10–30 วินาที <b>ไม่เกิน 10 MB</b> · เสียงตั้งที่การ์ด 🔊 เสียงบนจอลูกค้า<br>
      • สูงสุด 10 รายการ · ช่องโฆษณากว้างประมาณ 1/3 ของจอ สัดส่วนจริงต่างกันไปตามจอ ถ้าเลือก “แสดงทั้งภาพ” จะไม่ถูกตัดขอบ<br>
      • ไฟล์เก็บใน Google Drive (โฟลเดอร์ “โฆษณาจอลูกค้า”) ไม่ได้เก็บใน Google Sheet จึงไม่ทำให้ฐานข้อมูลหนัก · จอลูกค้าโหลดครั้งเดียวแล้วเก็บไว้ในเครื่อง</div>`;
    A.items.forEach((x, i) => { if (x.t === 'y') { const t = $(`[data-th="${i}"]`, box); if (t) t.innerHTML = `<img src="https://i.ytimg.com/vi/${esc(x.yt)}/hqdefault.jpg" style="width:100%;height:100%;object-fit:cover" onerror="this.remove()">`; return; } if (x.t !== 'v') AdFiles.url(x.id).then(u => { const t = $(`[data-th="${i}"]`, box); if (t) t.innerHTML = `<img src="${u}" style="width:100%;height:100%;object-fit:cover">`; }).catch(() => { }); });
    $('#a_on', box).onchange = e => { A.on = e.target.checked; save(A.on ? (A.items.length ? 'เปิดโฆษณาแล้ว' : 'เปิดแล้ว — เพิ่มรูปหรือวิดีโอด้านล่าง') : 'ปิดโฆษณาแล้ว').catch(er => toast(er.message, 1)); };
    $('#a_idle', box).onchange = e => { A.idle = e.target.checked; save().catch(er => toast(er.message, 1)); };
    $$('[name=a_fit]', box).forEach(r => r.onchange = () => { A.fit = r.value; save().catch(er => toast(er.message, 1)); });
    $$('[data-s]', box).forEach(n => n.onchange = () => { A.items[+n.dataset.s].s = Math.max(3, Math.min(60, +n.value || 8)); save().catch(er => toast(er.message, 1)); });
    const mv = (i, j) => { [A.items[i], A.items[j]] = [A.items[j], A.items[i]]; render(); save().catch(er => toast(er.message, 1)); };
    $$('[data-up]', box).forEach(b => b.onclick = () => mv(+b.dataset.up, +b.dataset.up - 1));
    $$('[data-dn]', box).forEach(b => b.onclick = () => mv(+b.dataset.dn, +b.dataset.dn + 1));
    $$('[data-rm]', box).forEach(b => b.onclick = async () => {
      const i = +b.dataset.rm, x = A.items[i]; if (!(await confirmDlg(`ลบ “${esc(x.name || 'ไฟล์นี้')}” ออกจากโฆษณา?`, 'ลบ', true))) return;
      try { busy(1); A.items.splice(i, 1); await save(); if (x.t !== 'y') { api('adDelete', { id: x.id }).catch(() => { }); AdFiles.drop(x.id); } busy(0); render(); toast('ลบแล้ว'); } catch (e) { busy(0); toast(e.message, 1); }
    });
    const add = async (files, kind) => {
      for (const f of files) {
        if (A.items.length >= 10) { toast('ใส่ได้สูงสุด 10 รายการ', 1); break; }
        try {
          let du, mime, t = kind;
          if (kind === 'i') { const r = await compressImage(f, 1280, .82); du = r.dataUrl; mime = r.mime; }
          else {
            if (f.size > 10 * 1024 * 1024) { toast(`วิดีโอ ${(f.size / 1048576).toFixed(1)} MB ใหญ่เกิน 10 MB — ย่อขนาดก่อน (แนะนำ 720×1080 ยาวไม่เกิน 30 วินาที)`, 1, 6000); continue; }
            mime = f.type || 'video/mp4'; du = await fileToDataURL(f);
          }
          busy(1, `กำลังอัปโหลด ${f.name}...`);
          const up = await api('upload', { kind: 'ad', name: f.name, mime, base64: du });
          await AdFiles.put(up.fileId, du);
          A.items.push({ id: up.fileId, t, s: 8, name: f.name, kb: Math.round(du.length * .75 / 1024) });
          await save(); busy(0);
        } catch (e) { busy(0); toast('อัปโหลดไม่สำเร็จ: ' + e.message, 1); }
      }
      if (!A.on && A.items.length) toast('เพิ่มแล้ว — ติ๊ก “เปิดแสดงโฆษณา” เพื่อเริ่มแสดง'); else toast('เพิ่มแล้ว');
      render();
    };
    $('#a_img', box).onchange = e => add([...e.target.files], 'i');
    $('#a_vid', box).onchange = e => add([...e.target.files], 'v');
    $('#a_ytb', box).onclick = async () => {
      const raw = $('#a_yt', box).value.split(/\s+/).filter(Boolean); let n = 0;
      for (const u of raw) { const id = ytId(u); if (!id) continue; if (A.items.length >= 10) { toast('ใส่ได้สูงสุด 10 รายการ', 1); break; } if (A.items.some(x => x.t === 'y' && x.yt === id)) continue; A.items.push({ id: 'yt_' + id, t: 'y', yt: id, name: /shorts\//.test(u) ? 'Shorts ' + id : id }); n++; }
      if (!n) return toast('ลิงก์ไม่ถูกต้อง — ใช้ลิงก์ YouTube (youtube.com/shorts/… · youtu.be/… · youtube.com/watch?v=…)', 1);
      try { await save(A.on ? `เพิ่มคลิป YouTube ${n} รายการแล้ว` : 'เพิ่มแล้ว — ติ๊ก “เปิดแสดงโฆษณา” เพื่อเริ่มแสดง'); render(); } catch (er) { toast(er.message, 1); }
    };
  };
  render();
}
