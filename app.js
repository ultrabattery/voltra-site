// VOLTRA – loads products & settings from Google Sheet (or data/*.csv) and runs the shop.
(async () => {
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ils = n => '₪' + Number(n).toLocaleString('he-IL');
const yes = v => /^(כן|yes|true|1|v|✓)$/i.test(String(v).trim());

// Brand per voltage when the sheet has no "brand" column
const DEFAULT_BRAND = { '48': 'GOJUSIN GJS', '60': 'GOJUSIN GJS' };

// ---------- CSV ----------
function parseCSV(t) {
  const rows = []; let r = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i+1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { r.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i+1] === '\n') i++; r.push(f); rows.push(r); r = []; f = ''; }
    else f += c;
  }
  if (f || r.length) { r.push(f); rows.push(r); }
  const h = (rows.shift() || []).map(x => x.trim());
  return rows.filter(x => x.some(v => v.trim())).map(x => Object.fromEntries(h.map((k, i) => [k, (x[i] ?? '').trim()])));
}
async function load(name) {
  const id = (window.SHEET_ID || '').trim();
  if (id) {
    try {
      const r = await fetch(`https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(name)}&t=${Date.now()}`);
      if (r.ok) return parseCSV(await r.text());
    } catch (e) {}
  }
  const r = await fetch(`data/${name}.csv`);
  return parseCSV(await r.text());
}

// ---------- product illustration (used until a real photo is in images/) ----------
function charger(v, out, brand) {
  return `<svg viewBox="0 0 420 300" role="img" aria-label="מטען ${esc(v)}">
<defs><linearGradient id="bd${esc(v)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3f4c"/><stop offset=".5" stop-color="#22252d"/><stop offset="1" stop-color="#121419"/></linearGradient>
<linearGradient id="pl${esc(v)}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f6fb"/><stop offset="1" stop-color="#d9dee9"/></linearGradient></defs>
<ellipse cx="200" cy="262" rx="150" ry="14" fill="#0b103014"/>
<path d="M330 170c40 0 52 30 52 60s-10 40-36 40" stroke="#1a1d24" stroke-width="9" fill="none" stroke-linecap="round"/>
<rect x="326" y="252" width="44" height="30" rx="7" fill="#1a1d24"/><circle cx="341" cy="267" r="3" fill="#888"/><circle cx="355" cy="267" r="3" fill="#888"/>
<rect x="50" y="70" width="290" height="180" rx="22" fill="url(#bd${esc(v)})"/>
<rect x="50" y="70" width="290" height="16" rx="8" fill="#ffffff14"/>
${[0,1,2,3,4,5,6].map(i => `<rect x="${70 + i*12}" y="96" width="5" height="138" rx="2.5" fill="#0006"/>`).join('')}
<circle cx="112" cy="165" r="40" fill="#0a0b0e"/><circle cx="112" cy="165" r="40" fill="none" stroke="#4a4f5c" stroke-width="3"/>
${[0,60,120,180,240,300].map(a => `<path d="M112 165 L${112 + 34*Math.cos(a*Math.PI/180)} ${165 + 34*Math.sin(a*Math.PI/180)}" stroke="#3a3f4c" stroke-width="3"/>`).join('')}
<circle cx="112" cy="165" r="9" fill="#3a3f4c"/>
<rect x="176" y="98" width="146" height="112" rx="12" fill="url(#pl${esc(v)})"/>
<text x="249" y="128" text-anchor="middle" font-family="Rubik,Arial" font-weight="700" font-size="12" fill="#5a6180" letter-spacing="1">${esc(brand || 'LITHIUM CHARGER')}</text>
<text x="249" y="168" text-anchor="middle" font-family="Rubik,Arial" font-weight="800" font-size="34" fill="#0b1030">${esc(out)}</text>
<text x="249" y="194" text-anchor="middle" font-family="Rubik,Arial" font-weight="800" font-size="18" fill="#1736ff">5A · ${esc(v)}</text>
<circle cx="196" cy="232" r="6" fill="#22e07a"/><circle cx="216" cy="232" r="6" fill="#ff4d4d" opacity=".35"/>
<path d="M50 160c-18 0-26 12-26 30" stroke="#1a1d24" stroke-width="8" fill="none" stroke-linecap="round"/>
</svg>`;
}
// Real photo if images/<voltage>.jpg|.png|.webp exists (or "image" column), otherwise the illustration
function pic(p, cls = '') {
  const srcs = p.image ? [p.image] : ['jpg', 'png', 'webp'].map(e => `images/${p.vn}.${e}`);
  return `<img class="${cls}" alt="${esc(p.brand + ' ' + p.v)}" loading="lazy" src="${esc(srcs[0])}" data-alt="${esc(srcs.slice(1).join('|'))}" data-p="${esc(p.id)}">`;
}
document.addEventListener('error', e => {
  const im = e.target; if (im.tagName !== 'IMG' || !im.dataset.p) return;
  const rest = (im.dataset.alt || '').split('|').filter(Boolean);
  if (rest.length) { im.dataset.alt = rest.slice(1).join('|'); im.src = rest[0]; return; }
  const p = P.find(x => x.id === im.dataset.p); if (p) im.outerHTML = charger(p.v, p.out, p.brand);
}, true);

