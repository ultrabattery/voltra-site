// VOLTRA – loads products & settings from Google Sheet (or data/*.csv) and runs the shop.
(async () => {
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ils = n => '₪' + Number(n).toLocaleString('he-IL');
const yes = v => /^(כן|yes|true|1|v|✓)$/i.test(String(v).trim());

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

let P = [], S = {};
try {
  const [prods, sets] = await Promise.all([load('products'), load('settings')]);
  sets.forEach(s => S[s.key] = s.value);
  P = prods.filter(p => p.voltage && (p.show === undefined || p.show === '' || yes(p.show)))
    .map((p, i) => ({ id: String(i), v: p.voltage + 'V', out: p.charge_voltage + 'V', s: p.series, a: Number(p.amps) || 5,
      price: Number(String(p.price).replace(/[^\d.]/g, '')) || 0, stock: p.in_stock === '' || yes(p.in_stock), use: p.description }));
} catch (e) {
  $('#plist').innerHTML = '<p class="note">לא הצלחנו לטעון את המוצרים. נסו לרענן את הדף.</p>';
}

// Normalize Israeli numbers: 05X… / 5X… (Sheets drops the leading 0) → 9725X…
const PHONE = (d => d.startsWith('0') ? '972' + d.slice(1) : (/^5\d{8}$/.test(d) ? '972' + d : d))(String(S.whatsapp || '').replace(/\D/g, ''));
const CUT = S.cutoff || '14:00';
const list = k => String(S[k] || '').split('|').map(x => x.trim()).filter(Boolean);
const wa = txt => `https://wa.me/${PHONE}?text=${encodeURIComponent(txt)}`;

// ---------- settings into page ----------
if (S.announcement) { $('#ann').textContent = S.announcement; $('#ann').hidden = false; }
$('#bandTxt').textContent = `הזמנות שנכנסות עד ${CUT} יוצאות באותו יום. אחרי השעה הזו – למחרת בבוקר.`;
$('#py').innerHTML = (list('payments').length ? list('payments') : ['ביט / פייבוקס', 'מזומן במסירה']).map(x => `<option>${esc(x)}</option>`).join('');
$('#cn').innerHTML = (list('connectors').length ? list('connectors') : ['לא בטוח – אשלח תמונה']).map(x => `<option>${esc(x)}</option>`).join('');
const fa = $('#waFoot'); fa.textContent = '+' + PHONE; fa.href = 'https://wa.me/' + PHONE;

// ---------- products ----------
const cart = {}, pick = {};
P.forEach(p => pick[p.id] = 1);
const name = p => `מטען ${p.v} ${p.a}A`;
if (P.length) $('#plist').innerHTML = P.map(p => `<article class="p${p.stock ? '' : ' out'}">
${p.stock ? '' : '<span class="tag">אזל זמנית</span>'}
<div class="v">${esc(p.v)} <small>/ ${esc(p.a)}A</small></div>
<div>מתח טעינה ${esc(p.out)}${p.s ? ' · לסוללות ' + esc(p.s) : ''}</div>
<ul>${p.use ? `<li>${esc(p.use)}</li>` : ''}<li>ניתוק אוטומטי בטעינה מלאה</li><li>מאוורר קירור והגנה מקצר</li></ul>
<div class="price">${ils(p.price)}</div>
${p.stock ? `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
<div class="qty"><button data-d="-1" data-id="${p.id}" aria-label="פחות">−</button><output id="q${p.id}">1</output><button data-d="1" data-id="${p.id}" aria-label="עוד">+</button></div>
<button class="btn bb" data-add="${p.id}" style="flex:1">הוספה לסל</button></div>`
 : `<a class="btn bo" href="${wa('היי, מתי יחזור למלאי ' + name(p) + '?')}" target="_blank" rel="noopener">עדכנו אותי כשחוזר</a>`}
</article>`).join('');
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
    ? `<div class="big">נבדוק בשבילך</div><p>שלחו לנו בוואטסאפ תמונה של מדבקת הסוללה ונגיד בדיוק מה מתאים.</p><a class="btn by" href="${wa('היי, אשמח לעזרה בבחירת מטען לסוללה שלי')}" target="_blank" rel="noopener">שליחת תמונה בוואטסאפ</a>`
    : `<div class="big">${esc(name(p))}</div><p>מתח טעינה ${esc(p.out)}. סוללה של 20Ah תיטען מ-0 למלא בכ-${Math.round(20 / p.a * 1.1 * 10) / 10} שעות.</p>`
      + (p.stock ? `<button class="btn by" data-add2="${p.id}">הוספה לסל</button>` : `<p><b>אזל זמנית</b> – כתבו לנו ונעדכן כשחוזר.</p>`);
}
$('#seg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) showRes(b.dataset.k); });
$('#res').addEventListener('click', e => { const b = e.target.closest('[data-add2]'); if (b) { const id = b.dataset.add2; cart[id] = (cart[id] || 0) + 1; render(); openDr(); } });
showRes(M[0].k);

// ---------- static content ----------
const ST = [['מזמינים', 'בוחרים מטען, ממלאים כתובת ושולחים בוואטסאפ.'], ['מאשרים', 'חוזרים אליך תוך דקות לאישור המחבר ומועד ההגעה.'], ['יוצאים לדרך', `הזמנה עד ${CUT} יוצאת עוד היום, ישירות מהמלאי.`], ['מקבלים', 'המטען מגיע עד הבית ומשלמים במסירה או מראש.']];
$('#steps').innerHTML = ST.map(s => `<div class="st"><h3>${esc(s[0])}</h3><p>${esc(s[1])}</p></div>`).join('');
const F = [['איך אדע איזה מחבר יש לי?', 'צלמו את המחבר של המטען הישן או של הסוללה ושלחו לנו בוואטסאפ – נתאים לכם בדיוק. אפשר גם לבחור "לא בטוח" בהזמנה.'],
['מה ההבדל בין 48V ל-54.6V?', '48V הוא המתח הנומינלי של הסוללה (13 תאים בטור). המטען טוען אותה עד 54.6V – 4.2V לכל תא. כך גם 60V↔67.2V ו-72V↔84V.'],
['האם אפשר להשתמש במטען עם מתח אחר מהסוללה?', 'לא. מטען במתח גבוה מדי מסוכן לסוללה, ובמתח נמוך מדי לא יטען אותה עד הסוף. התאימו תמיד את המתח.'],
['כמה זמן לוקחת טעינה?', 'בערך הקיבולת באמפר-שעה חלקי זרם המטען, ועוד כ-10%. סוללה של 20Ah במטען 5A – כ-4.5 שעות.'],
['לאן אתם שולחים?', `לכל הארץ. הזמנות עד ${CUT} יוצאות באותו יום.`],
['איך משלמים?', (list('payments').join(', ') || 'ביט, פייבוקס או מזומן במסירה') + '.']];
$('#faql').innerHTML = F.map(f => `<details><summary>${esc(f[0])}</summary><p>${esc(f[1])}</p></details>`).join('');

// ---------- cart ----------
const ids = () => Object.keys(cart).filter(k => cart[k] > 0);
const total = () => ids().reduce((s, id) => s + P.find(x => x.id === id).price * cart[id], 0);
function render() {
  let n = 0;
  $('#items').innerHTML = ids().length ? ids().map(id => { const p = P.find(x => x.id === id); n += cart[id];
    return `<div class="ci"><div><b>${esc(name(p))}</b><div class="note" style="margin:0">${ils(p.price)} ליחידה</div></div>
    <div class="qty"><button data-c="-1" data-id="${id}" aria-label="פחות">−</button><output>${cart[id]}</output><button data-c="1" data-id="${id}" aria-label="עוד">+</button></div></div>`; }).join('')
    : '<p class="note">הסל ריק. בחרו מטען כדי להתחיל.</p>';
  $('#tot').textContent = ils(total()); $('#cnt').textContent = n;
  buildLink();
}
$('#items').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const id = b.dataset.id; cart[id] = Math.max(0, cart[id] + +b.dataset.c); render(); });
function buildLink() {
  const v = id => $('#' + id).value.trim();
  const L = ['הזמנה חדשה מהאתר', ...ids().map(id => `• ${name(P.find(x => x.id === id))} × ${cart[id]}`), `סה״כ: ${ils(total())}`, '',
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
