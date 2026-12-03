'use strict';
/* =========================================================
   หน้าจอลูกค้าตอนว่าง (ยังไม่มีการขาย) — ภาพเวกเตอร์เคลื่อนไหว โทนขาว·แดง·เขียว
   - ข้อความทั้งหมดเจ้าของร้านแก้ได้ (เพิ่มเติม › จอแสดงผลฝั่งลูกค้า › หน้าจอตอนว่าง)
   - วิดีโอ: ลิงก์ YouTube / ไฟล์ .mp4 จากเว็บ (เล่นบนเครื่องจอลูกค้าเท่านั้น ไม่กระทบเครื่องขาย)
   - ใช้หน่วย cq (ขนาดตามกล่อง) → ตัวอย่างในหน้าตั้งค่าหน้าตาเหมือนจอจริง
   - เคลื่อนไหวด้วย CSS transform/opacity ล้วน (ใช้การ์ดจอ เบามาก)
   ========================================================= */
const IDLE_DEF = { style: 'festive', top: 'ยินดีต้อนรับสู่', big: 'ร้านเมย์', tag: 'MINI MART', sub: '', note: '', info: '', phone: '', qr: '', yt: '', ride: true, font: 'prompt', fontId: '', fontName: '', slides: [], sec: 8, fx: true, fit: 'contain', vids: [] };
// ฟอนต์หัวข้อ (ไม่มีหัว) — Google Fonts ฟรี หรือไฟล์ฟอนต์ของร้านเอง (เช่น PSL Omyim ที่ร้านมีลิขสิทธิ์)
const IDLE_FONTS = { prompt: ['Prompt', 'Prompt'], kanit: ['Kanit', 'Kanit'], mitr: ['Mitr', 'Mitr'], anuphan: ['Anuphan', 'Anuphan'], baij: ['Bai Jamjuree', 'Bai+Jamjuree'], custom: ['IdleCustom', ''] };
const IdleFont = {
  loaded: {},
  family(c) { const f = IDLE_FONTS[c.font] || IDLE_FONTS.prompt; return `"${f[0]}","Prompt","Noto Sans Thai",sans-serif`; },
  async ensure(c) {
    const k = c.font === 'custom' ? 'custom:' + c.fontId : c.font; if (!c.font || c.font === 'prompt' || this.loaded[k]) return;
    this.loaded[k] = 1;
    try {
      if (c.font === 'custom') { if (!c.fontId || typeof AdFiles === 'undefined') return; const u = await AdFiles.url(c.fontId); const ff = new FontFace('IdleCustom', `url(${u})`); await ff.load(); document.fonts.add(ff); }
      else { const f = IDLE_FONTS[c.font]; if (!f) return; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${f[1]}:wght@600;700;800&display=swap`; document.head.appendChild(l); }
    } catch (e) { delete this.loaded[k]; }
  }
};
const idleCfg = dc => { const c = { ...IDLE_DEF, ...((dc && dc.idle) || {}) }; c.vids = idleVids(c); return c; };
// v2.7.17: รูปแบบเมื่อมีวิดีโอ — full เต็มจอ · split ซ้ายข้อมูลร้าน/ขวาวิดีโอ · band วิดีโอใหญ่ + แถบข้อมูลล่าง · pip วิดีโอมุมขวาบน
const idleVLay = c => { const v = c && c.vlay; return ['full', 'split', 'band', 'pip', 'free'].includes(v) ? v : (c && c.vfull === false ? 'split' : 'full'); };
// v2.7.17: free = เจ้าของลากวาง/ย่อขยายกรอบวิดีโอเอง (เก็บเป็น % ของจอ) · ข้อมูลร้านจัดฝั่งซ้ายแบบ split
const IDLE_VBOX = { x: 37, y: 8, w: 60 };
// v2.7.18: ตำแหน่งชุดข้อมูลร้าน (รูปแบบ กำหนดเอง) — x,y เป็น % ของจอ · s = ขนาด (เท่า)
const IDLE_POS = { logo: { x: 11, y: 3, s: 1 }, qr: { x: 11, y: 58.5, s: 1 }, ph: { x: 3, y: 85, s: 1 },
  // v2.7.18: ข้อความแต่ละบรรทัดย้าย/ปรับขนาดแยกกัน (x = กึ่งกลางบรรทัด)
  wel: { x: 17.5, y: 20, s: 1 }, sub: { x: 17.5, y: 45, s: 1 }, note: { x: 17.5, y: 50.5, s: 1 }, promo: { x: 17.5, y: 54.5, s: 1 } };
IDLE_POS.gr = { x: 67, y: .8, s: .75 };
// v2.7.26: จอรอ (ไม่มีวิดีโอ) จัดวางเองแยกชุด (c.posI) — ค่าเริ่มต้นใกล้เคียงแบบมาตรฐาน · มีหัวข้อใหญ่ (hd) และข้อความเทศกาล (gr)
const IDLE_POS_I = { logo: { x: 11, y: 2, s: 1.1 }, wel: { x: 18, y: 21.5, s: 1 }, sub: { x: 18, y: 62, s: 1 }, note: { x: 18, y: 69, s: 1 }, promo: { x: 18, y: 75, s: 1 }, hd: { x: 67, y: 22, s: 1 }, qr: { x: 82, y: 50, s: 1 }, ph: { x: 56, y: 82, s: 1 }, gr: { x: 62, y: 3, s: 1 } };
const idlePosDef = (k, I) => (I ? IDLE_POS_I : IDLE_POS)[k] || (/^ln\d+$/.test(k) ? { x: I ? 18 : 17.5, y: (I ? 33 : 31) + 4.5 * +k.slice(2), s: 1 } : { x: 10, y: 10, s: 1 });
const idlePos = (c, keys, I) => { const P = (c && (I ? c.posI : c.pos)) || {}, o = {}; [...new Set([...Object.keys(I ? IDLE_POS_I : IDLE_POS), ...(keys || []), ...Object.keys(P)])].forEach(k => { const d = idlePosDef(k, I), v = P[k] || {}; o[k] = { x: Math.max(-5, Math.min(105, isFinite(+v.x) && v.x !== '' && v.x != null ? +v.x : d.x)), y: Math.max(-5, Math.min(98, isFinite(+v.y) && v.y != null && v.y !== '' ? +v.y : d.y)), s: Math.max(.3, Math.min(5, +v.s || d.s)) }; }); return o; };
const idleVBox = c => { const b = { ...IDLE_VBOX, ...((c && c.vbox) || {}) }; b.w = Math.max(15, Math.min(100, +b.w || 60)); b.x = Math.max(0, Math.min(100 - b.w, +b.x || 0)); b.y = Math.max(0, Math.min(95, +b.y || 0)); return b; };
// v2.7.16: วิดีโอหลายคลิปเล่นต่อกัน — { t:'f', id } = ไฟล์ที่อัปโหลด (เก็บในเครื่องจอลูกค้า เล่นได้แม้ไม่มีเน็ต) · { t:'yt', v } = YouTube (ต้องมีเน็ต) · { t:'url', v } = ลิงก์ .mp4
// v2.7.28: สวิตช์ปิดวิดีโอ (c.vidOff) — คลิปยังเก็บไว้ แต่ไม่เล่น · จอใช้ภาพนิ่ง/ภาพเคลื่อนไหวอย่างเดียว
const idleVidsOn = c => (c && c.vidOff ? [] : idleVids(c));
// เลือกภาพนิ่งตามธีม · ctx 'idle' = จอว่าง/จอรอ · 'vid' = พื้นหลังหน้าเล่นวิดีโอ (x.use: ว่าง = ทั้งสอง)
const idleStillPick = (c, th, ctx) => { const A = (c.slides || []).filter(x => x && x.id), L = A.filter(x => x.use !== (ctx === 'vid' ? 'idle' : 'vid')), P = L.length ? L : A; return P.find(x => x.th === th) || P.find(x => !x.th || x.th === 'all') || P[0]; };
function idleVids(c) {
  const L = Array.isArray(c && c.vids) ? c.vids.filter(x => x && (x.t === 'f' ? x.id : x.v)) : [];
  if (!L.length && c && c.yt) { const id = ytId(c.yt); if (id) L.push({ t: 'yt', v: id }); else if (/^https?:\/\/.+\.(mp4|webm)(\?.*)?$/i.test(String(c.yt).trim())) L.push({ t: 'url', v: String(c.yt).trim() }); }   // ค่าเดิม (ลิงก์เดียว)
  return L;
}
function ytId(u) {
  u = String(u || '').trim(); if (!u) return '';
  const m = u.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/); return m ? m[1] : (/^[\w-]{11}$/.test(u) ? u : '');
}
function idleVideoHTML(u) {
  const id = ytId(u);
  if (id) return `<iframe class="iv" src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&controls=0&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen frameborder="0"></iframe>`;
  if (/^https?:\/\/.+\.(mp4|webm)(\?.*)?$/i.test(String(u || '').trim())) return `<video class="iv" src="${esc(u)}" autoplay muted loop playsinline></video>`;
  return '';
}
/* ---------- v2.7.26: ธีมเทศกาล (ภาพเคลื่อนไหวพื้นหลังหน้าจอว่าง + หน้าเล่นวิดีโอ) ----------
   ปกติ · เรียบ · ชนบท · คริสต์มาส · ปีใหม่ · สงกรานต์ · อัตโนมัติตามวันที่ (เวลาไทย)
   วาดด้วย SVG + CSS transform/opacity ล้วน (เบา ใช้การ์ดจอ) · ทำงานบนเครื่องจอลูกค้าเท่านั้น */
const IDLE_THEME_LIST = [['auto', '🗓️', 'อัตโนมัติตามวันที่'], ['normal', '📅', 'วันปกติ'], ['country', '🌾', 'ชนบท'], ['xmas', '🎄', 'คริสต์มาส'], ['newyear', '🎆', 'ปีใหม่'], ['songkran', '💦', 'สงกรานต์']];
const bkkMD = (d = new Date()) => { const p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(d).forEach(x => p[x.type] = +x.value); return p; };
function idleTheme(c, d) {
  let t = (c && c.theme) || 'normal';
  if (t === 'clean') t = 'normal';   // v2.7.28: ตัดธีม "เรียบ" ออก → ใช้ปกติ
  if (t === 'auto') {
    const { month: m, day: dd } = bkkMD(d);
    t = m === 12 && dd <= 25 ? 'xmas' : (m === 12 && dd >= 26) || (m === 1 && dd <= 7) ? 'newyear' : m === 4 && dd <= 20 ? 'songkran' : (c.theme0 && c.theme0 !== 'clean' ? c.theme0 : 'normal');
  }
  return IDLE_THEMES[t] ? t : 'normal';
}
const IDLE_GREET = {
  xmas: () => 'Merry Christmas · สุขสันต์วันคริสต์มาส',
  newyear: () => { const { month: m, year: y } = bkkMD(); return 'สวัสดีปีใหม่ ' + ((m === 12 ? y + 1 : y) + 543); },
  songkran: () => 'สุขสันต์วันสงกรานต์'
};
// ข้อความเทศกาล: ธีมที่มีข้อความ + เจ้าของแก้ได้ (c.greets[ธีม]) · ปิดได้ (c.greetOn === false)
const idleGreet = (c, th) => { if (!IDLE_GREET[th] || (c && c.greetOn === false)) return ''; const g = c && c.greets && c.greets[th]; return String(g && g.trim() ? g : IDLE_GREET[th]()).slice(0, 60); };
// เอฟเฟกต์ที่เข้ากับธีม (ใช้เมื่อเลือก "ตามธีม")
const IDLE_THEME_FX = { normal: 'none', clean: 'none', country: 'leaves', xmas: 'snow', newyear: 'gold', songkran: 'water' };
const _bunt = (x0, y0, x1, y1, sag, cols, n, sz = 52) => {
  let h = `<path d="M${x0} ${y0} Q ${(x0 + x1) / 2} ${(y0 + y1) / 2 + sag} ${x1} ${y1}" fill="none" stroke="#7a5a3a" stroke-width="3"/>`;
  for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * (x0 + x1) / 2 + t * t * x1, y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * ((y0 + y1) / 2 + sag) + t * t * y1;
    h += `<path class="flag" style="animation-delay:${(i * .17).toFixed(2)}s;transform-origin:${x.toFixed(0)}px ${y.toFixed(0)}px" d="M${(x - sz / 2).toFixed(0)} ${y.toFixed(0)} h${sz} l${-sz / 2} ${sz * 1.15}z" fill="${cols[i % cols.length]}"/>`; }
  return h;
};
const _tree = (x, y, s, leaf = '#5FAE57', leaf2 = '#7CC46B') => `<g class="isway" style="transform-origin:${x}px ${y}px"><rect x="${x - 9 * s}" y="${y - 120 * s}" width="${18 * s}" height="${120 * s}" rx="${5 * s}" fill="#8A5A3B"/>
  <circle cx="${x - 55 * s}" cy="${y - 140 * s}" r="${58 * s}" fill="${leaf}"/><circle cx="${x + 50 * s}" cy="${y - 150 * s}" r="${62 * s}" fill="${leaf}"/><circle cx="${x}" cy="${y - 205 * s}" r="${70 * s}" fill="${leaf2}"/><circle cx="${x - 20 * s}" cy="${y - 150 * s}" r="${50 * s}" fill="${leaf2}" opacity=".8"/></g>`;
const IDLE_THEMES = {
  normal: {}, clean: {},
  country: {
    grass: '#86C35A',
    back: () => `<defs><linearGradient id="isky1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#DDF0FF"/><stop offset=".62" stop-color="#FFFDF6"/></linearGradient></defs>
      <rect width="1600" height="900" fill="url(#isky1)"/>
      <g transform="translate(1420 150)"><g class="ispin">${Array.from({ length: 12 }, (_, i) => `<rect x="-4" y="-118" width="8" height="38" rx="4" fill="#FFC93C" transform="rotate(${i * 30})"/>`).join('')}</g><circle r="62" fill="#FFD54F"/><circle r="48" fill="#FFE07A"/></g>
      ${[[120, 120, 1, 70], [700, 80, .8, 95], [1150, 200, .65, 80]].map(([x, y, k, d], i) => `<g class="icloud" style="animation-duration:${d}s;animation-delay:${-i * 23}s"><g transform="translate(${x} ${y}) scale(${k})"><ellipse cx="0" cy="0" rx="90" ry="34" fill="#fff"/><ellipse cx="-50" cy="8" rx="55" ry="26" fill="#fff"/><ellipse cx="45" cy="-14" rx="60" ry="36" fill="#fff"/></g></g>`).join('')}
      ${[0, 1, 2].map(i => `<g class="ibird" style="animation-delay:${-i * 7}s;animation-duration:${26 + i * 4}s"><path transform="translate(0 ${190 + i * 34}) scale(${1 - i * .15})" d="M0 0 q12 -12 24 0 q12 -12 24 0" fill="none" stroke="#4A5A6A" stroke-width="4" stroke-linecap="round"/></g>`).join('')}
      <path d="M-20 760 L180 560 L340 680 L520 520 L720 700 L900 590 L1080 700 L1280 540 L1460 690 L1640 600 L1640 800 L-20 800z" fill="#CFE8D2"/>
      <path d="M-20 790 L240 640 L460 750 L700 640 L960 760 L1200 650 L1420 760 L1640 680 L1640 800 L-20 800z" fill="#A9D8B1"/>
      <rect x="0" y="742" width="1600" height="60" fill="#BFE38A"/>${Array.from({ length: 40 }, (_, i) => `<path d="M${i * 41 + 8} 798 l6 -26 M${i * 41 + 20} 798 l-4 -22" stroke="#8FC25A" stroke-width="3"/>`).join('')}
      ${_tree(70, 805, .9)}${_tree(1545, 805, 1.05, '#4E9E4A', '#6DBA5C')}
      `,
    front: () => `<g fill="#C8A26B">${Array.from({ length: 12 }, (_, i) => `<rect x="${1160 + i * 38}" y="752" width="8" height="50" rx="2"/>`).join('')}<rect x="1150" y="764" width="450" height="6" rx="3"/><rect x="1150" y="784" width="450" height="6" rx="3"/></g>${[180, 300, 420, 1170, 1260, 1350].map((x, i) => `<g transform="translate(${x} 800)"><circle r="7" fill="${['#FF8FA3', '#FFD54F', '#fff'][i % 3]}"/><circle r="3" fill="#F4A21C"/></g>`).join('')}`
  },
  xmas: {
    grass: '#FFFFFF',
    back: () => `<rect width="1600" height="900" fill="#FFF8F1"/>
      <path d="M-50 900 C 80 560 260 470 420 590 C 520 670 470 900 470 900z" fill="#EAF2F8"/><path d="M1650 900 C 1560 560 1400 430 1240 510 C 1110 590 1180 900 1180 900z" fill="#EAF2F8"/>
      ${[1110, 1200, 1500, 1580, 20, 120].map((x, i) => `<path d="M${x} 805 l${-48 + i % 2 * 10} 0 l${48 - i % 2 * 10} ${-150 - i % 3 * 30} l${48 - i % 2 * 10} ${150 + i % 3 * 30}z" fill="#D5E9DA"/>`).join('')}
      <g transform="translate(0 0)"><path d="M-10 26 Q 200 70 400 26 T 800 26 T 1200 26 T 1610 26" fill="none" stroke="#2E7D32" stroke-width="18" stroke-linecap="round"/><path d="M-10 26 Q 200 70 400 26 T 800 26 T 1200 26 T 1610 26" fill="none" stroke="#43A047" stroke-width="8" stroke-dasharray="6 14"/>
      ${Array.from({ length: 13 }, (_, i) => { const x = 60 + i * 125, y = 30 + Math.abs(Math.sin((x / 400) * Math.PI)) * 18, col = ['#D32F2F', '#F9A825', '#1E88E5', '#C62828'][i % 4]; return `<g class="iswing" style="transform-origin:${x}px ${y}px;animation-delay:${-i * .4}s"><line x1="${x}" y1="${y}" x2="${x}" y2="${y + 30}" stroke="#B0892F" stroke-width="2"/><rect x="${x - 6}" y="${y + 26}" width="12" height="8" rx="2" fill="#C9A227"/><circle cx="${x}" cy="${y + 50}" r="${15 + i % 2 * 4}" fill="${col}"/><circle cx="${x - 5}" cy="${y + 44}" r="4" fill="#fff" opacity=".7"/></g>`; }).join('')}</g>
      <g class="isleigh"><g class="bob2"><g transform="translate(0 150) scale(.85)">
        ${[0, 1].map(k => `<g transform="translate(${k * 110} ${k * -8})"><ellipse cx="0" cy="0" rx="46" ry="18" fill="#9C6B43"/><circle cx="-44" cy="-22" r="14" fill="#9C6B43"/><path d="M-50 -34 l-10 -22 M-50 -34 l4 -24 M-58 -48 l-12 0 M-46 -50 l10 -6" stroke="#7A4E2D" stroke-width="5" stroke-linecap="round"/><circle cx="-56" cy="-22" r="5" fill="${k ? '#7A4E2D' : '#E53935'}"/><path d="M-30 14 l-16 26 M-10 16 l-6 28 M20 14 l12 26 M34 12 l20 22" stroke="#7A4E2D" stroke-width="7" stroke-linecap="round"/></g>`).join('')}
        <path d="M150 -10 Q 210 6 250 -2" stroke="#C9A227" stroke-width="4" fill="none"/>
        <path d="M240 -30 h120 q30 0 30 30 q0 34 -40 34 h-100 q-14 0 -18 -12z" fill="#D32F2F"/><path d="M226 44 h170 q24 0 24 -18" stroke="#F9A825" stroke-width="7" fill="none" stroke-linecap="round"/>
        <rect x="330" y="-62" width="56" height="44" rx="8" fill="#43A047"/><rect x="352" y="-62" width="10" height="44" fill="#F9A825"/>
        <circle cx="292" cy="-46" r="30" fill="#E53935"/><circle cx="292" cy="-84" r="18" fill="#F6C9A6"/><path d="M276 -76 q16 30 32 0 q0 22 -16 26 q-16 -4 -16 -26z" fill="#fff"/><path d="M274 -94 q20 -30 40 0z" fill="#E53935"/><circle cx="318" cy="-100" r="7" fill="#fff"/><rect x="272" y="-98" width="42" height="8" rx="4" fill="#fff"/>
      </g></g></g>
`,
    front: () => `<g transform="translate(1290 805)">
        <rect x="-14" y="-60" width="28" height="60" fill="#7A4E2D"/>
        <path d="M0 -360 L110 -190 L-110 -190z" fill="#2E8B57"/><path d="M0 -290 L140 -100 L-140 -100z" fill="#2A7F4F"/><path d="M0 -210 L170 -50 L-170 -50z" fill="#237447"/>
        <path d="M-80 -150 Q 0 -115 90 -160 M-120 -85 Q 0 -45 130 -95" stroke="#F9C846" stroke-width="5" fill="none"/>
        ${[[-40, -240], [40, -215], [-70, -170], [60, -150], [-100, -110], [100, -80], [-20, -130], [10, -70], [-130, -62], [130, -60], [30, -270], [-10, -300]].map(([x, y], i) => `<circle class="itw" style="animation-delay:${(i * .37 % 2).toFixed(2)}s" cx="${x}" cy="${y}" r="8" fill="${['#FF5252', '#FFD740', '#40C4FF', '#FF80AB'][i % 4]}"/>`).join('')}
        <path class="iglow" style="transform-origin:0px -372px" d="M0 -402 l9 20 22 2 -17 14 6 22 -20 -12 -20 12 6 -22 -17 -14 22 -2z" fill="#FFD740"/>
        ${[[-150, '#D32F2F', '#FFD740'], [-95, '#1E88E5', '#fff'], [100, '#43A047', '#D32F2F'], [150, '#F9A825', '#D32F2F']].map(([x, a, b], i) => `<g transform="translate(${x} ${-38 - i % 2 * 6})"><rect x="-26" y="0" width="52" height="${38 + i % 2 * 6}" rx="4" fill="${a}"/><rect x="-5" y="0" width="10" height="${38 + i % 2 * 6}" fill="${b}"/><path d="M0 0 q-16 -18 -22 -4 q8 6 22 4 q14 2 22 -4 q-6 -14 -22 4" fill="${b}"/></g>`).join('')}
      </g><g fill="#fff"><rect x="626" y="511" width="278" height="12" rx="6"/><path d="M598 620 h334 v10 q-14 10 -28 0 q-14 10 -28 0 q-14 10 -28 0 q-14 10 -28 0 q-14 10 -28 0 q-14 10 -28 0 q-14 10 -28 0 q-14 10 -28 0 q-14 10 -28 0 q-14 10 -28 0 q-14 10 -28 0 q-14 10 -28 0 v-10z"/>
      <path d="M466 752 L530 708 L594 752 L586 756 L530 718 L474 756z"/><path d="M976 752 L1055 706 L1134 752 L1126 757 L1055 716 L984 757z"/>
      <ellipse cx="260" cy="806" rx="140" ry="14"/><ellipse cx="1400" cy="806" rx="180" ry="14"/></g>`
  },
  newyear: {
    back: (h) => `<rect width="1600" height="900" fill="#FFF8EC"/>
      <path d="M-50 900 C 80 520 260 420 420 560 C 520 650 470 900 470 900z" fill="#FCE8D2"/><path d="M1650 900 C 1560 520 1400 380 1240 470 C 1110 560 1180 900 1180 900z" fill="#FCE8D2"/>
      ${_bunt(-10, 8, 560, 30, 70, ['#D32F2F', '#F2B705', '#fff3d6'], 9)}${_bunt(1040, 30, 1610, 8, 70, ['#F2B705', '#D32F2F', '#fff3d6'], 9)}
      ${h.fw(650, 140, 130, '#E6A817', 0) + h.fw(1000, 120, 95, '#D32F2F', 1.1) + h.fw(1250, 260, 110, '#F2B705', 2) + h.fw(830, 330, 70, '#E57373', .5) + h.fw(1450, 160, 70, '#E6A817', 1.6) + h.fw(600, 420, 60, '#F2B705', 2.6)}
      ${[[1470, 330, '#D32F2F'], [1530, 300, '#F2B705'], [1500, 380, '#fff']].map(([x, y, c], i) => `<g class="ibal" style="animation-delay:${-i * .7}s;transform-origin:${x}px ${y}px"><path d="M${x} ${y + 62} q-10 60 8 140" stroke="#B08A3E" stroke-width="2" fill="none"/><ellipse cx="${x}" cy="${y}" rx="44" ry="56" fill="${c}" stroke="${c === '#fff' ? '#E6C77A' : 'none'}" stroke-width="3"/><path d="M${x - 6} ${y + 56} h12 l-6 8z" fill="${c === '#fff' ? '#E6C77A' : c}"/><ellipse cx="${x - 15}" cy="${y - 20}" rx="9" ry="15" fill="#fff" opacity=".45"/></g>`).join('')}
      ${[[720, '#D32F2F', 17], [1160, '#F2B705', 21], [930, '#fff', 25], [1560, '#D32F2F', 19]].map(([x, c, d], i) => `<g class="ifloat" style="animation-duration:${d}s;animation-delay:${-i * 5.3}s"><path d="M${x} 1010 q-8 40 6 90" stroke="#B08A3E" stroke-width="2" fill="none"/><ellipse cx="${x}" cy="960" rx="30" ry="38" fill="${c}" stroke="${c === '#fff' ? '#E6C77A' : 'none'}" stroke-width="3"/></g>`).join('')}
      <path d="M1600 120 q-60 30 -40 80 q20 50 -30 90" stroke="#F2B705" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M0 130 q60 30 40 80 q-20 50 30 90" stroke="#D32F2F" stroke-width="7" fill="none" stroke-linecap="round"/>`,
    front: () => ''
  },
  songkran: {
    grass: '#7EC850',
    back: () => `<defs><linearGradient id="isky2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D4EFFF"/><stop offset=".65" stop-color="#FFFDF6"/></linearGradient></defs>
      <rect width="1600" height="900" fill="url(#isky2)"/>
      ${[[200, 140, 1, 80], [980, 110, .8, 100]].map(([x, y, k, d], i) => `<g class="icloud" style="animation-duration:${d}s;animation-delay:${-i * 37}s"><g transform="translate(${x} ${y}) scale(${k})"><ellipse rx="90" ry="32" fill="#fff"/><ellipse cx="-48" cy="8" rx="52" ry="24" fill="#fff"/><ellipse cx="44" cy="-12" rx="58" ry="34" fill="#fff"/></g></g>`).join('')}
      <g transform="translate(1440 805)"><path d="M-12 -262 L0 -385 L12 -262z" fill="#E0B23C"/><rect x="-22" y="-276" width="44" height="12" rx="5" fill="#D4A72C"/><path d="M-72 -118 Q -72 -232 0 -272 Q 72 -232 72 -118z" fill="#E9C24F"/><rect x="-70" y="-120" width="140" height="20" fill="#D4A72C"/><rect x="-85" y="-100" width="170" height="100" fill="#F5E7C4"/><rect x="-20" y="-70" width="40" height="70" rx="20" fill="#C0392B" opacity=".75"/></g>
      <g transform="translate(1230 805)"><rect x="-120" y="-120" width="240" height="120" fill="#FBF3E2"/><path d="M-160 -120 L0 -230 L160 -120z" fill="#C0392B"/><path d="M-130 -165 L0 -265 L130 -165z" fill="#E67E22"/><path d="M-160 -120 L0 -230 L160 -120" stroke="#E0B23C" stroke-width="8" fill="none"/><path d="M0 -265 q8 -30 22 -34" stroke="#E0B23C" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M-160 -120 q-14 -26 -30 -30 M160 -120 q14 -26 30 -30" stroke="#E0B23C" stroke-width="8" fill="none" stroke-linecap="round"/>${[-80, -27, 27, 80].map(x => `<rect x="${x - 10}" y="-110" width="20" height="110" fill="#E8D4A8"/>`).join('')}</g>
      ${_bunt(560, 14, 1610, 20, 90, ['#E53935', '#FDD835', '#43A047', '#1E88E5', '#EC407A', '#FB8C00'], 14, 46)}
      ${[[-10, 0], [1610, 0]].map(([x, y], j) => `<g>${Array.from({ length: 7 }, (_, i) => `<circle cx="${x + (j ? -1 : 1) * (20 + i * 26)}" cy="${y + 20 + (i % 2) * 14}" r="${34 - i % 3 * 6}" fill="${['#4CAF50', '#66BB6A', '#388E3C'][i % 3]}"/>`).join('')}
        ${Array.from({ length: 5 }, (_, i) => { const cx = x + (j ? -1 : 1) * (40 + i * 34); return `<g class="iswing" style="transform-origin:${cx}px 40px;animation-delay:${-i * .5}s">${Array.from({ length: 6 }, (_, k) => `<circle cx="${cx + (k % 2 ? 5 : -5)}" cy="${48 + k * 13}" r="${9 - k}" fill="#FDD835"/>`).join('')}</g>`; }).join('')}</g>`).join('')}
      ${[[180, 1], [1420, -1]].map(([x, d], j) => `<g class="iswing" style="transform-origin:${x}px 30px;animation-delay:${-j * .9}s"><path d="M${x - 40} 30 q40 110 80 0" fill="none" stroke="#fff" stroke-width="16" stroke-dasharray="1 18" stroke-linecap="round"/><path d="M${x - 40} 30 q40 110 80 0" fill="none" stroke="#F8F3E8" stroke-width="5"/><circle cx="${x}" cy="112" r="11" fill="#E53935"/><path d="M${x - 6} 120 l-4 34 M${x} 122 v36 M${x + 6} 120 l4 34" stroke="#E53935" stroke-width="4"/></g>`).join('')}`,
    front: () => ''
  }
};

/* ---------- v2.7.26: เอฟเฟกต์บนจอลูกค้า (หิมะ · กระดาษสี · หยดน้ำ · ใบไม้) ----------
   ตอนจอว่าง: ลอยทับภาพ · ตอนคิดเงิน: อยู่ "ด้านหลัง" รายการสินค้า (ตัวหนังสือทับเอฟเฟกต์เสมอ อ่านชัด) และจำนวนน้อยลง
   CSS transform ล้วน (ไม่วาดใหม่ทุกเฟรม) · เครื่องขายไม่มีงานเพิ่ม */
const FX_LIST = [['theme', '✨', 'ตามธีม'], ['none', '🚫', 'ไม่มี'], ['snow', '❄️', 'หิมะ'], ['gold', '🎊', 'กระดาษสีทอง'], ['confetti', '🎉', 'กระดาษสี'], ['water', '💧', 'หยดน้ำ · มะลิ'], ['leaves', '🍃', 'ใบไม้ · ดอกไม้'], ['ribbon', '🎀', 'ริบบิ้นโปรย']];
const FX_DEF = { t: 'theme', idle: true, sale: true, n: 1 };
const fxCfg = c => ({ ...FX_DEF, ...((c && c.fxs) || {}) });
const fxType = c => { const f = fxCfg(c); const t = f.t === 'theme' ? IDLE_THEME_FX[idleTheme(c)] : f.t; return FX_LIST.some(x => x[0] === t) ? t : 'none'; };
const _svgU = s => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
const FX_IMG = {
  flake: _svgU('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-12 -12 24 24"><g stroke="#fff" stroke-width="2" stroke-linecap="round">' + [0, 60, 120].map(a => `<g transform="rotate(${a})"><path d="M0-10V10M0-6l-3-3M0-6l3-3M0 6l-3 3M0 6l3 3"/></g>`).join('') + '</g></svg>'),
  flakeL: _svgU('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-12 -12 24 24"><g stroke="#A9C8E3" stroke-width="2" stroke-linecap="round">' + [0, 60, 120].map(a => `<g transform="rotate(${a})"><path d="M0-10V10M0-6l-3-3M0-6l3-3M0 6l-3 3M0 6l3 3"/></g>`).join('') + '</g></svg>'),
  drop: _svgU('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 28"><path d="M10 1C10 1 2 12 2 18a8 8 0 0 0 16 0C18 12 10 1 10 1z" fill="#4FC3F7" fill-opacity=".75" stroke="#0288D1" stroke-opacity=".35"/><ellipse cx="7" cy="17" rx="2.2" ry="4" fill="#fff" fill-opacity=".8"/></svg>'),
  jas: _svgU('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-12 -12 24 24">' + [0, 72, 144, 216, 288].map(a => `<ellipse rx="3.6" ry="7" cy="-5" fill="#fff" stroke="#E0E0E0" stroke-width=".6" transform="rotate(${a})"/>`).join('') + '<circle r="2.6" fill="#FDD835"/></svg>'),
  leaf: col => _svgU(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M3 21C3 9 11 3 21 3C21 13 15 21 3 21z" fill="${col}"/><path d="M4 20L18 6" stroke="#fff" stroke-opacity=".5" stroke-width="1.2"/></svg>`),
  petal: col => _svgU(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-12 -12 24 24">${[0, 72, 144, 216, 288].map(a => `<ellipse rx="4" ry="6.5" cy="-5" fill="${col}" transform="rotate(${a})"/>`).join('')}<circle r="2.4" fill="#fff8"/></svg>`)
};
const _fxR = (a, b) => a + Math.random() * (b - a);
function fxHTML(type, n, sale) {
  if (!type || type === 'none') return '';
  const base = { snow: 34, gold: 28, confetti: 28, water: 26, leaves: 18, ribbon: 22 }[type] || 24, cnt = Math.max(4, Math.round(base * (+n || 1) * (sale ? .6 : 1))), k = sale ? .9 : 1;
  let h = '';
  for (let i = 0; i < cnt; i++) {
    const x = ((i + _fxR(0, 1)) / cnt * 100).toFixed(1), dl = -_fxR(0, 14).toFixed(1);
    let sz, d, sw = _fxR(2.5, 5).toFixed(1), am = _fxR(6, 22).toFixed(0) + 'px', rt = '0deg', st = '';
    if (type === 'snow') { const fl = i % (sale ? 3 : 4) === 0; sz = (fl ? _fxR(16, 26) : _fxR(5, 12)) * k; d = _fxR(9, 16); rt = fl ? _fxR(90, 200).toFixed(0) + 'deg' : '0deg'; st = fl ? `background:${sale ? FX_IMG.flakeL : FX_IMG.flake} center/contain no-repeat` : (sale ? 'background:radial-gradient(circle,#B9D3EA 0 45%,#D6E6F4 60%,transparent 72%)' : 'background:radial-gradient(circle,#fff 0 45%,#ffffffaa 60%,transparent 72%);filter:drop-shadow(0 0 1.5px #7FA3C455)'); }
    else if (type === 'gold' || type === 'confetti') { sz = _fxR(9, 16) * k; d = _fxR(6, 11); rt = _fxR(360, 900).toFixed(0) + 'deg'; const cols = type === 'gold' ? ['#E6A817', '#F9D976', '#D32F2F', '#C9A227', '#FFF3C4'] : ['#E8432E', '#1FB35B', '#F4A21C', '#4E9BD6', '#E84393']; st = `background:${cols[i % cols.length]};height:calc(var(--sz) * .42);border-radius:2px`; am = _fxR(10, 30).toFixed(0) + 'px'; sw = _fxR(1.2, 2.6).toFixed(1); }
    else if (type === 'ribbon') { sz = _fxR(22, 38) * k; d = _fxR(7, 12); rt = _fxR(200, 520).toFixed(0) + 'deg'; am = _fxR(18, 40).toFixed(0) + 'px'; sw = _fxR(1.4, 2.6).toFixed(1); const cl = [['#E53935', '#FF8A80'], ['#F2B705', '#FFE082'], ['#1E88E5', '#90CAF9'], ['#43A047', '#A5D6A7'], ['#D81B60', '#F48FB1']][i % 5]; st = `width:calc(var(--sz) * .26);margin-left:calc(var(--sz) * -.13);border-radius:40% 40% 40% 40% / 12% 12% 12% 12%;background:linear-gradient(90deg,${cl[0]} 0 50%,${cl[1]} 50%);box-shadow:0 0 1px #0003`; }
    else if (type === 'water') { const j = i % 5 === 0; sz = (j ? _fxR(16, 22) : _fxR(9, 15)) * k; d = j ? _fxR(10, 15) : _fxR(4, 7); rt = j ? _fxR(120, 300).toFixed(0) + 'deg' : '0deg'; am = j ? '18px' : _fxR(2, 6).toFixed(0) + 'px'; st = `background:${j ? FX_IMG.jas : FX_IMG.drop} center/contain no-repeat`; }
    else { const p = i % 3 === 0; sz = (p ? _fxR(14, 20) : _fxR(16, 26)) * k; d = _fxR(10, 17); rt = _fxR(180, 540).toFixed(0) + 'deg'; am = _fxR(20, 45).toFixed(0) + 'px'; st = `background:${p ? FX_IMG.petal(['#F8BBD0', '#FFE082', '#fff'][i % 3]) : FX_IMG.leaf(['#7CB342', '#9CCC65', '#558B2F', '#FBC02D'][i % 4])} center/contain no-repeat`; }
    h += `<i style="--x:${x}%;--d:${d.toFixed(1)}s;--dl:${dl}s"><b style="--sz:${sz.toFixed(1)}px;--sw:${sw}s;--am:${am};--rt:${rt};${st}"></b></i>`;
  }
  return h;
}
// host = กล่องที่จะใส่เอฟเฟกต์ (จอลูกค้า .dsp หรือกล่องตัวอย่าง) · mode: idle | sale | off
const DispFx = {
  apply(host, c, mode) {
    if (!host) return;
    const f = fxCfg(c), t = mode === 'off' || (mode === 'sale' && !f.sale) || (mode === 'idle' && !f.idle) ? 'none' : fxType(c);
    const key = t + '|' + f.n + '|' + (mode === 'sale' ? 's' : 'i');
    let el = host.querySelector(':scope > .dfx');
    host.classList.toggle('fxb', t !== 'none' && mode === 'sale');
    if (t === 'none') { if (el) el.remove(); return; }
    if (el && el.dataset.fxk === key) return;
    if (!el) { el = document.createElement('div'); el.className = 'dfx'; el.setAttribute('aria-hidden', 'true'); host.prepend(el); }
    el.dataset.fxk = key; el.classList.toggle('behind', mode === 'sale'); el.innerHTML = fxHTML(t, f.n, mode === 'sale');
  }
};

/* ---------- v2.7.28: ชุมชน (บ้านหลายหลัง ต้นไม้ ผู้คน) ใช้ทุกธีม · แต่งตัว/ของถือเปลี่ยนตามเทศกาล ---------- */
const _snowCap = (pts) => `<path d="${pts}" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`;
// บ้านไม้ใต้ถุนสูงแบบไทย (จุดอ้างอิง = กลางพื้นดิน)
const _hThai = (x, y, s, o = {}) => `<g transform="translate(${x} ${y}) scale(${s})">
  ${[-60, -20, 20, 60].map(px => `<rect x="${px - 4}" y="-42" width="8" height="42" fill="#7A4E2D"/>`).join('')}
  <rect x="-80" y="-48" width="160" height="10" fill="#8A5A3B"/><rect x="-70" y="-112" width="140" height="66" fill="${o.wall || '#C98E5A'}"/>
  ${Array.from({ length: 6 }, (_, i) => `<path d="M-70 ${-102 + i * 11}h140" stroke="#00000018" stroke-width="2"/>`).join('')}
  <rect x="-48" y="-96" width="26" height="24" fill="#5B3A22"/><rect x="22" y="-96" width="26" height="24" fill="#5B3A22"/><path d="M-35 -96v24M35 -96v24" stroke="#C98E5A" stroke-width="3"/>
  <path d="M-92 -110 L0 -178 L92 -110z" fill="${o.roof || '#8B4A2B'}"/><path d="M-92 -110 L0 -178 L92 -110" fill="none" stroke="#5B2E18" stroke-width="5"/><path d="M-8 -172 l-10 -20 M8 -172 l10 -20" stroke="#5B2E18" stroke-width="6" stroke-linecap="round"/>
  ${o.snow ? _snowCap('M-90 -112 L0 -176 L90 -112') : ''}${o.lights ? Array.from({ length: 9 }, (_, i) => `<circle class="itw" style="animation-delay:${(i * .3) % 1.6}s" cx="${-80 + i * 20}" cy="${-108 + Math.abs(i - 4) * -0}" r="4.5" fill="${['#FF5252', '#FFD740', '#40C4FF'][i % 3]}"/>`).join('') : ''}</g>`;
// บ้านปูนชั้นเดียว/สองชั้น
const _hHome = (x, y, s, o = {}) => { const h2 = o.two ? 70 : 0; return `<g transform="translate(${x} ${y}) scale(${s})">
  <rect x="-70" y="${-90 - h2}" width="140" height="${90 + h2}" fill="${o.wall || '#F3E9DC'}"/>
  <path d="M-86 ${-88 - h2} L0 ${-150 - h2} L86 ${-88 - h2}z" fill="${o.roof || '#3D5A80'}"/>${o.snow ? _snowCap(`M-84 ${-90 - h2} L0 ${-148 - h2} L84 ${-90 - h2}`) : ''}
  <rect x="-16" y="-58" width="32" height="58" rx="3" fill="#A0522D"/><circle cx="9" cy="-28" r="2.5" fill="#F4D35E"/>
  <rect x="-58" y="-70" width="32" height="28" fill="#9ED8EE" stroke="#fff" stroke-width="4"/><rect x="26" y="-70" width="32" height="28" fill="#9ED8EE" stroke="#fff" stroke-width="4"/>
  ${o.two ? `<rect x="-58" y="${-70 - h2}" width="32" height="28" fill="#9ED8EE" stroke="#fff" stroke-width="4"/><rect x="26" y="${-70 - h2}" width="32" height="28" fill="#9ED8EE" stroke="#fff" stroke-width="4"/><rect x="-74" y="-94" width="148" height="8" fill="#00000014"/>` : ''}
  ${o.lights ? Array.from({ length: 8 }, (_, i) => `<circle class="itw" style="animation-delay:${(i * .35) % 1.6}s" cx="${-70 + i * 20}" cy="${-86 - h2}" r="4.5" fill="${['#FF5252', '#FFD740', '#40C4FF', '#69F0AE'][i % 4]}"/>`).join('') : ''}</g>`; };
const _palm = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0 Q-8 -80 6 -170" stroke="#8D6E4C" stroke-width="12" fill="none" stroke-linecap="round"/><g class="isway" style="transform-origin:${x + 6 * s}px ${y - 170 * s}px">${[-150, -110, -60, -20, 20, 70].map(a => `<path d="M6 -170 q${Math.cos(a * Math.PI / 180) * 50} ${Math.sin(a * Math.PI / 180) * 50 - 15} ${Math.cos(a * Math.PI / 180) * 95} ${Math.sin(a * Math.PI / 180) * 95 + 25}" stroke="#3E9B4F" stroke-width="13" fill="none" stroke-linecap="round"/>`).join('')}<circle cx="0" cy="-160" r="7" fill="#8D6E4C"/><circle cx="12" cy="-158" r="7" fill="#8D6E4C"/></g></g>`;
const _bush = (x, y, s, c1 = '#6DBA5C', c2 = '#8BCB6A') => `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="-22" cy="-16" r="22" fill="${c1}"/><circle cx="16" cy="-18" r="24" fill="${c1}"/><circle cx="-2" cy="-30" r="22" fill="${c2}"/></g>`;
// คน (จุดอ้างอิง = เท้า) · o: s ขนาด, kid, flip, skin, shirt, pants, skirt, hair, long(ผมยาว), old(ผมขาว), hat: santa|straw|party|helmet, prop: bag|gift|basket|gun|bowl|balloon|veg, wave, dots(เสื้อลายดอก)
function _person(x, y, o = {}) {
  const k = (o.s || 1) * (o.kid ? .7 : 1), f = o.flip ? -1 : 1, sk = o.skin || '#F2C9A0', sh = o.shirt || '#4E9BD6', pa = o.pants || '#36435E', hr = o.old ? '#E6E6E6' : (o.hair || '#2B2420');
  const arm = (d, cls) => `<path ${cls ? `class="${cls}"` : ''} d="${d}" stroke="${sh}" stroke-width="11" fill="none" stroke-linecap="round" ${cls ? 'style="transform-box:fill-box;transform-origin:0% 100%"' : ''}/>`;
  const hand = (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="6" fill="${sk}"/>`;
  const hats = {
    santa: `<path d="M-19 -124 Q-6 -156 24 -140 L34 -128 Q12 -138 16 -124z" fill="#D32F2F"/><circle cx="34" cy="-127" r="6" fill="#fff"/><rect x="-21" y="-128" width="40" height="9" rx="4.5" fill="#fff"/>`,
    straw: `<ellipse cx="0" cy="-126" rx="30" ry="7" fill="#E2B866"/><path d="M-15 -126 Q-14 -148 0 -148 Q14 -148 15 -126z" fill="#D9A84E"/><path d="M-15 -130h30" stroke="#B5462E" stroke-width="4"/>`,
    party: `<path d="M-10 -128 L2 -162 L14 -128z" fill="#F2B705"/><path d="M-6 -138 L10 -136 M-2 -148 L8 -147" stroke="#D32F2F" stroke-width="3"/><circle cx="2" cy="-163" r="4" fill="#D32F2F"/>`,
    flower: `<circle cx="-12" cy="-128" r="6" fill="#fff"/><circle cx="-12" cy="-128" r="2.5" fill="#FDD835"/>`
  };
  const props = {
    bag: `<rect x="22" y="-66" width="26" height="30" rx="3" fill="#fff" stroke="#ddd"/><path d="M27 -66 q8 -12 16 0" stroke="#C8102E" stroke-width="3" fill="none"/><image href="${o.logo || 'logo.png'}" x="24" y="-62" width="22" height="22" preserveAspectRatio="xMidYMid meet"/>`,
    gift: `<rect x="20" y="-72" width="30" height="26" rx="3" fill="#43A047"/><rect x="32" y="-72" width="6" height="26" fill="#FDD835"/><path d="M35 -72 q-10 -10 -12 -2 q6 3 12 2 q8 1 12 -2 q-2 -8 -12 2" fill="#FDD835"/>`,
    basket: `<path d="M18 -62 h36 l-5 24 h-26z" fill="#C8A26B"/><circle cx="26" cy="-64" r="8" fill="#7CB342"/><circle cx="38" cy="-67" r="9" fill="#8BC34A"/><circle cx="48" cy="-63" r="7" fill="#E53935"/>`,
    gun: `<rect x="22" y="-74" width="36" height="12" rx="5" fill="#FDD835"/><rect x="50" y="-71" width="16" height="6" rx="3" fill="#1E88E5"/><rect x="28" y="-64" width="8" height="14" rx="2" fill="#1E88E5"/><path class="isplash" d="M68 -68 q30 -14 60 6" stroke="#4FC3F7" stroke-width="5" fill="none" stroke-linecap="round"/>`,
    bowl: `<path d="M16 -70 h36 q-3 18 -18 18 q-15 0 -18 -18z" fill="#CFD8DC" stroke="#90A4AE" stroke-width="2"/><path d="M18 -70 h32" stroke="#ECEFF1" stroke-width="3"/>`,
    balloon: `<path d="M32 -70 q6 -40 -2 -78" stroke="#999" stroke-width="2" fill="none"/><g class="ibal" style="transform-box:fill-box;transform-origin:50% 100%"><ellipse cx="30" cy="-168" rx="17" ry="21" fill="${o.bc || '#D32F2F'}"/><ellipse cx="24" cy="-176" rx="4" ry="7" fill="#fff" opacity=".45"/></g>`
  };
  const wave = o.wave, hasProp = o.prop && props[o.prop];
  return `<g transform="translate(${x} ${y}) scale(${f * k} ${k})">
    <ellipse cx="0" cy="2" rx="24" ry="5" fill="#0002"/>
    ${o.skirt ? `<path d="M-19 -50 L-23 -10 H23 L19 -50z" fill="${pa}"/><path d="M-9 -10V0M9 -10V0" stroke="${sk}" stroke-width="8" stroke-linecap="round"/>` : `<path d="M-9 -2V-50M9 -2V-50" stroke="${pa}" stroke-width="13" stroke-linecap="round"/>`}
    <ellipse cx="-10" cy="0" rx="9" ry="5" fill="#333"/><ellipse cx="11" cy="0" rx="9" ry="5" fill="#333"/>
    ${arm('M-16 -88 Q-27 -70 -22 -54')}${hand(-22, -52)}
    <path d="M-21 -46 Q-23 -96 0 -98 Q23 -96 21 -46z" fill="${sh}"/>${o.dots ? [[-10, -82], [8, -76], [-4, -62], [12, -58], [-12, -56], [6, -90]].map(([a, b], i) => `<circle cx="${a}" cy="${b}" r="3.5" fill="${['#fff', '#FDD835', '#F48FB1'][i % 3]}"/>`).join('') : ''}${o.scarf ? `<path d="M-14 -96 q14 8 28 0 v8 q-14 8 -28 0z" fill="#fff"/>` : ''}
    <rect x="-6" y="-104" width="12" height="9" fill="${sk}"/><circle cx="0" cy="-116" r="17" fill="${sk}"/>
    <path d="M-17 -116 Q-17 -136 0 -136 Q17 -136 17 -118 Q6 -128 -12 -122 Q-15 -118 -17 -112z" fill="${hr}"/>${o.long ? `<path d="M-17 -118 Q-22 -96 -14 -90 L-10 -112z" fill="${hr}"/>` : ''}
    <circle cx="6" cy="-115" r="2" fill="#333"/><circle cx="-4" cy="-115" r="2" fill="#333"/><path d="M-3 -107 Q2 -102 8 -107" stroke="#8D3B2B" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="11" cy="-109" r="3" fill="#F4A3A3" opacity=".6"/>
    ${o.hat && hats[o.hat] ? hats[o.hat] : ''}
    ${wave ? `<g class="iwave" style="transform-box:fill-box;transform-origin:0% 100%">${arm('M15 -88 Q28 -104 30 -126')}${hand(30, -129)}</g>` : `${arm(hasProp ? 'M15 -88 Q26 -78 30 -62' : 'M16 -88 Q27 -70 22 -54')}${hand(hasProp ? 31 : 22, hasProp ? -60 : -52)}`}
    ${hasProp ? props[o.prop] : ''}</g>`;
}
// ชุมชนตามธีม: บ้าน/ต้นไม้แถวหลัง (หลังร้าน) + ผู้คนแถวหน้า (บนทางเท้า)
function _village(th, logo) {
  if (th === 'clean') return { back: '', people: '' };
  const X = th === 'xmas', snow = X, lights = X || th === 'newyear';
  const roofs = { normal: ['#8B4A2B', '#3D5A80', '#B5462E', '#4E7F52'], country: ['#8B4A2B', '#6D4C41', '#A1887F', '#5D4037'], xmas: ['#8B4A2B', '#2E5E8C', '#B23A3A', '#2E7D32'], newyear: ['#B71C1C', '#8B4A2B', '#C9A227', '#3D5A80'], songkran: ['#C0392B', '#1E88E5', '#E67E22', '#8B4A2B'] }[th] || ['#8B4A2B', '#3D5A80', '#B5462E', '#4E7F52'];
  // ฝั่งขวาของสงกรานต์มีวัด → บ้านเลี่ยงตำแหน่งวัด
  const right = th === 'songkran' ? [] : [
    _hHome(1215, 790, .82, { roof: roofs[1], two: true, snow, lights }), _hThai(1395, 792, .78, { roof: roofs[0], snow, lights }), _hHome(1545, 794, .7, { roof: roofs[2], wall: '#FFF3E0', snow })];
  const back = `<g opacity=".97">
    ${th === 'country' ? '' : _palm(1120, 796, .75) + _palm(28, 800, .8)}
    ${_hThai(95, 794, .72, { roof: roofs[0], wall: '#D9A066', snow, lights })}${_hHome(262, 792, .62, { roof: roofs[3], snow })}
    ${right.join('')}
    ${_bush(395, 800, .9)}${_bush(1110, 802, .8, '#5FAE57', '#7CC46B')}${_bush(1470, 804, .75)}${_bush(180, 806, .7)}
  </g>`;
  // ผู้คน (ตำแหน่งเดียวกันทุกธีม เปลี่ยนชุด/ของถือตามเทศกาล)
  const P = {
    normal: [{ shirt: '#4E7FA8', old: 1, wave: 1 }, { shirt: '#C45A8B', skirt: 1, pants: '#7B4B8A', old: 1, long: 1, prop: 'bag' }, { kid: 1, shirt: '#F4A21C', wave: 1 }, { kid: 1, shirt: '#1FB35B', skirt: 1, pants: '#E84393', long: 1 }, { shirt: '#5B6EE1', prop: 'bag', flip: 1 }, { shirt: '#E8432E', skirt: 1, long: 1, wave: 1, flip: 1 }],
    country: [{ shirt: '#8D6E63', old: 1, hat: 'straw', wave: 1 }, { shirt: '#A1887F', skirt: 1, pants: '#6D4C41', old: 1, long: 1, prop: 'basket' }, { kid: 1, shirt: '#FBC02D', wave: 1 }, { kid: 1, shirt: '#81C784', skirt: 1, pants: '#AD1457', long: 1 }, { shirt: '#5D7FA3', hat: 'straw', prop: 'basket', flip: 1 }, { shirt: '#E57373', skirt: 1, long: 1, wave: 1, flip: 1 }],
    xmas: [{ shirt: '#C62828', old: 1, hat: 'santa', wave: 1, scarf: 1 }, { shirt: '#2E7D32', skirt: 1, pants: '#7B1FA2', old: 1, long: 1, prop: 'gift' }, { kid: 1, shirt: '#1E88E5', hat: 'santa', wave: 1 }, { kid: 1, shirt: '#D32F2F', skirt: 1, pants: '#C62828', long: 1, prop: 'gift' }, { shirt: '#455A64', prop: 'bag', flip: 1, scarf: 1, hat: 'santa' }, { shirt: '#AD1457', skirt: 1, long: 1, wave: 1, flip: 1, scarf: 1 }],
    newyear: [{ shirt: '#B71C1C', old: 1, wave: 1 }, { shirt: '#C9A227', skirt: 1, pants: '#8B1A1A', old: 1, long: 1, prop: 'gift' }, { kid: 1, shirt: '#F2B705', hat: 'party', prop: 'balloon', bc: '#D32F2F' }, { kid: 1, shirt: '#E53935', skirt: 1, pants: '#C2185B', long: 1, hat: 'party', prop: 'balloon', bc: '#F2B705' }, { shirt: '#3D5A80', prop: 'bag', flip: 1 }, { shirt: '#D32F2F', skirt: 1, long: 1, wave: 1, flip: 1 }],
    songkran: [{ shirt: '#1E88E5', dots: 1, old: 1, prop: 'bowl' }, { shirt: '#EC407A', dots: 1, skirt: 1, pants: '#6A1B9A', old: 1, long: 1, hat: 'flower', wave: 1 }, { kid: 1, shirt: '#FDD835', dots: 1, prop: 'gun' }, { kid: 1, shirt: '#26A69A', dots: 1, skirt: 1, pants: '#E91E63', long: 1, hat: 'flower', prop: 'bowl' }, { shirt: '#FB8C00', dots: 1, prop: 'gun', flip: 1 }, { shirt: '#AB47BC', dots: 1, skirt: 1, long: 1, wave: 1, flip: 1, hat: 'flower' }]
  }[th] || [];
  const POS = [[985, 804, 1.05], [1040, 804, .98], [1110, 806, 1], [1160, 806, .95], [1430, 805, 1.05], [1490, 805, 1]];
  const sk = ['#F2C9A0', '#E8B48A', '#F5D0B0', '#D9A07A', '#F0C29A', '#E6B08C'];
  const people = P.map((o, i) => _person(POS[i][0], POS[i][1], { s: POS[i][2], skin: sk[i], logo, ...o })).join('');
  return { back, people };
}

function idleScene(s, preview, opt = {}) {
  const c = { ...IDLE_DEF, ...(s.idle || {}) }, th = idleTheme(c), T = IDLE_THEMES[th], fest = th !== 'clean';
  if (opt.novid) { c.vids = []; c.yt = ''; }   // v2.7.26: จอรอเล่นวิดีโอ = แสดงแบบไม่มีวิดีโอ (จัดวางแยกได้)
  const greet = idleGreet(c, th), VIL = _village(th, esc(s.brandC || 'logo.png'));
  IdleFont.ensure(c);
  const fw = (x, y, r, col, d) => `<g class="fw" style="transform-origin:${x}px ${y}px;animation-delay:${d}s">${Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, r1 = r * .35, r2 = r; return `<line x1="${x + Math.cos(a) * r1}" y1="${y + Math.sin(a) * r1}" x2="${x + Math.cos(a) * r2}" y2="${y + Math.sin(a) * r2}" stroke="${col}" stroke-width="5" stroke-linecap="round"/>`; }).join('')}<circle cx="${x}" cy="${y}" r="${r * .16}" fill="none" stroke="${col}" stroke-width="5"/></g>`;
  const fx = (on) => on ? `<svg class="ibg fxo" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${[[220, 160, 110, '#F2735E', 0], [1380, 180, 90, '#A98BC9', 1.1], [820, 120, 70, '#F4A21C', 2], [1250, 700, 80, '#1FB35B', .6], [300, 720, 70, '#E84393', 1.7]].map(a => fw(...a)).join('')}</svg><div class="iconf">${Array.from({ length: 22 }, (_, i) => `<i style="left:${(i * 31 + 5) % 100}%;background:${['#E8432E', '#1FB35B', '#F4A21C', '#4E9BD6', '#E84393'][i % 5]};animation-delay:${-(i * 1.07) % 9}s;animation-duration:${6 + (i % 6)}s"></i>`).join('')}</div><div class="isparkle">${Array.from({ length: 10 }, (_, i) => `<b style="left:${(i * 47 + 9) % 96}%;top:${(i * 29 + 7) % 90}%;animation-delay:${i * .37}s">✦</b>`).join('')}</div>` : '';
  if (c.vidOff) { c.vids = []; c.yt = ''; }
  // v2.7.29: ตัดหน้าจอภาพเคลื่อนไหว (อินโฟกราฟิก) ออกทั้งหมด — จอว่าง = ภาพนิ่ง · หน้าเล่นวิดีโอ = ภาพนิ่งเป็นพื้นหลัง/วิดีโอเต็มจอ · เหลือเอฟเฟกต์เทศกาลซ้อนด้านบน
  if (c.style !== 'off') c.style = 'still'; c.vbg = 'still';
  const hasV = !opt.novid && idleVids(c).length > 0;
  // v2.7.28: หน้าเล่นวิดีโอแบบ "ภาพนิ่งเป็นพื้นหลัง" — ภาพเต็มจอ + กรอบวิดีโอวางบนภาพ (ลากย้าย/ย่อขยายที่แท็บจัดวาง)
  const noImg = () => `<div class="inoimg"><img src="${esc(s.brandC || 'logo.png')}" alt="">${s.welcome ? `<div>${esc(s.welcome)}</div>` : ''}${preview ? '<small>ยังไม่มีภาพนิ่ง — กด ＋ เพิ่มภาพ</small>' : ''}</div>`;
  if (hasV && c.vbg === 'still') {   // วิดีโอเต็มจอ: กรอบวิดีโอถูกย้ายไปเต็มจอที่หน้าจอลูกค้า (ภาพนิ่งอยู่ด้านหลังเผื่อคลิปเล่นไม่ได้)
    const pk = idleStillPick(c, th, 'vid'), b = idleVBox(c), VL2 = idleVids(c), full = idleVLay(c) === 'full';
    return `<div class="idsc still vbgs${full ? ' vfull' : ''} th-${th}${preview ? ' pv' : ''}" data-still="${pk ? esc(pk.id) : ''}" data-fit="${c.sfit === 'cover' ? 'cover' : 'contain'}" style="--vx:${b.x}%;--vy:${b.y}%;--vw:${b.w}%"><div class="isl"></div>${pk ? '' : noImg()}<div class="ivw">${preview ? `<div class="ivph">🎬 วิดีโอ ${VL2.length} คลิป · เล่นตรงนี้บนจอลูกค้า</div>` : '<div class="ivs"></div>'}</div></div>`;
  }
  // v2.7.27: หน้าเล่นวิดีโอ = ภาพเคลื่อนไหวตามธีม (ข้อความข้าง ๆ วิดีโอ) · ภาพนิ่ง/สไลด์ใช้เฉพาะจอว่าง/จอรอ
  if ((c.style === 'still' || c.style === 'slides') && hasV) c.style = 'festive';
  if (c.style === 'still') {   // ภาพนิ่ง: ภาพเดียวตามธีม/เทศกาล ไม่ซูม ไม่มีข้อความ ไม่สไลด์ (เอฟเฟกต์ซ้อนได้จากแท็บเอฟเฟกต์)
    const pick = idleStillPick(c, th, 'idle');
    return `<div class="idsc still th-${th}${preview ? ' pv' : ''}" data-still="${pick ? esc(pick.id) : ''}" data-fit="${c.sfit === 'cover' ? 'cover' : 'contain'}"><div class="isl"></div>${pick ? '' : noImg()}</div>`;
  }
  if (c.style === 'slides') {
    const L = (c.slides || []).filter(x => x && x.id);
    return `<div class="idsc slides${preview ? ' pv' : ''}" style="--if:${esc(IdleFont.family(c))}" data-sec="${Math.max(3, +c.sec || 8)}" data-fit="${c.fit === 'cover' ? 'cover' : 'contain'}" data-ids="${esc(L.map(x => x.id).join(','))}"><div class="isl"></div>${fx(c.fx !== false)}${L.length ? '' : '<div class="iempty">ยังไม่มีภาพ — เพิ่มภาพที่ เพิ่มเติม › จอลูกค้า › หน้าจอตอนว่าง</div>'}${c.phone ? `<div class="icta" style="position:absolute;right:3cqw;bottom:3cqh"><div class="iph">📞 สั่งเลย โทร. <b>${esc(c.phone)}</b></div></div>` : ''}</div>`;
  }
  const VL = idleVids(c);
  const vid = !VL.length ? '' : preview ? `<div class="ivph">🎬 วิดีโอ ${VL.length} คลิป · เล่นตรงนี้บนจอลูกค้า</div>` : '<div class="ivs"></div>';
  const lines = String(c.info || '').split('\n').map(x => x.trim()).filter(Boolean);
  const flags = ['#F4A21C', '#E8432E', '#D96B6B', '#1FC59B', '#4E7FA8', '#F4A21C', '#E8432E'];
  const conf = th === 'normal' ? Array.from({ length: 16 }, (_, i) => `<i style="left:${(i * 37 + 7) % 100}%;background:${['#E8432E', '#1FB35B', '#F4A21C', '#4E9BD6', '#E84393'][i % 5]};animation-delay:${-(i * 1.13) % 9}s;animation-duration:${7 + (i % 5)}s;transform:rotate(${i * 40}deg)"></i>`).join('') : '';
  // v2.7.28: ป้ายร้าน + กล่องส่งของใช้โลโก้ร้านจริง (โลโก้ขาวบนพื้นแดง) · ตัวร้านมีเส้นขอบชัด ไม่กลืนกับพื้นหลัง
  const LW = esc(s.brandW || 'logo-white.png'), LC = esc(s.brandC || 'logo.png'), OL = '#5B2B2B';
  const store = `<g transform="translate(600 610)">
      <rect x="72" y="-8" width="9" height="20" fill="${OL}"/><rect x="249" y="-8" width="9" height="20" fill="${OL}"/>
      <rect x="30" y="-94" width="270" height="88" rx="12" fill="#C8102E" stroke="${OL}" stroke-width="5"/><image href="${LW}" x="48" y="-88" width="234" height="76" preserveAspectRatio="xMidYMid meet"/>
      <rect x="10" y="32" width="310" height="148" fill="#FFF6EC" stroke="${OL}" stroke-width="5"/>
      <rect x="0" y="10" width="330" height="22" fill="#D6001C" stroke="${OL}" stroke-width="4"/>
      ${Array.from({ length: 8 }, (_, i) => `<path d="M${i * 41.25} 32 h41.25 l-4 34 a16.6 16.6 0 0 1 -33.2 0z" fill="${i % 2 ? '#fff' : '#E31B23'}" stroke="${OL}" stroke-width="2.5"/>`).join('')}
      <rect x="30" y="85" width="150" height="80" fill="#8ED3E8" stroke="${OL}" stroke-width="4"/><rect x="200" y="85" width="100" height="95" fill="#8ED3E8" stroke="${OL}" stroke-width="4"/><path d="M105 85v80M250 85v95" stroke="${OL}" stroke-width="4"/>
      <path d="M40 95 l30 -8 M210 95 l25 -7" stroke="#fff" stroke-width="5" opacity=".6" stroke-linecap="round"/>
      <rect x="10" y="160" width="310" height="20" fill="#E31B23" stroke="${OL}" stroke-width="4"/></g>
    <g transform="translate(470 690)"><path d="M0 60 L60 20 L120 60z" fill="#5A5A6E"/><rect x="10" y="60" width="100" height="60" fill="#F2B08A"/><rect x="25" y="75" width="25" height="45" fill="#fff"/><rect x="65" y="75" width="32" height="24" fill="#8ED3E8"/></g>
    <g transform="translate(950 690)"><circle cx="20" cy="70" r="34" fill="#9BCB5E"/><path d="M30 60 L105 18 L180 60z" fill="#3D3F5C"/><rect x="40" y="60" width="130" height="60" fill="#EDE6DC"/><rect x="58" y="75" width="40" height="28" fill="#8ED3E8"/><rect x="112" y="75" width="22" height="45" fill="#B5643C"/><circle cx="185" cy="96" r="26" fill="#A8D46F"/></g>`;
  // v2.7.28: มอเตอร์ไซค์ส่งของ (สกู๊ตเตอร์ หันขวา) — ตัวถังหลังครอบล้อ เบาะ พื้นวางเท้า บังลม/คอนโซลหน้า บังโคลนหน้า ไฟหน้า แฮนด์ กระจก ท่อไอเสีย คนขับนั่งจับแฮนด์
  const scooter = c.ride !== false ? `<g class="ride"><g class="bob">
      <ellipse cx="4" cy="121" rx="112" ry="7" fill="#0002"/>
      <path d="M-40 102 H-110" stroke="#9E9E9E" stroke-width="9" stroke-linecap="round"/>
      <circle cx="-64" cy="92" r="28" fill="#2B2B2B"/><circle cx="-64" cy="92" r="13" fill="#D0D0D0"/><circle cx="-64" cy="92" r="4.5" fill="#777"/>
      <circle cx="72" cy="92" r="28" fill="#2B2B2B"/><circle cx="72" cy="92" r="13" fill="#D0D0D0"/><circle cx="72" cy="92" r="4.5" fill="#777"/>
      <rect x="-116" y="-30" width="66" height="58" rx="5" fill="#C8102E" stroke="#7A0E1E" stroke-width="2.5"/><rect x="-116" y="-30" width="66" height="11" rx="5" fill="#A50D25"/><image href="${LW}" x="-111" y="-17" width="56" height="38" preserveAspectRatio="xMidYMid meet"/>
      <rect x="-114" y="27" width="62" height="6" rx="3" fill="#4A4A4A"/>
      <path d="M-110 80 L-98 80 A36 36 0 0 1 -30 80 L2 74 L6 56 Q6 36 -14 34 L-80 34 Q-104 36 -110 58 Z" fill="#E31B23"/>
      <path d="M-104 56 Q-96 44 -80 42 L-20 42" stroke="#fff" stroke-width="4" fill="none" opacity=".35" stroke-linecap="round"/>
      <rect x="-114" y="56" width="8" height="14" rx="3" fill="#B71C1C"/>
      <path d="M-50 35 Q-50 23 -38 22 L-16 23 Q-4 25 -6 35 Z" fill="#2B2B2B"/>
      <rect x="0" y="68" width="40" height="9" rx="2" fill="#3A3A3A"/>
      <path d="M32 77 L36 60 Q44 18 56 -12 L74 -10 Q70 18 74 40 Q78 58 96 66 Q106 71 106 80 A36 36 0 0 0 38 80 L32 80 Z" fill="#E31B23"/>
      <path d="M60 -2 Q54 24 46 56" stroke="#fff" stroke-width="5" fill="none" opacity=".35" stroke-linecap="round"/>
      <circle cx="99" cy="64" r="4.5" fill="#FFB300"/>
      <path d="M80 -6 L132 -22 V16 Z" fill="#FFF59D" opacity=".35"/><ellipse cx="78" cy="-6" rx="9" ry="8" fill="#FFF59D" stroke="#C9A000" stroke-width="2.5"/>
      <path d="M58 -18 L84 -22" stroke="#222" stroke-width="7" stroke-linecap="round"/><path d="M62 -20 L56 -36" stroke="#555" stroke-width="3"/><ellipse cx="55" cy="-39" rx="8" ry="4.5" fill="#90A4AE"/>
      <path d="M-24 24 L20 30" stroke="#3B4A6B" stroke-width="17" stroke-linecap="round"/><path d="M20 30 L30 62" stroke="#3B4A6B" stroke-width="14" stroke-linecap="round"/>
      <ellipse cx="34" cy="66" rx="12" ry="6.5" fill="#222"/>
      <path d="M-46 32 Q-52 -8 -32 -34 Q-16 -46 2 -38 Q10 -8 2 32 Z" fill="#9E1B32"/><path d="M-36 -26 Q-26 -2 -22 28" stroke="#fff" stroke-width="5" fill="none" opacity=".75"/>
      <path d="M-6 -30 Q26 -16 60 -20" stroke="#9E1B32" stroke-width="12" fill="none" stroke-linecap="round"/><circle cx="61" cy="-20" r="7" fill="#F2C9A0"/>
      <rect x="-21" y="-46" width="13" height="10" fill="#F2C9A0"/>
      <circle cx="-14" cy="-64" r="22" fill="#E31B23"/><path d="M-11 -78 Q7 -78 8 -62 Q8 -52 -3 -51 Q-9 -62 -11 -78 Z" fill="#263238"/><path d="M-6 -73 Q2 -72 4 -64" stroke="#fff" stroke-width="2.5" fill="none" opacity=".5"/><path d="M-32 -68 Q-28 -84 -14 -86" stroke="#fff" stroke-width="4" fill="none" opacity=".55" stroke-linecap="round"/>
      <g class="puff"><circle cx="-120" cy="100" r="9" fill="#fff"/><circle cx="-140" cy="93" r="13" fill="#fff"/><circle cx="-164" cy="100" r="8" fill="#fff"/></g></g></g>` : '';
  const head = `<div class="ihd">${c.top ? `<div class="it1">${esc(c.top)}</div>` : ''}<div class="ibig">${esc(c.big || '')}${c.tag ? `<span class="itag">${esc(c.tag)}</span>` : ''}</div></div>`;
  const vl = vid ? idleVLay(c) : c.ilay === 'free' ? 'free' : '', FI = vl === 'free' && !vid;
  const vb = vl === 'free' ? idleVBox(c) : null;
  return `<div class="idsc th-${th}${fest ? ' fest' : ''}${preview ? ' pv' : ''}${vl && vl !== 'full' ? ' vl-' + vl : ''}${vl === 'free' ? ' vl-split' : ''}" style="--if:${esc(IdleFont.family(c))}${vb ? `;--vx:${vb.x}%;--vy:${vb.y}%;--vw:${vb.w}%` : ''}">
    <svg class="ibg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      ${T.back ? T.back({ fw }) : `<defs><pattern id="idots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="3.2" fill="#F7D9C8"/></pattern></defs>
      <path d="M-50 900 C 80 520 260 420 420 560 C 520 650 470 900 470 900z" fill="#FDE9DC"/><path d="M1650 900 C 1560 520 1400 380 1240 470 C 1110 560 1180 900 1180 900z" fill="#FDE9DC"/>
      <rect x="0" y="300" width="230" height="230" fill="url(#idots)" opacity=".7"/><rect x="1370" y="240" width="230" height="260" fill="url(#idots)" opacity=".7"/>
      ${fest ? fw(560, 70, 150, '#F2735E', 0) + fw(960, 600, 120, '#F2735E', 1.2) + fw(1170, 70, 70, '#A98BC9', .6) + fw(1380, 560, 60, '#F4A21C', 2.1) : ''}
      ${fest ? `<g class="flagline"><path d="M1060 20 Q 1330 120 1620 60" fill="none" stroke="#333" stroke-width="3"/>${flags.map((f, i) => { const x = 1080 + i * 78, y = 30 + Math.sin(i / 6 * Math.PI) * 52; return `<path class="flag" style="animation-delay:${i * .15}s;transform-origin:${x + 30}px ${y}px" d="M${x} ${y} l60 6 l-24 74z" fill="${f}"/>`; }).join('')}</g>` : ''}`}
      ${VIL.back}
      <rect x="0" y="808" width="1600" height="92" fill="#8C8C8C"/><rect x="0" y="800" width="1600" height="10" fill="${T.grass || '#7EBB4A'}"/>
      <g class="dash">${Array.from({ length: 20 }, (_, i) => `<rect x="${i * 100}" y="850" width="50" height="6" rx="3" fill="#fff" opacity=".6"/>`).join('')}</g>
      ${store}
      ${T.front ? T.front() : ''}
      ${VIL.people}
      ${scooter ? `<g transform="translate(0 700)">${scooter}</g>` : ''}
    </svg>
    <div class="iconf">${conf}</div>
    ${vl === 'free' ? (() => {
      const P = idlePos(c, lines.map((_, i) => 'ln' + i), FI), it = (k, h, ctr) => h ? `<div class="ifx ifx-${k}${ctr ? ' ifc' : ''}" data-fk="${k}" style="left:${P[k].x}%;top:${P[k].y}%;--s:${P[k].s}">${h}</div>` : '';
      return `<div class="ilay ifree">${it('logo', `<img class="ilogo" src="${s.brandC || 'logo.png'}" alt="">`)}${it('wel', s.welcome ? `<div class="iwel">${esc(s.welcome)}</div>` : '', 1)}${lines.map((l, i) => it('ln' + i, `<div class="iln${i ? '' : ' b'}">${esc(l)}</div>`, 1)).join('')}${it('sub', c.sub ? `<div class="isub">${esc(c.sub)}</div>` : '', 1)}${it('note', c.note ? `<div class="inote">${esc(c.note)}</div>` : '', 1)}${it('promo', s.promo ? `<div class="ipromo">${esc(s.promo)}</div>` : '', 1)}${it('qr', c.qr ? `<div class="iqr" data-qr="${esc(c.qr)}"></div>` : '')}${it('ph', c.phone ? `<div class="iph">📞 สั่งเลย โทร. <b>${esc(c.phone)}</b></div>` : '')}${it('gr', greet ? `<div class="igr"><span>${esc(greet)}</span></div>` : '', 1)}${FI ? it('hd', c.top || c.big || c.tag ? head : '', 1) : `<div class="iright"><div class="ivw">${vid}</div></div>`}</div></div>`;
    })() : `
    ${greet && !vid ? `<div class="igr igr-top"><span>${esc(greet)}</span></div>` : ''}
    <div class="ilay">
      <div class="ileft"><img class="ilogo" src="${s.brandC || 'logo.png'}" alt="">${s.welcome ? `<div class="iwel">${esc(s.welcome)}</div>` : ''}${lines.map((l, i) => `<div class="iln${i ? '' : ' b'}">${esc(l)}</div>`).join('')}</div>
      <div class="iright">${vid ? `<div class="ivw">${vid}</div>${head.replace('class="ihd"', 'class="ihd sm"')}` : head}</div>
      <div class="ibot">${c.sub ? `<div class="isub">${esc(c.sub)}</div>` : ''}${c.note ? `<div class="inote">${esc(c.note)}</div>` : ''}${s.promo ? `<div class="ipromo">${esc(s.promo)}</div>` : ''}</div>
      <div class="icta">${c.qr ? `<div class="iqr" data-qr="${esc(c.qr)}"></div>` : ''}${c.phone ? `<div class="iph">📞 สั่งเลย โทร. <b>${esc(c.phone)}</b></div>` : ''}</div>
    </div></div>`}`;
}
// วาด QR ในหน้าจอว่าง (ทำหลังใส่ HTML)
function idleSlides(root) {
  const sc = $('.idsc.slides', root); if (!sc || sc._run) return; sc._run = 1;
  const ids = (sc.dataset.ids || '').split(',').filter(Boolean), sec = +sc.dataset.sec || 8, fit = sc.dataset.fit, box = $('.isl', sc);
  if (!ids.length) return;
  let i = -1;
  const next = async () => {
    if (!sc.isConnected) return;
    i = (i + 1) % ids.length;
    let u; try { u = await AdFiles.url(ids[i]); } catch (e) { return setTimeout(next, 1500); }
    if (!sc.isConnected) return;
    const im = document.createElement('img'); im.src = u; im.alt = ''; im.className = 'is ' + (i % 2 ? 'kb2' : 'kb1'); im.style.objectFit = fit; im.style.animationDuration = (sec + 1.5) + 's';
    im.onload = () => { box.appendChild(im); requestAnimationFrame(() => im.classList.add('on')); const old = [...box.children].filter(x => x !== im); setTimeout(() => old.forEach(o => o.remove()), 1300); ids.slice(i + 1, i + 2).forEach(x => AdFiles.url(x).catch(() => { })); };
    im.onerror = () => setTimeout(next, 500);
    if (ids.length > 1) setTimeout(next, sec * 1000);
  };
  next();
}
function idleStill(root) {
  const sc = $('.idsc.still[data-still]', root); if (!sc || sc._run || !sc.dataset.still) return; sc._run = 1;
  AdFiles.url(sc.dataset.still).then(u => { if (!sc.isConnected) return; const box = $('.isl', sc);
    if (sc.dataset.fit === 'contain') { const bg = document.createElement('img'); bg.src = u; bg.alt = ''; bg.style.cssText = 'position:absolute;inset:-6%;width:112%;height:112%;object-fit:cover;filter:blur(28px) brightness(.92) saturate(1.1)'; box.appendChild(bg); }   // ขอบข้างเติมภาพเบลอ ไม่เป็นแถบขาว
    const im = document.createElement('img'); im.src = u; im.alt = ''; im.style.cssText = `position:absolute;inset:0;width:100%;height:100%;object-fit:${sc.dataset.fit}`; box.appendChild(im); }).catch(() => { });
}
function idleAfter(root) {
  idleSlides(root); idleStill(root); $$('.iqr[data-qr]', root).forEach(q => { const t = q.dataset.qr; q.removeAttribute('data-qr'); (window.qrDataUrl ? qrDataUrl(t, 6) : Promise.reject()).then(src => { q.innerHTML = `<img src="${src}" alt="">`; }).catch(() => q.remove()); }); }
(function () {
  const st = document.createElement('style');
  st.textContent = `.idsc{position:relative;width:100%;height:100%;overflow:hidden;background:#FFFDFB;container-type:size;font-family:"Sarabun","Noto Sans Thai",sans-serif;color:#2B2B2B}
.idsc .ibg{position:absolute;inset:0;width:100%;height:100%}
.idsc .fw{animation:ifw 3.2s ease-out infinite;opacity:0}@keyframes ifw{0%{transform:scale(.2);opacity:0}15%{opacity:1}60%{transform:scale(1);opacity:.9}100%{transform:scale(1.15);opacity:0}}
.idsc .flag{animation:iflag 2.4s ease-in-out infinite}@keyframes iflag{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(6deg)}}
.idsc .ride{animation:iride 16s linear infinite}@keyframes iride{0%{transform:translateX(-260px)}100%{transform:translateX(1860px)}}   /* v2.7.13: รถหันขวา → วิ่งซ้ายไปขวา (เดิมวิ่งถอยหลัง) */
.idsc .bob{animation:ibob .5s ease-in-out infinite alternate}@keyframes ibob{to{transform:translateY(-4px)}}
.idsc .puff{animation:ipuff .9s ease-out infinite}@keyframes ipuff{0%{opacity:.9;transform:translateX(0)}100%{opacity:0;transform:translateX(-40px)}}
.idsc .dash{animation:idash 1.2s linear infinite}@keyframes idash{to{transform:translateX(-100px)}}
.idsc .iconf{position:absolute;inset:0;pointer-events:none;overflow:hidden}.idsc .iconf i{position:absolute;top:-4cqh;width:1.1cqmin;height:2.2cqmin;border-radius:.3cqmin;opacity:.85;animation:iconf linear infinite}
@keyframes iconf{0%{transform:translateY(0) rotate(0)}100%{transform:translateY(110cqh) rotate(720deg)}}
.idsc .ilay{position:absolute;inset:0;display:grid;grid-template-columns:36% 1fr;grid-template-rows:1fr auto;padding:3cqh 3cqw 13cqh;gap:1cqh 2cqw}
.idsc .ileft{display:flex;flex-direction:column;align-items:center;text-align:center;gap:.6cqh;min-width:0}
.idsc .ilogo{height:min(22cqh,26cqw);width:auto;max-width:100%;object-fit:contain;margin-bottom:.5cqh}
.idsc .iwel{font-family:"Prompt",sans-serif;font-weight:700;font-size:4cqmin;color:#C8102E}
.idsc .iln{font-weight:700;font-size:2.9cqmin;line-height:1.35}.idsc .iln.b{font-size:3.1cqmin}
.idsc .iright{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0}
.idsc .ihd{text-align:center;font-family:"Prompt",sans-serif;color:var(--ih,#0A9447);line-height:1}
.idsc.th-xmas{--ih:#C62828}.idsc.th-newyear{--ih:#C62828}.idsc.th-songkran{--ih:#0B6FB8}.idsc.th-country{--ih:#2E7D32}
.idsc .igr span{display:inline-block;font-family:var(--if,"Prompt");font-weight:800;font-size:4cqmin;line-height:1.25;color:#fff;padding:.7cqh 3cqw;border-radius:99px;background:linear-gradient(90deg,#C62828,#E53935);box-shadow:0 .6cqmin 2cqmin #0003;white-space:nowrap;animation:igr 3.2s ease-in-out infinite}
.idsc.th-newyear .igr span{background:linear-gradient(90deg,#B71C1C,#D32F2F 45%,#C9A227);border:.35cqmin solid #F2D06B}.idsc.th-songkran .igr span{background:linear-gradient(90deg,#0B6FB8,#29B6F6)}.idsc.th-xmas .igr span{background:linear-gradient(90deg,#1B5E20,#2E7D32 50%,#C62828);border:.35cqmin solid #fff}
.idsc .igr-top{position:absolute;top:2cqh;left:64%;transform:translateX(-50%);z-index:4}
@keyframes igr{0%,100%{transform:translateY(0) rotate(-1deg)}50%{transform:translateY(-.6cqh) rotate(1deg)}}
.idsc .ispin{animation:ispin 40s linear infinite}@keyframes ispin{to{transform:rotate(360deg)}}
.idsc .icloud{animation:icloud 80s linear infinite}@keyframes icloud{from{transform:translateX(-400px)}to{transform:translateX(1900px)}}
.idsc .ibird{animation:ibird 28s linear infinite}@keyframes ibird{0%{transform:translate(-120px,0)}50%{transform:translate(800px,-30px)}100%{transform:translate(1750px,10px)}}
.idsc .isway{animation:isway 5s ease-in-out infinite alternate}@keyframes isway{from{transform:rotate(-1.2deg)}to{transform:rotate(1.2deg)}}
.idsc .iswing{animation:iswing 3s ease-in-out infinite alternate}@keyframes iswing{from{transform:rotate(-6deg)}to{transform:rotate(6deg)}}
.idsc .itw{animation:itw 1.6s ease-in-out infinite alternate}@keyframes itw{from{opacity:.25}to{opacity:1}}
.idsc .iglow{animation:iglow 2s ease-in-out infinite alternate}@keyframes iglow{from{transform:scale(.9);opacity:.8}to{transform:scale(1.12);opacity:1}}
.idsc .isleigh{animation:isleigh 24s linear infinite}@keyframes isleigh{from{transform:translateX(1700px)}to{transform:translateX(-600px)}}
.idsc .bob2{animation:ibob2 1.4s ease-in-out infinite alternate}@keyframes ibob2{to{transform:translateY(-14px)}}
.idsc .ibal{animation:ibal 4s ease-in-out infinite alternate}@keyframes ibal{from{transform:translateY(0) rotate(-3deg)}to{transform:translateY(-18px) rotate(3deg)}}
.idsc .ifloat{animation:ifloat 20s linear infinite}@keyframes ifloat{from{transform:translateY(0)}to{transform:translateY(-1200px)}}
.idsc .isplash{animation:isplash 1.8s ease-out infinite;transform-box:fill-box;transform-origin:0 100%}@keyframes isplash{0%{opacity:0;transform:scale(.4)}25%{opacity:1}100%{opacity:0;transform:scale(1.1)}}
.idsc .it1{font-weight:800;font-size:8cqmin;letter-spacing:-.02em;animation:ipop 4s ease-in-out infinite}
.idsc .ibig{font-weight:800;font-size:19cqmin;letter-spacing:-.03em;display:inline-flex;align-items:flex-end;gap:1cqw;animation:ipop 4s ease-in-out infinite .3s}
.idsc .itag{font-size:5cqmin;font-style:italic;font-weight:800;border-bottom:.6cqmin solid currentColor;padding-bottom:.4cqmin;margin-bottom:2.6cqmin}
@keyframes ipop{0%,100%{transform:scale(1)}50%{transform:scale(1.04)}}
.idsc .ihd.sm .it1{font-size:4.5cqmin}.idsc .ihd.sm .ibig{font-size:8cqmin}.idsc .ihd.sm .itag{font-size:3cqmin;margin-bottom:1.2cqmin}
.idsc .ivw{width:100%;max-width:62cqw;aspect-ratio:16/9;border-radius:2cqmin;overflow:hidden;background:#000;box-shadow:0 1cqmin 4cqmin #0003;margin-bottom:1.5cqh}.idsc .iv{width:100%;height:100%;border:0;display:block;object-fit:cover}
.idsc .ivs,.idsc .ivs>.ivp{width:100%;height:100%}.idsc .ivp video,.idsc .ivp iframe{width:100%;height:100%;border:0;display:block;object-fit:contain;background:#000}.idsc .ivph{width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#fff;font-size:3cqmin;text-align:center;padding:2cqmin}
.idsc .ibot{grid-column:1;align-self:end;min-width:0;max-width:36cqw;background:rgba(255,253,251,.82);border-radius:1.5cqmin;padding:.6cqh 1cqw}.idsc .ibot:empty{display:none}
.idsc .isub{font-family:"Prompt",sans-serif;font-weight:800;font-size:4.2cqmin;line-height:1.15;color:#1E1E1E;text-shadow:0 0 1cqmin #fff}
.idsc .inote{font-weight:700;font-size:2.6cqmin;text-shadow:0 0 1cqmin #fff}
.idsc .ipromo{display:inline-block;margin-top:.8cqh;background:#0A9447;color:#fff;font-weight:700;font-size:3cqmin;border-radius:1.5cqmin;padding:.6cqh 1.6cqw}
.idsc .icta{grid-column:2;align-self:end;justify-self:end;display:flex;align-items:flex-end;gap:2cqw}
.idsc .iqr{background:#fff;padding:1cqmin;border-radius:1.5cqmin;box-shadow:0 .6cqmin 2cqmin #0002}.idsc .iqr img{display:block;width:17cqmin;height:17cqmin;image-rendering:pixelated}
.idsc .iph{background:#fff;color:#C8102E;border:.7cqmin solid #E31B23;border-radius:99px;padding:1cqh 2.4cqw;font-family:"Prompt",sans-serif;font-weight:700;font-size:3.2cqmin;white-space:nowrap;box-shadow:0 .6cqmin 2cqmin #0002;animation:iph 2.2s ease-in-out infinite}
.idsc .iph b{font-size:4.4cqmin;font-weight:800}@keyframes iph{0%,100%{transform:translateY(0)}50%{transform:translateY(-.8cqh)}}
@container (min-aspect-ratio: 1/1){
.idsc.vl-split .ilay{grid-template-columns:34% 1fr;grid-template-rows:auto auto auto;align-content:space-evenly;padding:3cqh 3cqw 12cqh;gap:2.2cqh 2.5cqw}
.idsc.vl-split .ileft{grid-column:1;grid-row:1;justify-content:center;gap:.8cqh}
.idsc.vl-split .ilogo{height:min(17cqh,24cqw);margin:0}
.idsc.vl-split .iwel{font-size:3.9cqmin;line-height:1.25}.idsc.vl-split .iln{font-size:3cqmin;line-height:1.35}
.idsc.vl-split .ibot{grid-column:1;grid-row:2;max-width:none;justify-self:stretch;text-align:center;padding:1cqh 1.2cqw}
.idsc.vl-split .isub{font-size:4.2cqmin}.idsc.vl-split .inote{font-size:2.9cqmin}.idsc.vl-split .ipromo{font-size:3.2cqmin}
.idsc.vl-split .icta{grid-column:1;grid-row:3;justify-self:center;flex-direction:column;align-items:center;gap:1.6cqh;max-width:100%;min-width:0}
.idsc.vl-split .iqr{padding:1cqmin}.idsc.vl-split .iqr img{width:min(24cqh,26cqw);height:min(24cqh,26cqw)}
.idsc.vl-split .iph{font-size:2.9cqmin;padding:.9cqh 2cqw;border-width:.55cqmin}.idsc.vl-split .iph b{font-size:4.1cqmin}
.idsc.vl-split .iright{grid-column:2;grid-row:1/4;align-self:stretch;justify-content:center}
.idsc.vl-split .iright .ihd{display:none}
.idsc.vl-split .ivw{width:min(100%,calc(80cqh*16/9));max-width:none;margin:0;border:.6cqmin solid #fff}
.idsc.vl-free .ilay.ifree{display:block;padding:0}.idsc.vl-free .ifx{position:absolute;transform-origin:0 0;transform:scale(var(--s,1));z-index:5}
.idsc.vl-free .ifx.ifc{transform-origin:50% 0;transform:translateX(-50%) scale(var(--s,1));width:max-content;white-space:nowrap;text-align:center}.idsc.vl-free .ifx.ifc.ifx-wel{white-space:normal;max-width:34cqw}.idsc.vl-free .ifx-sub,.idsc.vl-free .ifx-note{text-shadow:0 0 1cqmin #fff,0 0 2cqmin #fff}
.idsc.vl-free .ifx-ph .iph{animation:none}.idsc.vl-free .ifx-hd .ihd{width:max-content}.idsc.vl-free .ifx-hd .ihd.sm .it1{font-size:8cqmin}.idsc.vl-free .iright{position:static}
.idsc.vl-free .ivw{box-sizing:border-box;position:absolute;left:var(--vx);top:var(--vy);width:var(--vw)!important;height:auto;aspect-ratio:16/9;max-width:none;z-index:4;margin:0}
.idsc.vl-band .ilay{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr) auto;grid-template-rows:minmax(0,1fr) auto;padding:2.5cqh 3cqw 2.5cqh;gap:2cqh 2cqw}
.idsc.vl-band .ilay::before{content:"";grid-column:1/4;grid-row:2;margin:-1.2cqh -1.5cqw;background:#fffffff2;border-radius:2cqmin;box-shadow:0 .6cqmin 2.5cqmin #0002}
.idsc.vl-band .iright{grid-column:1/4;grid-row:1;min-height:0}
.idsc.vl-band .iright .ihd{display:none}
.idsc.vl-band .ivw{height:100%;width:auto;max-width:100%;margin:0;border:.6cqmin solid #fff}
.idsc.vl-band .ileft{grid-column:1;grid-row:2;display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:1.5cqw;row-gap:.3cqh;align-items:center;text-align:left;z-index:1}
.idsc.vl-band .ilogo{grid-row:1/span 3;height:12cqh;margin:0}
.idsc.vl-band .iwel{font-size:2.8cqmin;line-height:1.2}.idsc.vl-band .iln{font-size:2.1cqmin;line-height:1.25}
.idsc.vl-band .ibot{grid-column:2;grid-row:2;max-width:none;align-self:center;background:none;padding:0;text-align:center;z-index:1;border-left:.3cqmin solid #eee;padding-left:2cqw}
.idsc.vl-band .isub{font-size:3cqmin}.idsc.vl-band .inote{font-size:2.1cqmin}.idsc.vl-band .ipromo{font-size:2.3cqmin;margin-top:.4cqh}
.idsc.vl-band .icta{grid-column:3;grid-row:2;align-self:center;align-items:center;gap:1.2cqw;z-index:1}
.idsc.vl-band .iph{font-size:2.3cqmin;padding:.7cqh 1.3cqw;border-width:.5cqmin}.idsc.vl-band .iph b{font-size:3.2cqmin}.idsc.vl-band .iqr img{width:10cqmin;height:10cqmin}.idsc.vl-band .iqr{padding:.6cqmin}
.idsc.vl-pip .iright{justify-content:flex-end;padding-bottom:1cqh}
.idsc.vl-pip .ivw{position:absolute;top:3cqh;right:3cqw;width:36cqw;max-width:none;margin:0;z-index:3;border:.6cqmin solid #fff}
.idsc.vl-pip .iright .ihd{margin-top:calc(36cqw*9/16 + 2cqh)}
.idsc.vl-pip .ibig{font-size:13cqmin}
}
@container (max-aspect-ratio: 1/1){.idsc .ilay{grid-template-columns:1fr;grid-template-rows:auto 1fr auto auto;padding-bottom:12cqh}.idsc .ibot,.idsc .icta{grid-column:1;justify-self:center;text-align:center}.idsc .ibig{font-size:15cqmin}}
.idsc,.idsc .iwel,.idsc .ihd,.idsc .isub,.idsc .iph{font-family:var(--if,"Prompt")}.idsc .iln,.idsc .inote{font-family:var(--if,"Sarabun")}
.idsc.slides,.idsc.still{background:#fff}.idsc.still .isl{position:absolute;inset:0;overflow:hidden}
.idsc .inoimg{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2cqh;text-align:center;font-family:"Prompt",sans-serif;font-weight:700;color:#C8102E;font-size:4.5cqmin}.idsc .inoimg img{height:34cqh;width:auto}.idsc .inoimg small{font-size:2.6cqmin;color:#999;font-weight:500}
.idsc.vbgs.vfull .ivw{left:0;top:0;width:100%!important;height:100%;border:0;border-radius:0}
.idsc.vbgs .ivw{box-sizing:border-box;position:absolute;left:var(--vx);top:var(--vy);width:var(--vw)!important;aspect-ratio:16/9;max-width:none;margin:0;z-index:4;border:.5cqmin solid #fff}.idsc .isl{position:absolute;inset:0}.idsc .isl .is{position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity 1.2s ease;animation:ikb1 9s ease-in-out forwards}.idsc .isl .is.on{opacity:1}.idsc .isl .is.kb2{animation-name:ikb2}
@keyframes ikb1{from{transform:scale(1)}to{transform:scale(1.06) translate(-1%,-1%)}}@keyframes ikb2{from{transform:scale(1.06) translate(1%,1%)}to{transform:scale(1)}}
.idsc .fxo{pointer-events:none}.idsc .iempty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#888;font-size:3cqmin;text-align:center;padding:4cqw}
.idsc .isparkle{position:absolute;inset:0;pointer-events:none}.idsc .isparkle b{position:absolute;color:#FFD54F;font-size:3.4cqmin;text-shadow:0 0 1cqmin #fff;animation:isp 2.6s ease-in-out infinite;opacity:0}
@keyframes isp{0%,100%{opacity:0;transform:scale(.4) rotate(0)}50%{opacity:1;transform:scale(1.2) rotate(90deg)}}
.dfx{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:6;contain:strict}.dfx.behind{z-index:0}
.fxb>:not(.dfx){position:relative;z-index:1}.fxb .lst,.fxb .bd{background:transparent}
.dfx i{position:absolute;top:0;left:var(--x);width:0;height:100%;animation:dfxfall var(--d) linear infinite;animation-delay:var(--dl);will-change:transform}
.dfx i b{position:absolute;top:0;left:0;width:var(--sz);height:var(--sz);margin-left:calc(var(--sz) / -2);animation:dfxsway var(--sw) ease-in-out infinite alternate;animation-delay:var(--dl)}
@keyframes dfxfall{from{transform:translateY(-5%)}to{transform:translateY(103%)}}
@keyframes dfxsway{from{transform:translateX(calc(var(--am) * -1)) rotate(0deg)}to{transform:translateX(var(--am)) rotate(var(--rt))}}
@media (prefers-reduced-motion:reduce){.idsc *,.dfx *{animation:none!important}}`;
  document.head.appendChild(st);
})();
window.IdleFont = IdleFont; window.idleScene = idleScene; window.DispFx = DispFx; window.idleTheme = idleTheme; window.idleVidsOn = idleVidsOn; window.idleAfter = idleAfter; window.idleCfg = idleCfg; window.ytId = ytId; window.IDLE_DEF = IDLE_DEF;