let P = [], S = {};
try {
  const [prods, sets] = await Promise.all([load('products'), load('settings')]);
  sets.forEach(s => S[s.key] = s.value);
  P = prods.filter(p => p.voltage && (p.show === undefined || p.show === '' || yes(p.show)))
    .map((p, i) => { const vn = String(p.voltage).replace(/[^\d.]/g, '');
      return { id: String(i), vn, v: vn + 'V', out: String(p.charge_voltage).replace(/[^\d.]/g, '') + 'V', s: p.series, a: Number(p.amps) || 5,
        price: Number(String(p.price).replace(/[^\d.]/g, '')) || 0, stock: p.in_stock === '' || yes(p.in_stock), use: p.description,
        brand: p.brand || DEFAULT_BRAND[vn] || '', image: p.image || '' }; });
} catch (e) {
  $('#plist').innerHTML = '<p class="note">לא הצלחנו לטעון את המוצרים. נסו לרענן את הדף.</p>';
}

// Israeli numbers: 05X… / 5X… (Sheets may drop the leading 0) → 9725X…
const PHONE = (d => d.startsWith('0') ? '972' + d.slice(1) : (/^5\d{8}$/.test(d) ? '972' + d : d))(String(S.whatsapp || '').replace(/\D/g, ''));
const CUT = S.cutoff || '14:00';
const list = k => String(S[k] || '').split('|').map(x => x.trim()).filter(Boolean);
const wa = txt => `https://wa.me/${PHONE}?text=${encodeURIComponent(txt)}`;
const name = p => `מטען ${p.v} ${p.a}A`;

// ---------- payments ----------
const chip = (t, bg, fg = '#fff') => `<span class="chip" style="background:${bg};color:${fg}">${t}</span>`;
const PAY = [
  { o: 'אשראי – קישור לתשלום מאובטח', h: 'כרטיס אשראי', d: 'כל הכרטיסים. נשלח קישור לדף סליקה מאובטח.', ic: chip('VISA', '#1a1f71') + chip('Mastercard', '#eb001b') + chip('Amex', '#2e77bc') },
  { o: 'Apple Pay / Google Pay', h: 'Apple Pay · Google Pay', d: 'תשלום מהטלפון בלחיצה, דרך קישור התשלום.', ic: chip('Apple Pay', '#000') + chip('G Pay', '#fff', '#3c4043') },
  { o: 'ביט', h: 'ביט', d: 'העברה מיידית מהאפליקציה.', ic: chip('bit', '#00c3c7', '#0b1030') },
  { o: 'פייבוקס', h: 'פייבוקס', d: 'העברה מיידית מהאפליקציה.', ic: chip('PayBox', '#0099ff') },
  { o: 'מזומן במסירה', h: 'מזומן במסירה', d: 'משלמים לשליח כשהמטען מגיע.', ic: chip('₪', '#12a150') },
  { o: 'העברה בנקאית', h: 'העברה בנקאית', d: 'פרטי החשבון יישלחו באישור ההזמנה.', ic: chip('BANK', '#5a6180') }];
$('#pays').innerHTML = PAY.map(x => `<div class="pay"><div class="ic">${x.ic}</div><h3>${esc(x.h)}</h3><p>${esc(x.d)}</p></div>`).join('');
$('#py').innerHTML = PAY.map(x => `<option>${esc(x.o)}</option>`).join('');

// ---------- settings into page ----------
if (S.announcement) { $('#ann').textContent = S.announcement; $('#ann').hidden = false; }
$('#bandTxt').textContent = `הזמנות שנכנסות עד ${CUT} יוצאות באותו יום. אחרי השעה הזו – למחרת בבוקר.`;
$('#cn').innerHTML = (list('connectors').length ? list('connectors') : ['לא בטוח – אשלח תמונה', 'XLR (3 פינים)', 'GX16', 'DC 5.5', 'RCA', 'אחר']).map(x => `<option>${esc(x)}</option>`).join('');
const fa = $('#waFoot'); fa.textContent = '+' + PHONE; fa.href = 'https://wa.me/' + PHONE;
$('#ctaWa').href = wa('היי, אשמח לעזרה בבחירת מטען לסוללה שלי');

