/* =========================================================
   เครื่องยิงบาร์โค้ด — ตัวรับสัญญาณกลางของทั้งแอป
   รองรับ:
   - USB (Type-C / Type-A / OTG) และ Bluetooth ที่ทำงานแบบคีย์บอร์ด (HID) = เกือบทุกรุ่นในตลาด
   - เครื่องแบบ Serial / USB-COM (USB-CDC) ผ่าน Web Serial (Chrome บนคอมพิวเตอร์)
   แก้ปัญหาที่พบบ่อย:
   - แป้นพิมพ์เป็นภาษาไทย → อ่านจากตำแหน่งปุ่ม (e.code) ไม่ใช่ตัวอักษร จึงได้ตัวเลขถูกเสมอ
   - เครื่องที่ไม่ส่ง Enter ท้าย → จบการยิงเมื่อหยุดส่งตัวอักษร
   - ยิงตอนเคอร์เซอร์อยู่ในช่องพิมพ์ → ตัวอักษรไม่ปนกับข้อความเดิม
   - มีรหัสนำหน้า AIM (เช่น ]E0) / ตัวนำหน้า-ต่อท้ายที่ตั้งไว้ → ตัดออกให้
   ========================================================= */
'use strict';
const SCFG_DEF = { maxGap: 50, minLen: 4, autoEnter: true, stripAim: true, sound: true, prefix: '', suffix: '', serial: false, baud: 9600 };
const Scanner = {
  // v2.7.0: เก็บค่าตั้งไว้ในหน่วยความจำ (เดิมอ่าน localStorage + JSON.parse ทุกตัวอักษร ~17 ครั้ง/การยิง)
  _cfg: null, _seenEnter: null, lastAt: 0, drops: 0, lang: null,
  get cfg() { return this._cfg || (this._cfg = { ...SCFG_DEF, ...LS.get('scannerCfg', {}) }); },
  setCfg(o) { LS.set('scannerCfg', { ...this.cfg, ...o }); this._cfg = null; },
  seenEnter() { if (this._seenEnter == null) this._seenEnter = !!LS.get('scanSeenEnter', false); return this._seenEnter; },
  handlers: {},           // handlers[ชื่อหน้า] = fn(code)  — ใช้เมื่อเปิดหน้านั้นอยู่
  history: [],            // สำหรับหน้าทดสอบ
  b: null, timer: null,
  SHIFT: { Digit1: '!', Digit2: '@', Digit3: '#', Digit4: '$', Digit5: '%', Digit6: '^', Digit7: '&', Digit8: '*', Digit9: '(', Digit0: ')', Minus: '_', Equal: '+', BracketLeft: '{', BracketRight: '}', Backslash: '|', Semicolon: ':', Quote: '"', Comma: '<', Period: '>', Slash: '?', Backquote: '~' },
  PLAIN: { Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`', Space: ' ', NumpadDecimal: '.', NumpadAdd: '+', NumpadSubtract: '-', NumpadMultiply: '*', NumpadDivide: '/' },
  charOf(e) {
    const c = e.code || '';
    let m;
    if ((m = c.match(/^Digit(\d)$/))) return e.shiftKey ? this.SHIFT[c] : m[1];
    if ((m = c.match(/^Numpad(\d)$/))) return m[1];
    if ((m = c.match(/^Key([A-Z])$/))) return (e.shiftKey !== e.getModifierState('CapsLock')) ? m[1] : m[1].toLowerCase();
    if (c in this.PLAIN) return e.shiftKey && this.SHIFT[c] ? this.SHIFT[c] : this.PLAIN[c];
    if (e.key && e.key.length === 1 && e.key.charCodeAt(0) < 128) return e.key;   // บางเครื่อง/Android ไม่ส่ง e.code
    if (e.key && e.key.length === 1 && this.TH[e.key]) return this.TH[e.key];       // แป้นไทย (เกษมณี) ที่ไม่ส่ง e.code → แปลงกลับเป็นปุ่มภาษาอังกฤษ
    return null;
  },
  // แป้นพิมพ์ไทยเกษมณี → ตัวอักษรอังกฤษบนปุ่มเดียวกัน
  TH: (() => { const a = "ๅ/-ภถุึคตจขชๆไำพะัีรนยบลฃฟหกดเ้่าสวงผปแอิืทมใฝ+๑๒๓๔ู฿๕๖๗๘๙๐\"ฎฑธํ๊ณฯญฐ,ฅฤฆฏโฌ็๋ษศซ.()ฉฮฺ์?ฒฬฦ", b = "1234567890-=qwertyuiop[]\\asdfghjkl;'zxcvbnm,./!@#$%^&*()_+QWERTYUIOP{}|ASDFGHJKL:\"ZXCVBNM<>?"; const m = {}; [...a].forEach((c, i) => { if (b[i] != null && !(c in m)) m[c] = b[i]; }); return m; })(),
  thai2en(s) { return [...String(s)].map(c => this.TH[c] != null ? this.TH[c] : c).join(''); },
  // v2.7.35: แป้นบนจอเป็นภาษาไทย → เลข 6 (ุ) และ 7 (ึ) เป็นสระลอย Android ทิ้งไปเพราะไม่มีพยัญชนะนำ → รหัสขาดหลัก
  //          เติม 6/7 กลับในตำแหน่งที่เป็นไปได้ (ไม่เกิน 3 ตัว) · ใช้เฉพาะเมื่อได้สินค้าตรง "ตัวเดียว" (EAN ตรวจเลขท้ายผ่าน) ไม่เดา
  thaiRepair(code) {
    if (!/^\d{5,12}$/.test(code) || typeof findByCode !== 'function' || findByCode(code)) return code;
    const ean = c => { if (c.length !== 13 && c.length !== 8) return true; const d = [...c].map(Number), k = d.pop(); const sum = d.reverse().reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0); return (10 - sum % 10) % 10 === k; };
    const found = new Map();
    for (const t of [13, 12, 8]) {
      const m = t - code.length; if (m < 1 || m > 3) continue;
      const seen = new Set(), rec = (s, k) => { if (!k) { if (!seen.has(s)) { seen.add(s); if (ean(s)) { const f = findByCode(s); if (f) found.set(f.p.sku || s, s); } } return; } for (let i = 0; i <= s.length; i++) { rec(s.slice(0, i) + '6' + s.slice(i), k - 1); rec(s.slice(0, i) + '7' + s.slice(i), k - 1); } };
      rec(code, m);
    }
    return found.size === 1 ? [...found.values()][0] : code;
  },
  isField: el => el && (el.tagName === 'INPUT' && !/^(checkbox|radio|button|file|range|color|date)$/i.test(el.type) || el.tagName === 'TEXTAREA'),
  onKey(e) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    const cfg = this.cfg, now = e.timeStamp || performance.now();
    if (e.key === 'Enter' || e.key === 'Tab' || e.code === 'NumpadEnter') {
      if (this.b && now - this.b.last <= Math.max(cfg.maxGap * 6, 400)) { if (this.finish(e.key === 'Tab' ? 'Tab' : 'Enter', e)) return; }
      this.b = null;
      if (e.key === 'Enter') this.thaiField(e);
      return;
    }
    const ch = this.charOf(e);
    if (ch == null) return;            // Shift, CapsLock ฯลฯ — ไม่ตัดการยิง
    // v2.7.11: จำภาษาแป้นจริง/เครื่องยิงจากตัวอักษรที่ส่งมา (ไทย = ตัวอักษรไทย · อังกฤษ = a–z / ตัวเลขแถวบน) → ป้ายบนหน้าขาย
    if (e.key && e.key.length === 1 && !/^Numpad/.test(e.code || '')) { const L = /[฀-๿]/.test(e.key) ? 'th' : /[A-Za-z0-9]/.test(e.key) ? 'en' : ''; if (L && L !== this.lang) { this.lang = L; try { LS.set('kbLang', L); document.dispatchEvent(new Event('mm:kblang')); } catch (x) { } } }
    const b = this.b;
    // เครื่องยิง Bluetooth ส่งเป็นชุด ๆ อาจเว้นช่วงได้ → เมื่อยืนยันแล้วว่าเป็นเครื่องยิง (ตัวอักษรมาเร็ว ≥ 3 ตัว) ยอมให้เว้นได้ถึง 250ms
    const fastSoFar = b && b.gaps.length >= 2 && b.gaps.filter(g => g <= cfg.maxGap).length >= b.gaps.length - 1;
    // ไม่ได้อยู่ในช่องพิมพ์ (เช่น หน้าขาย) = ไม่มีคนพิมพ์ → ยอมช่วงห่างได้มากขึ้นตั้งแต่ตัวแรก กันตัวแรกหลุด
    const inField = this.isField(document.activeElement);
    const allow = b ? (fastSoFar || !inField ? Math.max(cfg.maxGap, 250) : cfg.maxGap) : 0;
    if (!b || now - b.last > allow) {
      if (b && fastSoFar && b.chars.length >= cfg.minLen) this.finish('idle');
      // ชุดก่อนสั้นเกิน (1–3 ตัว) และเพิ่งจบไม่นาน → เก็บไว้ต่อหน้ารหัส ถ้าชุดนี้กลายเป็นการยิง
      else if (b && b.chars.length < cfg.minLen && now - b.last <= 350) this.prev = { chars: b.chars.slice(), keys: b.keys.slice(), last: b.last, el: b.el, before: b.before, thai: b.thai, noCode: b.noCode };
      const el = document.activeElement, f = this.isField(el);
      this.b = { chars: [ch], keys: [e.key], t0: now, last: now, gaps: [], el: f ? el : null, before: f ? { v: el.value, s: el.selectionStart ?? el.value.length, e: el.selectionEnd ?? el.value.length } : null, thai: /[฀-๿]/.test(e.key), noCode: !e.code, swallowed: 0 };
    } else {
      b.gaps.push(now - b.last); b.last = now; b.chars.push(ch); b.keys.push(e.key);
      if (/[฀-๿]/.test(e.key)) b.thai = true;
      if (!e.code) b.noCode = true;
      // ตั้งแต่ตัวที่ 2 ที่มาเร็วผิดปกติ = เครื่องยิง → ไม่ให้ตัวอักษรลงช่องพิมพ์ (กันภาษาไทยเพี้ยน/ปนข้อความ)
      e.preventDefault(); b.swallowed++;
    }
    clearTimeout(this.timer);
    // ส่วนใหญ่เครื่องยิงส่ง Enter ท้าย → รอ Enter ให้นานพอ ไม่ตัดกลางรหัส (เครื่องที่ไม่ส่ง Enter จบเองหลังหยุด 300ms)
    this.timer = setTimeout(() => { if (this.b) this.finish('idle'); }, this.seenEnter() ? 400 : 260);
  },
  clean(code) {
    const cfg = this.cfg;
    if (cfg.stripAim) code = code.replace(/^\][A-Za-z][0-9A-Za-z]/, '');
    if (cfg.prefix && code.startsWith(cfg.prefix)) code = code.slice(cfg.prefix.length);
    if (cfg.suffix && code.endsWith(cfg.suffix)) code = code.slice(0, -cfg.suffix.length);
    return code.replace(/[\x00-\x1F]/g, '').trim();
  },
  finish(term, ev) {
    const b = this.b; this.b = null; clearTimeout(this.timer);
    if (!b) return false;
    const cfg = this.cfg;
    if (b.chars.length < cfg.minLen) {
      this.prev = { chars: b.chars.slice(), keys: b.keys.slice(), last: b.last, el: b.el, before: b.before, thai: b.thai, noCode: b.noCode };
      // ไม่ใช่การยิง (คนพิมพ์เร็ว) → คืนตัวอักษรที่กันไว้ให้ช่องพิมพ์
      if (b.swallowed && b.el) { const add = b.keys.slice(b.keys.length - b.swallowed).join(''); const s = b.el.selectionStart ?? b.el.value.length; b.el.value = b.el.value.slice(0, s) + add + b.el.value.slice(b.el.selectionEnd ?? s); b.el.setSelectionRange && b.el.setSelectionRange(s + add.length, s + add.length); b.el.dispatchEvent(new Event('input', { bubbles: true })); }
      return false;
    }
    // ตัวแรกของการยิงมาช้ากว่าที่เหลือ (Bluetooth) → ต่อกลับเข้าไป
    const pv = this.prev; this.prev = null;
    if (pv && b.t0 - pv.last <= 350 && pv.el === b.el && /^[0-9A-Za-z฀-๿\-\/]+$/.test(pv.keys.join(''))) {
      b.chars = pv.chars.concat(b.chars); b.keys = pv.keys.concat(b.keys); b.thai = b.thai || pv.thai; b.noCode = b.noCode || pv.noCode; if (pv.before) b.before = pv.before; b.t0 = Math.min(b.t0, pv.last);
    }
    // แป้นไทยที่ไม่ส่งตำแหน่งปุ่ม: ตัว - / + ฯลฯ ก็คือปุ่มตัวเลขบนแป้นไทย → แปลงจากตัวอักษรที่กดทั้งหมด
    let code = this.clean(b.thai && b.noCode ? this.thai2en(b.keys.join('')) : b.chars.join(''));
    if (b.thai) code = this.thaiRepair(code);
    if (term === 'Enter' && !this.seenEnter()) { LS.set('scanSeenEnter', true); this._seenEnter = true; }
    const ms = Math.round(b.last - b.t0), avg = b.gaps.length ? b.gaps.reduce((a, x) => a + x, 0) / b.gaps.length : 0;
    this.history.unshift({ code, len: code.length, ms, avg: Math.round(avg * 10) / 10, term, thai: b.thai, src: 'HID', at: new Date() }); this.history = this.history.slice(0, 30);
    if (!code) return false;
    this.dispatch(code, b, term, ev);
    return true;
  },
  // แป้นพิมพ์บนจอเป็นภาษาไทยและช่องพิมพ์ถูกเลือกอยู่ → Android ส่งตัวอักษรไทยเข้าช่องตรง ๆ (ไม่ผ่าน keydown)
  // กด Enter แล้ว: ถ้าท้ายช่องเป็นตัวอักษรไทยที่แปลงกลับเป็นบาร์โค้ดได้ → แก้เป็นตัวเลขให้แล้วส่งต่อเหมือนยิงปกติ
  thaiField(e) {
    const el = document.activeElement; if (!this.isField(el)) return;
    const m = String(el.value).match(/[\u0E00-\u0E7F0-9a-zA-Z\/\-+(),."?]{4,}$/); if (!m || !/[\u0E00-\u0E7F]/.test(m[0])) return;
    let code = this.clean(this.thai2en(m[0]));
    if (!/^[0-9A-Za-z\-]{4,}$/.test(code) || !/\d{3,}/.test(code)) return;
    code = this.thaiRepair(code);
    const pre = el.value.slice(0, m.index);
    this.history.unshift({ code, len: code.length, ms: 0, avg: 0, term: 'Enter', thai: true, src: 'HID', at: new Date() }); this.history = this.history.slice(0, 30);
    el.value = pre + code; el.dispatchEvent(new Event('input', { bubbles: true }));
    this.dispatch(code, { el, before: { v: pre, s: pre.length, e: pre.length } }, 'Enter', e);
  },
  topOv() { const a = document.querySelectorAll('.ov'); return a.length ? a[a.length - 1] : null; },
  // v2.7.0: หน้าต่างที่ปิดได้เมื่อยิงชิ้นใหม่ — ถามยืนยัน / การ์ดราคา / แก้จำนวน / แป้นน้ำหนักจากหน้าขาย (ไม่มีช่องกรอกข้อมูลสำคัญ)
  autoClose(ov, b) {
    if (!ov || ov.sticky || ov.hasAttribute('data-scan-keep')) return false;
    if (!ov.hasAttribute('data-scan-close')) {
      if (ov.classList.contains('kpov') || ov.classList.contains('scan')) return false;
      if (ov.querySelector('input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=range]),textarea,select,video')) return false;
    }
    if (ov._scanUndo && b) { try { ov._scanUndo(b.t0); } catch (e) { } }
    try { ov.close ? ov.close() : ov.remove(); } catch (e) { ov.remove(); }
    if (ov.isConnected) ov.remove();
    return true;
  },
  dispatch(code, b, term, ev) {
    const cfg = this.cfg;
    this.lastAt = Date.now();
    const stop = () => { if (ev) { ev.preventDefault(); ev.stopPropagation(); } };
    let el = b ? b.el : (this.isField(document.activeElement) ? document.activeElement : null);
    // เดิม: มีหน้าต่างค้าง (เช่น "ไม่พบบาร์โค้ด — เพิ่มเป็นสินค้าใหม่?") → การยิงทุกครั้งหลังจากนั้นหายเงียบ ๆ จนกว่าจะปิดหน้าต่าง
    // ตอนนี้: ยิงชิ้นใหม่ = ปิดหน้าต่างประเภทนั้นให้เอง แล้วรับการยิงต่อทันที
    if (!(el && el.hasAttribute('data-scan-field') && !el.closest('[data-scan-close]'))) {
      for (let k = 0; k < 5; k++) { const top = this.topOv(); if (!top || !this.autoClose(top, b)) break; }
      if (el && !el.isConnected) el = null;
    }
    const overlay = $('.ov') || $('.scan:not(.inline)');
    const h = this.handlers[S.view];
    const nativeField = el && (el.hasAttribute('data-scan-field') || overlay);
    if (h && !nativeField && !(overlay && !this.handlers._overlayOK)) {
      if (el && b && b.before) { el.value = b.before.v; el.dispatchEvent(new Event('input', { bubbles: true })); }
      if (ev) { ev.preventDefault(); ev.stopPropagation(); }
      const t0 = performance.now(); try { h(code); } catch (e) { console.error(e); }
      const H = this.history[0];
      if (H && H.code === code) {
        H.ui = Math.round(performance.now() - t0);
        // เวลาจริงที่ผู้ใช้เห็น: ตั้งแต่ตัวอักษรแรกจากเครื่องยิง → จอวาดรายการเสร็จ
        const first = b && b.t0, ent = ev && ev.timeStamp;
        requestAnimationFrame(() => setTimeout(() => { const now = performance.now(); H.show = Math.round(now - (ent || t0)); if (first) H.total = Math.round(now - first); window.dispatchEvent(new CustomEvent('mm:scanTiming', { detail: H })); }, 0));
      }
    } else if (el) {
      // ใส่รหัสที่ถูกต้องลงในช่องที่กำลังพิมพ์ (แทนตัวอักษรที่อาจเพี้ยนเป็นภาษาไทย)
      const bf = b && b.before ? b.before : { v: el.value, s: el.selectionStart ?? el.value.length, e: el.selectionEnd ?? el.value.length };
      el.value = bf.v.slice(0, bf.s) + code + bf.v.slice(bf.e);
      try { el.setSelectionRange(bf.s + code.length, bf.s + code.length); } catch (e) { }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      if (term === 'Tab' && ev) ev.preventDefault();
      if (term !== 'Enter' && cfg.autoEnter) el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
    } else if (overlay && [...document.querySelectorAll('.ov')].pop().querySelector('input[data-scan-field]')) {
      // หน้าต่างแก้ไขสินค้าเปิดอยู่ ไม่ได้แตะช่องไหน → ยิงแล้วบาร์โค้ดลงช่องบาร์โค้ดให้เลย
      const f = [...document.querySelectorAll('.ov')].pop().querySelector('input[data-scan-field]');
      f.value = code; f.dispatchEvent(new Event('input', { bubbles: true })); beep && beep();
      try { f.scrollIntoView({ block: 'nearest' }); } catch (e) { }
    } else if (S.user && !overlay) {
      // ไม่มีหน้าที่รับ → เปิดดูราคาสินค้า
      stop();
      const f = window.findByCode && findByCode(code);
      if (f) { beep(); productCard(f.p, f.price); } else { this.err(); toast('ไม่พบสินค้า ' + code, 1); }
    } else {
      // มีหน้าต่างที่มีข้อมูลกำลังกรอกอยู่ → ไม่ปิดให้ (กันข้อมูลหาย) แต่แจ้งให้รู้ ไม่เงียบ · Enter ของเครื่องยิงต้องไม่ไปกด "ตกลง"
      stop();
      const top = this.topOv(); if (top && top._scanUndo && b) { try { top._scanUndo(b.t0); } catch (e) { } }
      this.drops++; this.err(); toast(`ยิงไม่เข้า: มีหน้าต่างเปิดค้างอยู่ — ปิดหน้าต่างก่อนแล้วยิงใหม่ (${code})`, 1);
      if (window.ScanLog) ScanLog.add('blocked', code, top && (top.querySelector('h3') || {}).textContent);
    }
    document.dispatchEvent(new CustomEvent('mm:scan', { detail: code }));
  },
  err() {
    if (!this.cfg.sound) return;
    try { const c = audioCtx(); if (c) { const o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = 220; g.gain.value = .07; o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + .25); } } catch (e) { }
    try { navigator.vibrate && navigator.vibrate([80, 60, 80]); } catch (e) { }
  },
  on(view, fn) { this.handlers[view] = fn; },

  /* ---------- Serial (USB-COM / CDC) ---------- */
  port: null, reading: false,
  get serialOK() { return 'serial' in navigator; },
  // v2.7.35: bt = เครื่องยิงโหมด Bluetooth SPP (Chrome Android 138+) — ส่งรหัสเป็นข้อมูลตรง ไม่ผ่านแป้นพิมพ์
  //          → ภาษาแป้นบนจอไม่มีผล (ไม่หายเลข 6/7) และแป้นบนจอขึ้นปกติ (เครื่องไม่มองว่ามีแป้นพิมพ์จริงต่ออยู่)
  async serialConnect(silent, bt) {
    if (!this.serialOK) throw new Error('เบราว์เซอร์นี้ไม่รองรับ Web Serial (ใช้ Chrome บนคอมพิวเตอร์) — ให้ตั้งเครื่องยิงเป็นโหมดคีย์บอร์ด (HID) แทน');
    bt = bt != null ? bt : !!this.cfg.serialBt;
    const SPPID = '00001101-0000-1000-8000-00805f9b34fb';
    const isBt = p => { try { return !!p.getInfo().bluetoothServiceClassId; } catch (e) { return false; } };
    const busyPort = p => window.RP && RP.port === p;   // พอร์ตที่เครื่องพิมพ์ Bluetooth ตรงใช้อยู่ ไม่แย่ง
    let port = null;
    if (silent) { const ps = (await navigator.serial.getPorts()).filter(p => !busyPort(p) && (bt ? isBt(p) : !isBt(p))); port = ps.find(p => p === this._last) || ps[0]; this.needPick = !port; if (!port) { document.dispatchEvent(new Event('mm:scanner')); return false; } }
    else port = await navigator.serial.requestPort(bt ? { allowedBluetoothServiceClassIds: [SPPID] } : undefined);   // v2.7.36: ไม่กรองด้วย SPP (เครื่องยิงบางรุ่นไม่ประกาศบริการ → รายการว่าง) — แสดงอุปกรณ์ Bluetooth ที่จับคู่ทั้งหมดเหมือนเครื่องพิมพ์ Bluetooth ตรง
    try { await port.open({ baudRate: this.cfg.baud || 9600 }); } catch (e) { if (!/already open/i.test(e.message)) throw new Error(bt ? 'ต่อเครื่องยิงไม่ได้ — ตั้งเครื่องยิงเป็น Bluetooth SPP Mode และจับคู่ในการตั้งค่า Bluetooth ของแท็บเล็ตก่อน แล้วลองใหม่' : e.message); }
    this.port = port; this._last = port; this.needPick = false; this.setCfg({ serial: true, serialBt: !!bt }); this.readLoop();
    if (!port._mmScan) { port._mmScan = 1; port.addEventListener && port.addEventListener('disconnect', () => this._lost(port)); }
    document.dispatchEvent(new Event('mm:scanner'));
    return true;
  },
  // หลุด (เครื่องยิงหลับ/ปิด) → ลองต่อใหม่เองเป็นระยะ และตอนเปิดจอกลับมา
  // v2.7.37: เครื่องยิงดับ/หลับ → Android ไม่ส่งสัญญาณ "หลุด" แต่การอ่านข้อมูลล้ม → เดิมแอปยังคิดว่าต่ออยู่ จึงไม่ต่อใหม่ (ต้องกดเชื่อมเองทุกครั้ง)
  //          ตอนนี้: อ่านล้ม = หลุด → ปิดพอร์ต แล้วลองต่อใหม่ทุก ~3 วิ ตอนแอปเปิดอยู่ (จอดับ/สลับแอป หยุดลอง ประหยัดแบต · กลับมาที่แอปลองทันที)
  _lost(port) { if (port && this.port !== port) return; const p = this.port; this.port = null; try { p && p.close().catch(() => { }); } catch (e) { } document.dispatchEvent(new Event('mm:scanner')); this._reT(1500); },
  _reT(ms) { clearTimeout(this._rt); if (!this.cfg.serial) return; this._rt = setTimeout(async () => { if (this.port || !this.cfg.serial) return; if (document.hidden) return; const ok = await this.serialConnect(true).catch(() => false); if (!ok && !this.needPick) this._reT(); }, ms || 3000); },
  // v2.7.37: ป้ายเล็กบนแถบหน้าขาย เมื่อเครื่องยิง SPP ยังไม่ต่อ — รอต่อเอง (เทา) / ต้องแตะเลือกเครื่องใหม่ (ส้ม)
  pill() {
    const show = this.cfg.serial && this.serialOK && !this.port;
    document.querySelectorAll('.scpill').forEach(p => {
      const ic = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-3px"><path d="M3 5v14M7 5v14M11 5v14M15 5v14M18 5v14M21 5v14"/></svg>';
      p.innerHTML = !show ? '' : this.needPick ? `<span class="tag" style="background:#FFC24B;color:#5A3A00;margin-right:4px;cursor:pointer;white-space:nowrap">${ic} แตะเชื่อม</span>` : `<span class="tag" title="รอเครื่องยิงบาร์โค้ด — ต่อเองเมื่อเครื่องยิงเปิด" style="background:rgba(255,255,255,.18);color:#fff;margin-right:4px;cursor:pointer;white-space:nowrap;opacity:.8">${ic}…</span>`;
      p.onclick = !show ? null : () => { if (this.needPick) this.serialConnect(false, !!this.cfg.serialBt).then(() => toast('เชื่อมเครื่องยิงแล้ว'), e => { if (e.name !== 'NotFoundError') toast(e.message, 1); }); else { toast('กำลังต่อเครื่องยิง — กดปุ่มยิง 1 ครั้งให้เครื่องตื่น'); this._reT(50); } };
    });
  },
  async serialDisconnect() { this.setCfg({ serial: false, serialBt: false }); clearTimeout(this._rt); try { this.reader && await this.reader.cancel(); await this.port.close(); } catch (e) { } this.port = null; document.dispatchEvent(new Event('mm:scanner')); },
  async readLoop() {
    const port = this.port; if (!port) return; const gen = this._rg = (this._rg || 0) + 1; this.reading = true;
    const dec = new TextDecoder(); let buf = '', errs = 0;
    try {
      while (this._rg === gen && this.port === port && port.readable && errs < 20) {
        this.reader = port.readable.getReader();
        try {
          for (;;) {
            const { value, done } = await this.reader.read(); if (done) break;
            // v2.7.36: บันทึกข้อมูลดิบที่เข้ามา (ดูในหน้าเครื่องยิงบาร์โค้ด) — ไว้ตรวจว่าเครื่องยิงส่งอะไรมา
            try { this.raw = (this.raw || []); this.raw.unshift({ at: new Date(), n: value.length, hex: [...value.slice(0, 40)].map(x => x.toString(16).padStart(2, '0')).join(' '), txt: dec.decode(value.slice(0, 40)).replace(/[\x00-\x1F]/g, c => '‹' + c.charCodeAt(0) + '›') }); this.raw.length = Math.min(this.raw.length, 8); this.rawN = (this.rawN || 0) + value.length; document.dispatchEvent(new Event('mm:scanraw')); } catch (er) { }
            buf += dec.decode(value, { stream: true });
            let m; while ((m = buf.match(/[\r\n]+/))) { const line = buf.slice(0, m.index); buf = buf.slice(m.index + m[0].length); const code = this.clean(line); if (code) { this.history.unshift({ code, len: code.length, ms: 0, avg: 0, term: 'CR/LF', src: this.cfg.serialBt ? 'SPP' : 'Serial', thai: false, at: new Date() }); this.dispatch(code, null, 'Enter', null); } }
            clearTimeout(this.st); this.st = setTimeout(() => { const code = this.clean(buf); buf = ''; if (code.length >= this.cfg.minLen) this.dispatch(code, null, 'idle', null); }, 120);
          }
        } catch (e) { errs++; this.lastErr = e && e.message; } finally { try { this.reader.releaseLock(); } catch (e) { } }
      }
    } catch (e) { }
    if (this._rg !== gen) return;
    this.reading = false;
    if (this.port === port && this.cfg.serial) this._lost(port);   // อ่านต่อไม่ได้ (เครื่องยิงดับ/หลับ) = หลุด → ต่อใหม่เอง
  },
  start() {
    if (this.started) return; this.started = true;
    window.addEventListener('keydown', e => this.onKey(e), true);
    addEventListener('storage', e => { if (e.key === 'mm_scannerCfg') this._cfg = null; if (e.key === 'mm_scanSeenEnter') this._seenEnter = null; });
    if (this.cfg.serial && this.serialOK) { this.serialConnect(true).then(ok => { if (!ok && !this.needPick) this._reT(); }, () => this._reT()); }
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.cfg.serial && this.serialOK && !this.port) this._reT(200); });
    document.addEventListener('mm:scanner', () => this.pill());
  }
};
window.Scanner = Scanner;
Scanner.start();
// v2.7.0: บันทึกเหตุการณ์ที่ยิงไม่เข้า (ดูได้ที่ เพิ่มเติม › เครื่องยิงบาร์โค้ด) — ช่วยหาสาเหตุเมื่อร้านแจ้งว่า "ยิงไม่ติด"
const ScanLog = {
  list: [],
  add(kind, code, info) { this.list.unshift({ kind, code, info: String(info || '').slice(0, 60), at: new Date() }); this.list.length = Math.min(this.list.length, 20); }
};
window.ScanLog = ScanLog;

/* ---------- หน้าตั้งค่า + ทดสอบเครื่องยิงบาร์โค้ด ---------- */
VIEWS.scannerset = el => {
  const c = Scanner.cfg;
  el.innerHTML = vhead('เครื่องยิงบาร์โค้ด', '', 'more') + `
   <div class="card center" id="pad" style="border:2px dashed var(--line);background:#FFFDF7">
     ${I(IC.scan, 40)}<div class="disp" style="font-size:19px;margin-top:6px">ยิงบาร์โค้ดทดสอบได้เลย</div>
     <div class="small muted">ไม่ต้องคลิกช่องใด · ใช้ได้ทั้งสาย USB และ Bluetooth</div>
     <div id="last" style="margin-top:12px"></div></div>
   <div class="card"><h3>ผลการทดสอบล่าสุด</h3><label class="row small" style="gap:8px;margin:6px 0 10px"><input type="checkbox" id="smeter" ${LS.get('scanMeter', false) ? 'checked' : ''} onchange="LS.set('scanMeter', this.checked)"> แสดงเวลาสแกนบนหน้าขาย (ข้างคำว่า “ตั๋วออเดอร์”) — ใช้เทียบว่าช้าที่เครื่องยิงหรือที่ระบบ</label><div id="hist" class="scroll-x"></div><div id="tips"></div></div>
   <div class="card"><h3>วิธีเชื่อมต่อ</h3>
     <div class="kv"><span><b>สาย USB</b> (Type-C / Type-A / ผ่านหัวแปลง OTG)</span><span class="small muted right">เสียบแล้วใช้ได้เลย ไม่ต้องลงโปรแกรม</span></div>
     <div class="kv"><span><b>Bluetooth</b></span><span class="small muted right">จับคู่ในหน้าตั้งค่า Bluetooth ของมือถือ/แท็บเล็ต/คอม ก่อน (ไม่ใช่ในแอปนี้) แล้วใช้ได้เลย</span></div>
     <div class="kv"><span><b>ตัวรับสัญญาณไร้สาย (2.4G dongle)</b></span><span class="small muted right">เสียบตัวรับที่ช่อง USB ใช้ได้เหมือนแบบสาย</span></div>
     <div class="kv"><span><b>Serial / USB-COM</b></span><span class="small muted right">เครื่องรุ่นเก่า/อุตสาหกรรม ที่ไม่พิมพ์เป็นคีย์บอร์ด — ใช้ Chrome บนคอมพิวเตอร์ แล้วกดเชื่อมต่อด้านล่าง</span></div>
     <div class="kv"><span><b>Bluetooth SPP</b> <span class="tag green">แนะนำ (แท็บเล็ต Android)</span></span><span class="small muted right">ส่งรหัสตรง ไม่ผ่านแป้นพิมพ์ → แป้นบนจอเป็นภาษาไทยก็ยิงได้ครบ และแป้นบนจอขึ้นปกติ · Chrome 138 ขึ้นไป</span></div>
     <div class="alert blue small" style="margin:6px 0"><div>วิธีตั้ง: 1) ยิงบาร์โค้ด <b>"Bluetooth SPP Mode"</b> ในคู่มือเครื่องยิง 2) การตั้งค่า Bluetooth ของแท็บเล็ต › ลบเครื่องยิงชื่อเดิม (HID) แล้วจับคู่ใหม่ 3) กดปุ่ม <b>เชื่อมเครื่องยิง Bluetooth SPP</b> ด้านล่าง › เลือกชื่อเครื่องยิง · อยากกลับแบบเดิม: ยิง "Bluetooth HID mode" แล้วกดเลิกเชื่อม</div></div>
     <div class="row wrap" style="margin-top:10px;gap:8px"><span class="grow small" id="sst"></span><button class="btn sm green" id="sbt">${I(IC.wifi, 16)} เชื่อมเครื่องยิง Bluetooth SPP</button><button class="btn sm ghost" id="scon">${I(IC.wifi, 16)} เชื่อมต่อแบบ Serial</button></div>
     <div id="sraw" class="tiny muted" style="margin-top:8px"></div></div>
   <div class="card"><h3>ตั้งค่า (เฉพาะเครื่องนี้)</h3>
     <label class="f"><span>ช่วงห่างสูงสุดระหว่างตัวอักษร: <b id="gv">${c.maxGap}</b> มิลลิวินาที</span><input type="range" id="gap" min="15" max="150" step="5" value="${c.maxGap}" style="width:100%"><div class="tiny muted">ถ้ายิงแล้วบางครั้งไม่ติด/ได้เลขไม่ครบ ให้เพิ่มค่านี้ (เครื่อง Bluetooth บางรุ่นส่งช้า) · ถ้าพิมพ์มือแล้วระบบเข้าใจผิดว่าเป็นการยิง ให้ลดค่า</div></label>
     <div class="grid2"><label class="f"><span>ความยาวขั้นต่ำของบาร์โค้ด</span><input autocomplete="off" class="in" type="number" id="min" min="2" max="20" value="${c.minLen}"></label><label class="f"><span>Baud rate (Serial)</span><select class="in" id="baud">${[9600, 19200, 38400, 57600, 115200].map(b => `<option ${b == c.baud ? 'selected' : ''}>${b}</option>`).join('')}</select></label></div>
     <div class="grid2"><label class="f"><span>ตัดตัวนำหน้า (ถ้ามี)</span><input autocomplete="off" class="in" id="pre" value="${esc(c.prefix)}"></label><label class="f"><span>ตัดตัวต่อท้าย (ถ้ามี)</span><input autocomplete="off" class="in" id="suf" value="${esc(c.suffix)}"></label></div>
     <label class="row small" style="margin-bottom:6px"><input type="checkbox" id="ae" ${c.autoEnter ? 'checked' : ''}> เครื่องที่ไม่ส่ง Enter ท้าย: ให้ระบบกด Enter ให้อัตโนมัติ</label>
     <label class="row small" style="margin-bottom:6px"><input type="checkbox" id="aim" ${c.stripAim ? 'checked' : ''}> ตัดรหัสระบุชนิดบาร์โค้ด (AIM ID เช่น ]E0) ออก</label>
     <label class="row small"><input type="checkbox" id="snd" ${c.sound ? 'checked' : ''}> เสียงเตือนเมื่อไม่พบสินค้า</label>
     <button class="btn ghost block sm" id="rst" style="margin-top:10px">คืนค่าเริ่มต้น</button></div>`;
  const save = () => { Scanner.setCfg({ maxGap: +$('#gap', el).value, minLen: Math.max(2, +$('#min', el).value || 4), baud: +$('#baud', el).value, prefix: $('#pre', el).value, suffix: $('#suf', el).value, autoEnter: $('#ae', el).checked, stripAim: $('#aim', el).checked, sound: $('#snd', el).checked }); };
  $('#gap', el).oninput = e => { $('#gv', el).textContent = e.target.value; save(); };
  $$('input,select', el).forEach(i => i.addEventListener('change', save));
  $('#rst', el).onclick = () => { LS.set('scannerCfg', { serial: Scanner.cfg.serial }); go('scannerset'); };
  const st = () => {
    const bt = !!Scanner.cfg.serialBt;
    $('#sst', el).innerHTML = Scanner.port ? `<span class="tag green">เชื่อมต่อ${bt ? 'เครื่องยิง Bluetooth SPP' : ' Serial'} แล้ว</span>` : Scanner.cfg.serial && Scanner.needPick ? '<span class="tag amber">ต้องเลือกเครื่องยิงใหม่ 1 ครั้ง — กดปุ่มเชื่อมด้านล่าง</span>' : Scanner.cfg.serial ? '<span class="tag amber">รอเครื่องยิง — ต่อใหม่เองเมื่อเปิดเครื่องยิง (กดยิง 1 ครั้งให้ตื่น)</span>' : Scanner.serialOK ? '<span class="tag gray">ใช้โหมดคีย์บอร์ด (HID)</span>' : '<span class="tag gray">อุปกรณ์นี้ไม่รองรับ Serial (ใช้โหมดคีย์บอร์ด)</span>';
    $('#sbt', el).textContent = Scanner.port && bt || Scanner.cfg.serial && bt && !Scanner.needPick ? 'เลิกเชื่อม Bluetooth SPP' : 'เชื่อมเครื่องยิง Bluetooth SPP';
    $('#scon', el).textContent = Scanner.port && !bt ? 'ตัดการเชื่อมต่อ' : 'เชื่อมต่อแบบ Serial'; $('#scon', el).disabled = !Scanner.serialOK;
  };
  $('#scon', el).onclick = async () => { try { if (Scanner.port) await Scanner.serialDisconnect(); else await Scanner.serialConnect(false, false); } catch (e) { if (e.name !== 'NotFoundError') toast(e.message, 1); } st(); };
  $('#sbt', el).onclick = async () => {
    try {
      if (Scanner.port || Scanner.cfg.serial && !Scanner.needPick) { await Scanner.serialDisconnect(); st(); return; }
      if (!Scanner.serialOK) return toast('Chrome เครื่องนี้ยังเชื่อม Bluetooth SPP ไม่ได้ — อัปเดต Chrome ใน Play Store (ต้องเวอร์ชัน 138 ขึ้นไป)', 1);
      await Scanner.serialConnect(false, true); toast('เชื่อมเครื่องยิงแล้ว — ลองยิงบาร์โค้ดได้เลย');
    } catch (e) { toast(e.name === 'NotFoundError' ? 'ไม่ได้เลือกเครื่องยิง — ถ้ารายการว่าง: จับคู่ "BarCode Scanner spp" ในการตั้งค่า Bluetooth ให้อยู่ในหัวข้อ "อุปกรณ์ที่จับคู่" ก่อน (ขึ้นว่าไม่สามารถเชื่อมต่อได้ = ปกติ)' : e.message, 1); }
    st();
  };
  const rw = () => { const R = Scanner.raw || []; $('#sraw', el).innerHTML = Scanner.port ? `ข้อมูลที่เครื่องยิงส่งมาทาง SPP/Serial: <b>${Scanner.rawN || 0}</b> ไบต์${R.length ? '<br>' + R.slice(0, 4).map(r => `${r.at.toLocaleTimeString('th-TH')} · ${r.n} ไบต์ · ${esc(r.txt)} <span style="opacity:.6">[${r.hex}]</span>`).join('<br>') : ' — ยังไม่มีข้อมูลเข้ามา (ยิงแล้วยังเป็น 0 = เครื่องยิงยังไม่ได้ส่งมาที่แอป)'}` : ''; };
  const h = () => { st(); rw(); }; document.addEventListener('mm:scanner', h); document.addEventListener('mm:scanraw', rw); rw();
  S.cleanup = () => { document.removeEventListener('mm:scanner', h); document.removeEventListener('mm:scanraw', rw); };
  const drawHist = () => {
    const H = Scanner.history;
    $('#hist', el).innerHTML = H.length ? `<table class="t"><tr><th>บาร์โค้ด</th><th>สินค้า</th><th class="right">ตัว</th><th class="right">เครื่องยิงส่ง</th><th class="right">ระบบแสดง</th><th>จบด้วย</th></tr>${H.slice(0, 12).map(x => { const f = findByCode(x.code); return `<tr><td class="num">${esc(x.code)}${x.thai ? ' <span class="tag amber">แป้นไทย→แก้แล้ว</span>' : ''}</td><td>${f ? esc(f.p.name) : '<span class="muted">ไม่พบ</span>'}</td><td class="right">${x.len}</td><td class="right">${x.src === 'Serial' ? 'Serial' : x.ms + 'ms'}</td><td class="right">${x.show != null ? x.show + 'ms' : x.ui != null ? x.ui + 'ms' : '—'}</td><td>${x.term === 'idle' ? 'ไม่มี Enter' : x.term}</td></tr>`; }).join('')}</table>` : '<div class="muted small">ยังไม่มีการยิง</div>';
    const last = H[0], tips = [];
    if (last) {
      if (last.thai) tips.push(['amber', 'แป้นพิมพ์ของเครื่องนี้เป็นภาษาไทย — ระบบแปลงเป็นตัวเลขที่ถูกต้องให้แล้ว (ไม่ต้องสลับภาษา)']);
      if (last.term === 'idle') tips.push(['blue', 'เครื่องยิงไม่ส่ง Enter ต่อท้าย — ระบบจบการยิงให้อัตโนมัติแล้ว (ถ้าอยากให้เร็วขึ้นเล็กน้อย ตั้งเครื่องยิงให้ส่ง Enter/CR ตามคู่มือของเครื่อง)']);
      if (last.src === 'HID' && last.ms > 250) tips.push(['amber', `เครื่องยิงใช้เวลาส่งรหัส ${last.ms} ms ต่อครั้ง (ระบบแสดงผลเองใช้ ${last.ui != null ? last.ui : '<30'} ms) — ความช้ามาจากความเร็วส่ง Bluetooth ของเครื่องยิง: สแกนบาร์โค้ดตั้งค่า “Bluetooth HID transmit speed: High/Fast” (หรือ “Keyboard delay: 0 ms”) ในคู่มือเครื่องยิง จะเร็วขึ้นมาก`]);
      if (last.src === 'HID' && last.avg > 30) tips.push(['amber', `เครื่องนี้ส่งตัวอักษรช้า (เฉลี่ย ${last.avg} ms/ตัว) — ถ้ายิงแล้วไม่ติดบ่อย ให้เลื่อน “ช่วงห่างสูงสุด” เป็น ${Math.min(150, Math.ceil(last.avg * 2 / 5) * 5)} ms`]);
      if (/^\d{12}$/.test(last.code)) tips.push(['blue', 'ได้รหัส 12 หลัก (UPC-A) — ระบบค้นหาแบบเติม 0 ข้างหน้าให้อัตโนมัติ']);
      if (!tips.length) tips.push(['green', 'เครื่องยิงทำงานปกติ ✓']);
    }
    const lg = window.ScanLog ? ScanLog.list.filter(x => x.kind === 'blocked').slice(0, 6) : [];
    $('#tips', el).innerHTML = tips.map(([c2, t]) => `<div class="alert ${c2}" style="margin-top:8px">${I(c2 === 'green' ? IC.check : IC.alert, 18)}<div class="small">${t}</div></div>`).join('')
      + (lg.length ? `<div class="alert amber" style="margin-top:8px">${I(IC.alert, 18)}<div class="small"><b>ยิงไม่เข้า ${lg.length} ครั้งล่าสุด</b> (มีหน้าต่างกรอกข้อมูลเปิดค้าง)<br>${lg.map(x => `${x.at.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · ${esc(x.code)} · ${esc(x.info || 'หน้าต่าง')}`).join('<br>')}</div></div>` : '');
  };
  Scanner.on('scannerset', code => {
    const f = findByCode(code);
    if (f) beep(); else Scanner.err();
    $('#last', el).innerHTML = `<div class="disp num" style="font-size:26px;letter-spacing:1px">${esc(code)}</div>${f ? `<div class="tag green" style="margin-top:4px">${esc(f.p.name)} · ${baht(f.price != null ? f.price : f.p.price)}</div>` : '<div class="tag gray" style="margin-top:4px">ไม่พบในรายการสินค้า</div>'}`;
    $('#pad', el).style.borderColor = f ? 'var(--green)' : 'var(--amber)';
    drawHist();
  });
  st(); drawHist();
  if (!S.products.length) loadProducts(true).catch(() => { }); else buildIndex();
};

/* =========================================================
   อ่านบาร์โค้ดจาก "รูปถ่าย"
   1) BarcodeDetector ในเครื่อง (Android Chrome ฯลฯ)
   2) ตัวอ่าน EAN-13 / EAN-8 / UPC-A ที่เขียนไว้ในแอป (ทำงานออฟไลน์ ใช้ได้ทุกเครื่องรวม iPhone)
   3) ZXing (โหลดจากอินเทอร์เน็ต) สำหรับ Code128/QR ฯลฯ
   ========================================================= */
const ImgScan = {
  // ความกว้างแต่ละแถบของตัวเลข (ช่องว่าง,แถบ,ช่องว่าง,แถบ) ชุด L และ G ; ชุด R ใช้แบบเดียวกับ L แต่เริ่มด้วยแถบดำ
  L: ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'].map(s => s.split('').map(Number)),
  G: ['1123', '1222', '2212', '1141', '2311', '1321', '4111', '2131', '3121', '2113'].map(s => s.split('').map(Number)),
  PAR: ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'],
  digit(w, sets) {
    const tot = w[0] + w[1] + w[2] + w[3], n = w.map(x => x * 7 / tot);
    let best = null, be = 9;
    sets.forEach(([name, tab]) => tab.forEach((p, d) => { const e = Math.abs(n[0] - p[0]) + Math.abs(n[1] - p[1]) + Math.abs(n[2] - p[2]) + Math.abs(n[3] - p[3]); if (e < be) { be = e; best = { d, set: name }; } }));
    return be < 1.6 ? best : null;
  },
  // runs = ความยาวช่วงสลับ ขาว/ดำ ; dark0 = ช่วงแรกเป็นสีดำหรือไม่
  decodeRuns(runs, dark0) {
    const out = [];
    for (let i = 0; i < runs.length; i++) {
      if (((i % 2 === 0) === dark0) === false) continue;        // ต้องเริ่มที่แถบดำ
      const q = i > 0 ? runs[i - 1] : 0;
      for (const [len, mods, nd] of [[59, 95, 13], [43, 67, 8]]) {
        if (i + len > runs.length) continue;
        const seg = runs.slice(i, i + len), W = seg.reduce((a, b) => a + b, 0), m = W / mods;
        if (q < m * 3 && i > 0) continue;                        // ต้องมีขอบขาวด้านหน้า
        const g = (k) => Math.abs(seg[k] / m - 1) < .7;
        if (!(g(0) && g(1) && g(2))) continue;
        const half = nd === 13 ? 6 : 4, mid = 3 + half * 4;
        if (![0, 1, 2, 3, 4].every(k => g(mid + k))) continue;
        const digs = [], par = [];
        let ok = true;
        for (let k = 0; k < half && ok; k++) { const r = this.digit(seg.slice(3 + k * 4, 7 + k * 4), nd === 13 ? [['L', this.L], ['G', this.G]] : [['L', this.L]]); if (!r) ok = false; else { digs.push(r.d); par.push(r.set); } }
        for (let k = 0; k < half && ok; k++) { const r = this.digit(seg.slice(mid + 5 + k * 4, mid + 9 + k * 4), [['R', this.L]]); if (!r) ok = false; else digs.push(r.d); }
        if (!ok) continue;
        let code;
        if (nd === 13) { const f = this.PAR.indexOf(par.join('')); if (f < 0) continue; code = f + digs.join(''); }
        else code = digs.join('');
        if (EAN.valid(code)) out.push(code);
      }
    }
    return out;
  },
  scanLine(px, w, y, data) {
    const row = new Float32Array(w);
    for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; row[x] = data[i] * .299 + data[i + 1] * .587 + data[i + 2] * .114; }
    // เบลอเล็กน้อยลดสัญญาณรบกวน
    const s = new Float32Array(w); for (let x = 1; x < w - 1; x++) s[x] = (row[x - 1] + 2 * row[x] + row[x + 1]) / 4; s[0] = row[0]; s[w - 1] = row[w - 1];
    const res = [];
    // เกณฑ์ขาว/ดำ 2 แบบ: ทั้งแถว และแบบเฉลี่ยรอบข้าง (กันเงา/แสงไม่เท่ากัน)
    let mn = 255, mx = 0; for (let x = 0; x < w; x++) { if (s[x] < mn) mn = s[x]; if (s[x] > mx) mx = s[x]; }
    if (mx - mn < 40) return res;
    const win = Math.max(15, w >> 4), pre = new Float64Array(w + 1); for (let x = 0; x < w; x++) pre[x + 1] = pre[x] + s[x];
    const thrs = [x => (mn + mx) / 2, x => { const a = Math.max(0, x - win), b = Math.min(w, x + win); return (pre[b] - pre[a]) / (b - a); }];
    for (const T of thrs) {
      const runs = []; let dark = s[0] < T(0), dark0 = dark, len = 0;
      for (let x = 0; x < w; x++) { const d = s[x] < T(x); if (d === dark) len++; else { runs.push(len); len = 1; dark = d; } }
      runs.push(len);
      res.push(...this.decodeRuns(runs, dark0));
      const rv = runs.slice().reverse(); res.push(...this.decodeRuns(rv, runs.length % 2 ? dark0 : !dark0));
    }
    return res;
  },
  canvasFrom(img, maxW, rot) {
    const sc = Math.min(1, maxW / Math.max(img.width, img.height));
    const w = Math.round(img.width * sc), h = Math.round(img.height * sc);
    const c = document.createElement('canvas'); c.width = rot ? h : w; c.height = rot ? w : h;
    const x = c.getContext('2d', { willReadFrequently: true });
    if (rot) { x.translate(h, 0); x.rotate(Math.PI / 2); }
    x.drawImage(img, 0, 0, w, h); return c;
  },
  decodeCanvas(c) {
    const w = c.width, h = c.height, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const votes = {};
    for (let k = 1; k < 60; k++) { const y = Math.round(h * k / 60); this.scanLine(null, w, y, d).forEach(code => votes[code] = (votes[code] || 0) + 1); }
    const best = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
    return best ? best[0] : null;
  },
  async decodeFile(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImg(url);
      // 1) ตัวอ่านในเครื่อง
      if ('BarcodeDetector' in window) {
        try { const det = new BarcodeDetector(); const r = await det.detect(img); if (r.length) { const pick = r.find(x => /ean|upc/.test(x.format)) || r[0]; return { code: pick.rawValue, via: 'เครื่อง' }; } } catch (e) { }
      }
      // 2) ตัวอ่าน EAN ในแอป: ลองหลายขนาด และหมุน 90°
      for (const [mw, rot] of [[1200, 0], [800, 0], [1200, 1], [1800, 0], [800, 1]]) {
        const code = this.decodeCanvas(this.canvasFrom(img, mw, rot));
        if (code) return { code, via: 'แอป' };
      }
      // 3) ZXing (ต้องต่ออินเทอร์เน็ต) สำหรับบาร์โค้ดชนิดอื่น
      try {
        await loadScript('https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js', 'ZXing');
        const hints = new Map(); hints.set(ZXing.DecodeHintType.TRY_HARDER, true);
        const r = await new ZXing.BrowserMultiFormatReader(hints).decodeFromImageUrl(this.canvasFrom(img, 1600, 0).toDataURL('image/jpeg', .92));
        if (r) return { code: r.getText(), via: 'ZXing' };
      } catch (e) { }
      return null;
    } finally { URL.revokeObjectURL(url); }
  }
};
window.ImgScan = ImgScan;

/* ช่องบาร์โค้ด + ไอคอนกล้องท้ายช่อง (ใช้ซ้ำได้ทุกฟอร์ม) */
function barcodeFieldHTML(id, value) {
  return `<div style="position:relative;flex:1;min-width:0"><input class="in" id="${id}" inputmode="numeric" enterkeyhint="done" autocomplete="off" data-scan-field data-nokp value="${esc(value || '')}" style="padding-right:48px;width:100%">
    <label class="camin" title="ถ่ายรูปบาร์โค้ด" style="position:absolute;right:4px;top:50%;transform:translateY(-50%);width:38px;height:36px;border-radius:9px;display:flex;align-items:center;justify-content:center;color:var(--red);cursor:pointer;background:var(--red-l)">${I(IC.cam, 19)}<input type="file" accept="image/*" capture="environment" class="hidden" data-for="${id}"></label></div>`;
}
function bindBarcodeField(root, id, onFill) {
  const inp = $('#' + id, root), fi = $(`input[data-for="${id}"]`, root);
  if (!fi) return;
  fi.onchange = async () => {
    const f = fi.files[0]; fi.value = ''; if (!f) return;
    const cam = fi.parentElement, old = cam.innerHTML.split('<input')[0];
    cam.firstChild && (cam.querySelector('svg').style.display = 'none'); cam.insertAdjacentHTML('afterbegin', '<span class="spin dark" style="width:18px;height:18px;border-width:2px"></span>');
    try {
      const r = await ImgScan.decodeFile(f);
      if (r) { inp.value = r.code; inp.dispatchEvent(new Event('input', { bubbles: true })); beep(); toast('อ่านบาร์โค้ดได้: ' + r.code); onFill && onFill(r.code); }
      else { Scanner.err(); toast('อ่านบาร์โค้ดจากรูปไม่ได้ — ถ่ายใกล้ขึ้น ให้บาร์โค้ดตรงและเต็มกรอบ ไม่สะท้อนแสง', 1); }
    } catch (e) { toast('อ่านรูปไม่ได้: ' + e.message, 1); }
    const sp = cam.querySelector('.spin'); sp && sp.remove(); const sv = cam.querySelector('svg'); sv && (sv.style.display = '');
  };
}