// ---------- trust row ----------
const ico = d => `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1736ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
$('#trust').innerHTML = [
  [ico('<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>'), 'משלוח מהיום להיום'],
  [ico('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>'), 'הגנות וניתוק אוטומטי'],
  [ico('<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>'), 'אשראי, ביט ופייבוקס'],
  [ico('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'), 'ייעוץ אישי בוואטסאפ']]
  .map(([i, t]) => `<div>${i}<span>${t}</span></div>`).join('');

// ---------- hero image ----------
if (P.length) { const h = P.find(p => p.vn === '60') || P[0]; $('#heroImg').insertAdjacentHTML('beforeend', pic(h)); }

// ---------- products ----------
const cart = {}, pick = {};
P.forEach(p => pick[p.id] = 1);
if (P.length) $('#plist').innerHTML = P.map(p => `<article class="p${p.stock ? '' : ' off'}">
<div class="pimg">${pic(p)}<span class="badge">${esc(p.v)}</span>${p.stock ? '' : '<span class="out">אזל זמנית</span>'}</div>
<div class="pb">
${p.brand ? `<div class="brand">${esc(p.brand)}</div>` : ''}
<h3>${esc(name(p))}</h3>
<div class="specs"><span>טעינה עד ${esc(p.out)}</span>${p.s ? `<span>${esc(p.s)}</span>` : ''}<span>${esc(p.a)}A</span><span>220V</span></div>
<ul>${p.use ? `<li>${esc(p.use)}</li>` : ''}<li>ניתוק אוטומטי בטעינה מלאה</li><li>מאוורר קירור והגנה מקצר</li></ul>
<div class="prow"><div class="price">${ils(p.price)}</div>
${p.stock ? `<div class="qty"><button data-d="1" data-id="${p.id}" aria-label="עוד">+</button><output id="q${p.id}">1</output><button data-d="-1" data-id="${p.id}" aria-label="פחות">−</button></div>` : ''}</div>
${p.stock ? `<button class="btn bb" data-add="${p.id}">הוספה לסל</button>`
 : `<a class="btn bl" href="${wa('היי, מתי יחזור למלאי ' + name(p) + '?')}" target="_blank" rel="noopener">עדכנו אותי כשחוזר</a>`}
</div></article>`).join('');
else if (!$('#plist').textContent.includes('לא הצלחנו')) $('#plist').innerHTML = '<p class="note">אין כרגע מוצרים להצגה.</p>';

$('#plist').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.d) { const id = b.dataset.id; pick[id] = Math.max(1, pick[id] + +b.dataset.d); $('#q' + id).textContent = pick[id]; }
  if (b.dataset.add) { const id = b.dataset.add; cart[id] = (cart[id] || 0) + pick[id]; render(); openDr(); }
});

// ---------- matcher ----------
const M = [...P.map(p => ({ k: p.id, l: p.v + (p.s ? ' / ' + p.s : '') })), { k: 'x', l: 'מתח אחר' }];
$('#seg').innerHTML = M.map(m => `<button data-k="${m.k}" aria-pressed="false">${esc(m.l)}</button>`).join('');
function showRes(k) {
  document.querySelectorAll('#seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k));
  const p = P.find(x => x.id === k);
  $('#res').innerHTML = !p
    ? `<div class="big">נבדוק בשבילכם</div><p>שלחו לנו בוואטסאפ תמונה של מדבקת הסוללה ונגיד בדיוק מה מתאים.</p><a class="btn by" href="${wa('היי, אשמח לעזרה בבחירת מטען לסוללה שלי')}" target="_blank" rel="noopener">שליחת תמונה בוואטסאפ</a>`
    : `<div class="big">${esc(name(p))}</div><p>מתח טעינה ${esc(p.out)}${p.brand ? ' · ' + esc(p.brand) : ''}. סוללה של 20Ah תיטען מ-0 למלא בכ-${Math.round(20 / p.a * 1.1 * 10) / 10} שעות.</p>`
      + (p.stock ? `<button class="btn by" data-add2="${p.id}">הוספה לסל · ${ils(p.price)}</button>` : `<p><b>אזל זמנית</b> – כתבו לנו ונעדכן כשחוזר.</p>`);
}
$('#seg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) showRes(b.dataset.k); });
$('#res').addEventListener('click', e => { const b = e.target.closest('[data-add2]'); if (b) { const id = b.dataset.add2; cart[id] = (cart[id] || 0) + 1; render(); openDr(); } });
showRes(M[0].k);

// ---------- static content ----------
const ST = [['מזמינים', 'בוחרים מטען, ממלאים כתובת ושולחים בוואטסאפ.'], ['מאשרים ומשלמים', 'חוזרים אליכם תוך דקות לאישור המחבר והתשלום.'], ['יוצאים לדרך', `הזמנה עד ${CUT} יוצאת עוד היום, ישירות מהמלאי.`], ['מקבלים', 'המטען מגיע עד הבית, מוכן לטעינה.']];
$('#steps').innerHTML = ST.map((s, i) => `<div class="st"><div class="n">${i + 1}</div><h3>${esc(s[0])}</h3><p>${esc(s[1])}</p></div>`).join('');
const F = [['איך אדע איזה מחבר יש לי?', 'צלמו את המחבר של המטען הישן או של הסוללה ושלחו לנו בוואטסאפ – נתאים לכם בדיוק. אפשר גם לבחור "לא בטוח" בהזמנה.'],
['מה ההבדל בין 48V ל-54.6V?', '48V הוא המתח הנומינלי של הסוללה (13 תאים בטור). המטען טוען אותה עד 54.6V – 4.2V לכל תא. כך גם 60V↔67.2V ו-72V↔84V.'],
['האם אפשר להשתמש במטען עם מתח אחר מהסוללה?', 'לא. מטען במתח גבוה מדי מסוכן לסוללה, ובמתח נמוך מדי לא יטען אותה עד הסוף. התאימו תמיד את המתח.'],
['כמה זמן לוקחת טעינה?', 'בערך הקיבולת באמפר-שעה חלקי זרם המטען, ועוד כ-10%. סוללה של 20Ah במטען 5A – כ-4.5 שעות.'],
['לאן אתם שולחים?', `לכל הארץ. הזמנות עד ${CUT} יוצאות באותו יום.`],
['איך משלמים?', 'באשראי (כל הכרטיסים, דרך קישור לדף סליקה מאובטח), Apple Pay, Google Pay, ביט, פייבוקס, העברה בנקאית או מזומן במסירה.']];
$('#faql').innerHTML = F.map(f => `<details><summary>${esc(f[0])}</summary><p>${esc(f[1])}</p></details>`).join('');

// ---------- cart ----------
const ids = () => Object.keys(cart).filter(k => cart[k] > 0);
const total = () => ids().reduce((s, id) => s + P.find(x => x.id === id).price * cart[id], 0);
function render() {
  let n = 0;
  $('#items').innerHTML = ids().length ? ids().map(id => { const p = P.find(x => x.id === id); n += cart[id];
    return `<div class="ci"><div><b>${esc(name(p))}</b><div class="note">${p.brand ? esc(p.brand) + ' · ' : ''}${ils(p.price)} ליחידה</div></div>
    <div class="qty"><button data-c="1" data-id="${id}" aria-label="עוד">+</button><output>${cart[id]}</output><button data-c="-1" data-id="${id}" aria-label="פחות">−</button></div></div>`; }).join('')
    : '<p class="note">הסל ריק. בחרו מטען כדי להתחיל.</p>';
  $('#tot').textContent = ils(total()); $('#cnt').textContent = n;
  buildLink();
}
$('#items').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const id = b.dataset.id; cart[id] = Math.max(0, cart[id] + +b.dataset.c); render(); });
function buildLink() {
  const v = id => $('#' + id).value.trim();
  const L = ['הזמנה חדשה מהאתר', ...ids().map(id => { const p = P.find(x => x.id === id); return `• ${name(p)}${p.brand ? ' (' + p.brand + ')' : ''} × ${cart[id]}`; }), `סה״כ: ${ils(total())}`, '',
    `שם: ${v('nm')}`, `טלפון: ${v('ph')}`, `כתובת: ${v('ad')}, ${v('ct')}`, `מחבר: ${$('#cn').value}`, `תשלום: ${$('#py').value}`];
  if (v('nt')) L.push(`הערות: ${v('nt')}`);
  $('#send').href = wa(L.join('\n'));
}
$('#f').addEventListener('input', buildLink); $('#f').addEventListener('change', buildLink);
$('#f').addEventListener('submit', e => e.preventDefault());
$('#send').addEventListener('click', e => {
  const miss = [];
  if (!ids().length) miss.push('מוצר בסל');
  if (!$('#nm').value.trim()) miss.push('שם');
  if ($('#ph').value.replace(/\D/g, '').length < 9) miss.push('טלפון תקין');
  if (!$('#ct').value.trim()) miss.push('עיר');
  if (!$('#ad').value.trim()) miss.push('כתובת');
  if (miss.length) { e.preventDefault(); $('#err').textContent = 'חסר: ' + miss.join(', '); } else $('#err').textContent = '';
});
const dr = $('#dr');
const openDr = () => { dr.classList.add('on'); document.body.style.overflow = 'hidden'; };
const closeDr = () => { dr.classList.remove('on'); document.body.style.overflow = ''; };
$('#openCart').addEventListener('click', openDr); $('#close').addEventListener('click', closeDr); $('#bg').addEventListener('click', closeDr);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDr(); });
render();
})();
