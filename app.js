/* فك الشفرة — نسخة الويب المحسّنة للموبايل
   نفس بيانات التطبيق الأصلي: localStorage key "fak-alshafra-data-v1" وبنفس الشكل. */

const LS_KEY = 'fak-alshafra-data-v1';
const LS_BACKUP = 'fak-alshafra-data-v1-backup';
const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const ROLES = ['normal','start_letters','start_numbers','end','plain'];
const ROLE_LABEL = {normal:'عادي',start_letters:'بداية حروف',start_numbers:'بداية أرقام',end:'نهاية',plain:'نص فقط'};
const DIGITS = [0,1,2,3,4,5,6,7,8,9];

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------- data ---------- */
const blankCell = () => ({letters:'',numbers:'',word:'',role:'normal'});
const blankPages = () => Array.from({length:10}, () => ({cells:Array.from({length:10}, () => Array.from({length:10}, blankCell))}));
const blankDay = (day) => ({day, pages:[...DIGITS], top:[...DIGITS], left:[...DIGITS]});
const blankData = () => ({
  pages: blankPages(),
  month: new Date().toISOString().slice(0,7),
  activeDay: new Date().getDate() > 30 ? 30 : new Date().getDate(),
  days: Array.from({length:30}, (_, i) => blankDay(i + 1)),
  settings: {theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light', tableLocked:false}
});

function normCell(raw) {
  if (typeof raw === 'string') return {...blankCell(), word: raw};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return {
      letters: typeof raw.letters === 'string' ? raw.letters : '',
      numbers: typeof raw.numbers === 'string' ? raw.numbers : '',
      word: typeof raw.word === 'string' ? raw.word : '',
      role: ROLES.includes(raw.role) ? raw.role : 'normal'
    };
  }
  return blankCell();
}
function normAxis(arr) {
  if (!Array.isArray(arr) || arr.length !== 10) return [...DIGITS];
  const out = arr.map(v => Number(v));
  return out.every(v => Number.isInteger(v) && v >= 0 && v <= 9) ? out : [...DIGITS];
}
function repair(raw) {
  const base = blankData();
  if (!raw || typeof raw !== 'object') return base;
  const data = {...base, settings:{...base.settings, ...(raw.settings || {})}};
  if (Array.isArray(raw.pages)) {
    data.pages = Array.from({length:10}, (_, p) => {
      const src = raw.pages[p];
      const page = {cells: Array.from({length:10}, () => Array.from({length:10}, blankCell))};
      if (src && Array.isArray(src.cells)) {
        for (let r = 0; r < 10; r++) {
          if (!Array.isArray(src.cells[r])) continue;
          for (let c = 0; c < 10; c++) page.cells[r][c] = normCell(src.cells[r][c]);
        }
      }
      return page;
    });
  }
  if (typeof raw.month === 'string' && /^\d{4}-\d{2}$/.test(raw.month)) data.month = raw.month;
  const d = Number(raw.activeDay);
  data.activeDay = Number.isInteger(d) && d >= 1 && d <= 30 ? d : base.activeDay;
  if (Array.isArray(raw.days) && raw.days.length === 30) {
    data.days = raw.days.map((day, i) => ({
      day: i + 1,
      pages: normAxis(day && day.pages),
      top: normAxis(day && day.top),
      left: normAxis(day && day.left)
    }));
  }
  return data;
}

let storageOk = true;
function probeStorage() {
  try {
    const k = '__probe__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch { return false; }
}

function loadData() {
  storageOk = probeStorage();
  let raw = null;
  try { raw = localStorage.getItem(LS_KEY); } catch { raw = null; }
  if (!raw) {
    const fresh = blankData();
    saveData(fresh, true);
    return fresh;
  }
  try { return repair(JSON.parse(raw)); }
  catch {
    let backup = null;
    try { backup = localStorage.getItem(LS_BACKUP); } catch {}
    if (backup) { try { return repair(JSON.parse(backup)); } catch {} }
    return blankData();
  }
}

let saveTimer = null;
function saveData(data = state.data, immediate = false) {
  const write = () => {
    let json;
    try { json = JSON.stringify(data); } catch { return; }
    try {
      const prev = localStorage.getItem(LS_KEY);
      if (prev && prev !== json) localStorage.setItem(LS_BACKUP, prev);
      localStorage.setItem(LS_KEY, json);
      storageOk = true;
      $('#storageBanner').hidden = true;
    } catch {
      storageOk = false;
      $('#storageBanner').hidden = false;
    }
  };
  clearTimeout(saveTimer);
  if (immediate) write(); else saveTimer = setTimeout(write, 180);
}

/* ---------- state ---------- */
const state = {
  data: null,
  screen: 'decode',
  mode: 'words',
  digits: [],
  entries: [],      // {kind:'word'|'empty'|'control', text, meta}
  enc: [],          // triplets added while encoding
  page: 0,
  showEmpty: false,
  tblPage: 0,
  tblShowEmpty: false,
  search: '',
  tblSearch: ''
};

const day = () => state.data.days[state.data.activeDay - 1];

/* ---------- cipher core (same maths as the app) ---------- */
function decodeTriple(triple) {
  const k = day();
  const pageIdx = k.pages.indexOf(triple[0]);
  const topIdx = k.top.indexOf(triple[1]);
  const leftIdx = k.left.indexOf(triple[2]);
  if (pageIdx < 0 || topIdx < 0 || leftIdx < 0) return {ok:false, reason:'key'};
  const cell = state.data.pages[pageIdx].cells[leftIdx][topIdx];
  const word = cell.word.trim(), letters = cell.letters.trim(), numbers = cell.numbers.trim();
  const control = cell.role === 'start_letters' ? 'letters'
    : cell.role === 'start_numbers' ? 'numbers'
    : cell.role === 'end' ? 'words' : null;
  return {ok:true, pageIdx, topIdx, leftIdx, cell, word, letters, numbers, control,
          isEmpty: word.length === 0 && letters.length === 0 && numbers.length === 0};
}
function encodeCell(pageIdx, leftIdx, topIdx) {
  const k = day();
  return [k.pages[pageIdx], k.top[topIdx], k.left[leftIdx]];
}
const cellValue = (cell) => cell.word.trim() || cell.letters.trim() || cell.numbers.trim();
const isControl = (cell) => ['start_letters','start_numbers','end'].includes(cell.role);

/* ---------- render: decode ---------- */
function renderDecode() {
  const words = state.entries.filter(e => e.kind !== 'control');
  $('#decCount').textContent = `${words.length} ${words.length === 1 ? 'كلمة' : 'كلمة'}`;

  const box = $('#decText');
  if (!words.length) {
    box.innerHTML = '<span class="empty-hint">لسه مفيش كلام. دخل ٣ أرقام تحت.</span>';
  } else {
    box.innerHTML = words.map((e, i) => {
      const text = e.kind === 'empty' ? '—' : e.text;
      return `<span class="w ${e.kind === 'empty' ? 'empty' : ''} ${i === words.length - 1 ? 'new' : ''}">${escapeHtml(text)}</span>`;
    }).join(' ');
  }

  $$('#slots .slot').forEach((slot, i) => {
    slot.querySelector('.slot-val').textContent = state.digits[i] ?? '·';
    slot.classList.toggle('is-next', i === state.digits.length);
  });

  $$('#modeSeg button').forEach(b => b.classList.toggle('is-on', b.dataset.mode === state.mode));

  const last = state.entries[state.entries.length - 1];
  const info = $('#decLast');
  if (!last || !last.meta) { info.hidden = true; }
  else { info.hidden = false; info.textContent = last.meta; }
}

function appendTriple(triple) {
  const r = decodeTriple(triple);
  const place = `صفحة ${triple[0]} · علوي ${triple[1]} · شمال ${triple[2]}`;
  if (!r.ok) {
    state.entries.push({kind:'empty', text:'—', meta:`${place} · المفاتيح مش متظبطة، الرقم ده مش موجود في مفاتيح اليوم.`});
    return {ok:false, reason:'key'};
  }
  if (r.control) {
    state.mode = r.control;
    state.entries.push({kind:'control', text:ROLE_LABEL[r.cell.role], meta:`${place} · ${ROLE_LABEL[r.cell.role]}: التحويل اتحول لـ${r.control === 'letters' ? 'حروف' : r.control === 'numbers' ? 'أرقام' : 'كلمات'}.`});
    return {ok:true, control:true};
  }
  if (r.isEmpty) {
    state.entries.push({kind:'empty', text:'—', meta:`${place} · الخانة فاضية في الجدول.`});
    return {ok:false, reason:'empty'};
  }
  const value = state.mode === 'letters' ? r.letters : state.mode === 'numbers' ? r.numbers : r.word;
  const detail = [
    r.word ? `كلمة: ${r.word}` : '',
    r.letters ? `حروف: ${r.letters}` : '',
    r.numbers ? `أرقام: ${r.numbers}` : ''
  ].filter(Boolean).join(' · ');
  state.entries.push({
    kind: value ? 'word' : 'empty',
    text: value || '—',
    meta: `${place} · ${detail || 'الخانة فاضية'}`
  });
  return {ok:true};
}

function pushDigit(d) {
  if (state.digits.length >= 3) state.digits = [];
  state.digits.push(d);
  if (state.digits.length < 3) { renderDecode(); return; }
  appendTriple([...state.digits]);
  state.digits = [];
  renderDecode();
}

/* ---------- render: encode ---------- */
function renderEncode() {
  const chips = $('#encPages');
  chips.innerHTML = DIGITS.map(p => `<button type="button" data-page="${p}" class="${state.page === p ? 'is-on' : ''}">${p}</button>`).join('');

  const nums = $('#encNums');
  if (!state.enc.length) {
    nums.innerHTML = '<span class="empty-hint">دوس على أي كلمة تحت وهيطلعلك رقمها.</span>';
  } else {
    nums.innerHTML = state.enc.map(t => `<span class="num-chip">${t.join('')}</span>`).join('');
  }
  $('#encCount').textContent = `${state.enc.length} ${state.enc.length === 1 ? 'كلمة' : 'كلمة'}`;

  const q = state.search.trim();
  const rows = [];
  const pagesToScan = q ? DIGITS : [state.page];
  for (const p of pagesToScan) {
    const cells = state.data.pages[p].cells;
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const cell = cells[r][c];
        const val = cellValue(cell);
        if (!val && !state.showEmpty) continue;
        if (q) {
          const hay = `${cell.word} ${cell.letters} ${cell.numbers}`;
          if (!hay.includes(q)) continue;
        }
        rows.push({p, r, c, cell, val});
      }
    }
  }
  $('#encListTitle').textContent = q ? `نتيجة البحث (${rows.length})` : `كلمات صفحة ${state.page}`;
  $('#encToggleEmpty').textContent = state.showEmpty ? 'إخفاء الفاضي' : 'إظهار الفاضي';

  const list = $('#encList');
  if (!rows.length) {
    list.innerHTML = `<div class="list-empty">${q ? 'مفيش كلمة بالشكل ده.' : 'الصفحة دي فاضية في الجدول.'}</div>`;
    return;
  }
  list.innerHTML = rows.map(({p, r, c, cell, val}) => {
    const triple = encodeCell(p, r, c);
    const meta = isControl(cell)
      ? `صفحة ${p} · شمال ${r} · علوي ${c}`
      : ([
          cell.letters ? `حروف ${cell.letters}` : '',
          cell.numbers ? `أرقام ${cell.numbers}` : ''
        ].filter(Boolean).join(' · ') || `صفحة ${p} · شمال ${r} · علوي ${c}`);
    return `<button type="button" class="cellrow ${val ? '' : 'is-empty'} ${isControl(cell) ? 'is-control' : ''}"
      data-add="${p},${r},${c}">
      <span class="w">${escapeHtml(val || '—')}</span>
      <span class="meta">${escapeHtml(meta)}</span>
      <span class="tri">${triple.join('')}</span>
    </button>`;
  }).join('');
}

/* ---------- render: keys ---------- */
function renderKeys() {
  $('#keyDayNum').textContent = state.data.activeDay;
  const [yy, mm] = state.data.month.split('-').map(Number);
  $('#monthLabel').textContent = `${MONTHS[mm - 1]} ${yy}`;
  const k = day();
  for (const axis of ['pages','top','left']) {
    const wrap = $(`[data-axis-grid="${axis}"]`);
    wrap.innerHTML = k[axis].map((v, i) => `
      <label>
        <input type="text" inputmode="numeric" maxlength="1" value="${v}" data-axis="${axis}" data-idx="${i}"
               aria-label="${axis === 'pages' ? 'صفحة' : axis === 'top' ? 'علوي' : 'شمال'} ${i}" />
        <span class="idx">${i}</span>
      </label>`).join('');
  }
  $('#dayList').innerHTML = state.data.days.map(d =>
    `<button type="button" data-day="${d.day}" class="${d.day === state.data.activeDay ? 'is-on' : ''}">يوم ${d.day}</button>`
  ).join('');
  $('#dayChipText').textContent = `يوم ${state.data.activeDay}`;
}

/* ---------- render: table ---------- */
function renderTable() {
  const chips = $('#tblPages');
  chips.innerHTML = DIGITS.map(p => `<button type="button" data-tpage="${p}" class="${state.tblPage === p ? 'is-on' : ''}">${p}</button>`).join('');

  const locked = !!state.data.settings.tableLocked;
  $('#lockBadge').innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>${locked ? ' مقفول' : ' مفتوح'}`;
  $('#importCard').hidden = false;
  $('#tableHint').textContent = locked
    ? 'الجدول مقفول للقراءة بس. مفيش تعديل ولا زيادة كلمات.'
    : 'الجدول لسه مش متحمّل. حمّله مرة واحدة، وبعد ما تتأكد منه بيتقفل.';

  const q = state.tblSearch.trim();
  const rows = [];
  const pagesToScan = q ? DIGITS : [state.tblPage];
  for (const p of pagesToScan) {
    const cells = state.data.pages[p].cells;
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const cell = cells[r][c];
        const val = cellValue(cell);
        if (!val && !state.tblShowEmpty) continue;
        if (q && !`${cell.word} ${cell.letters} ${cell.numbers}`.includes(q)) continue;
        rows.push({p, r, c, cell, val});
      }
    }
  }
  $('#tblListTitle').textContent = q ? `نتيجة البحث (${rows.length})` : `صفحة ${state.tblPage}`;
  $('#tblToggleEmpty').textContent = state.tblShowEmpty ? 'إخفاء الفاضي' : 'إظهار الفاضي';

  const list = $('#tblList');
  const wide = matchMedia('(min-width:900px)').matches;
  if (wide && !q) {
    const k = day();
    const cells = state.data.pages[state.tblPage].cells;
    let html = '<div class="grid-wrap"><div class="grid"><div class="gh"></div>';
    for (let c = 0; c < 10; c++) html += `<div class="gh">${k.top[c]}</div>`;
    for (let r = 0; r < 10; r++) {
      html += `<div class="gh">${k.left[r]}</div>`;
      for (let c = 0; c < 10; c++) {
        const cell = cells[r][c];
        const val = cellValue(cell);
        const title = [cell.word, cell.letters && `حروف ${cell.letters}`, cell.numbers && `أرقام ${cell.numbers}`].filter(Boolean).join(' · ');
        html += `<div class="cell ${val ? 'has' : ''} ${isControl(cell) ? 'ctrl' : ''}" title="${escapeHtml(title || 'فاضية')}">${val ? escapeHtml(val) : '·'}</div>`;
      }
    }
    html += '</div></div>';
    list.innerHTML = html;
    return;
  }
  if (!rows.length) {
    list.innerHTML = `<div class="list-empty">${q ? 'مفيش حاجة بالشكل ده.' : 'الصفحة دي فاضية.'}</div>`;
    return;
  }
  list.innerHTML = rows.map(({p, r, c, cell, val}) => {
    const triple = encodeCell(p, r, c);
    const meta = isControl(cell)
      ? `صفحة ${p} · شمال ${r} · علوي ${c}`
      : [
          `صفحة ${p}`,
          cell.letters ? `حروف ${cell.letters}` : '',
          cell.numbers ? `أرقام ${cell.numbers}` : ''
        ].filter(Boolean).join(' · ');
    return `<div class="cellrow ${val ? '' : 'is-empty'} ${isControl(cell) ? 'is-control' : ''}">
      <span class="w">${escapeHtml(val || '—')}</span>
      <span class="meta">${escapeHtml(meta)}</span>
      <span class="tri">${triple.join('')}</span>
    </div>`;
  }).join('');
}

/* ---------- screens ---------- */
function showScreen(name) {
  state.screen = name;
  $$('.screen').forEach(s => { s.hidden = s.dataset.screen !== name; });
  $$('#tabbar button').forEach(b => b.classList.toggle('is-on', b.dataset.tab === name));
  if (name === 'encode') renderEncode();
  if (name === 'keys') renderKeys();
  if (name === 'table') renderTable();
  $('#toast').hidden = true;
  window.scrollTo({top:0, behavior:'instant'});
}

function renderAll() {
  document.documentElement.dataset.theme = state.data.settings.theme === 'dark' ? 'dark' : 'light';
  renderDecode(); renderEncode(); renderKeys(); renderTable();
  $('#storageBanner').hidden = storageOk;
}

/* ---------- helpers ---------- */
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 1600);
}
async function copyText(text, okMsg) {
  if (!text) { toast('مفيش حاجة تتنقل'); return; }
  try {
    await navigator.clipboard.writeText(text);
    toast(okMsg);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast(okMsg); } catch { toast('المتصفح منع النسخ'); }
    ta.remove();
  }
}

/* ---------- code field (build-up sentence) ---------- */
const AR_DIGITS = {'٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9',
                   '۰':'0','۱':'1','۲':'2','۳':'3','۴':'4','۵':'5','۶':'6','۷':'7','۸':'8','۹':'9'};
function toLatinDigits(str) {
  return [...String(str)].map(ch => AR_DIGITS[ch] || ch).join('');
}
function showCodeErr(msg) {
  const el = $('#codeErr');
  el.textContent = msg;
  el.hidden = false;
}
function hideCodeErr() { $('#codeErr').hidden = true; }

function submitCode() {
  const input = $('#codeInput');
  const clean = toLatinDigits(input.value).replace(/[^0-9]/g, '');
  if (!clean) { showCodeErr('اكتب الكود الأول (٣ أرقام).'); input.focus(); return; }
  if (clean.length % 3 !== 0) {
    showCodeErr(`الكود لازم ٣ أرقام. اللي مكتوب دلوقتي: ${clean}`);
    input.focus();
    return;
  }
  const triples = [];
  for (let i = 0; i < clean.length; i += 3) triples.push([+clean[i], +clean[i + 1], +clean[i + 2]]);

  for (const t of triples) {
    const r = decodeTriple(t);
    if (!r.ok) {
      showCodeErr(`الكود ${t.join('')} مش متظبط مع مفاتيح اليوم. راجع المفاتيح أو اكتب كود تاني.`);
      input.focus();
      return;
    }
    if (r.isEmpty) {
      showCodeErr(`الكود ${t.join('')} مش موجود في الجدول. مفيش خانة بكود ${t.join('')}.`);
      input.focus();
      return;
    }
  }

  triples.forEach(t => appendTriple(t));
  input.value = '';
  hideCodeErr();
  renderDecode();
  input.focus();
}

$('#codeAdd').addEventListener('click', submitCode);
$('#codeInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); submitCode(); }
});
$('#codeInput').addEventListener('input', () => { if (!$('#codeErr').hidden) hideCodeErr(); });

/* ---------- events ---------- */
$('#pad').addEventListener('click', (e) => {
  const btn = e.target.closest('button'); if (!btn) return;
  const d = btn.dataset.d;
  if (d === 'clear') { state.digits = []; renderDecode(); return; }
  if (d === 'back') { state.digits.pop(); renderDecode(); return; }
  pushDigit(Number(d));
});

$('#modeSeg').addEventListener('click', (e) => {
  const btn = e.target.closest('button'); if (!btn) return;
  state.mode = btn.dataset.mode;
  renderDecode();
});

$('#decUndo').addEventListener('click', () => {
  state.entries.pop(); renderDecode();
});
$('#decClear').addEventListener('click', () => {
  state.entries = []; state.digits = []; renderDecode();
});
$('#decCopy').addEventListener('click', () => {
  const text = state.entries.filter(e => e.kind !== 'control').map(e => e.text).join(' ');
  copyText(text, 'اتنسخت');
});

$('#encPages').addEventListener('click', (e) => {
  const btn = e.target.closest('button'); if (!btn) return;
  state.page = Number(btn.dataset.page); renderEncode();
});
$('#encList').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-add]'); if (!btn) return;
  const [p, r, c] = btn.dataset.add.split(',').map(Number);
  const triple = encodeCell(p, r, c);
  state.enc.push(triple);
  renderEncode();
  toast(`اتضاف: ${triple.join(' ')}`);
});
$('#encUndo').addEventListener('click', () => { state.enc.pop(); renderEncode(); });
$('#encClear').addEventListener('click', () => { state.enc = []; renderEncode(); });
$('#encCopy').addEventListener('click', () => {
  copyText(state.enc.map(t => t.join('')).join(' '), 'اتنسخت');
});
$('#encSearch').addEventListener('input', (e) => { state.search = e.target.value; renderEncode(); });
$('#encToggleEmpty').addEventListener('click', () => { state.showEmpty = !state.showEmpty; renderEncode(); });

$('#tblPages').addEventListener('click', (e) => {
  const btn = e.target.closest('button'); if (!btn) return;
  state.tblPage = Number(btn.dataset.tpage); renderTable();
});
$('#tblSearch').addEventListener('input', (e) => { state.tblSearch = e.target.value; renderTable(); });
$('#tblToggleEmpty').addEventListener('click', () => { state.tblShowEmpty = !state.tblShowEmpty; renderTable(); });

$('#keyDayNum').addEventListener('click', () => {});
document.addEventListener('click', (e) => {
  const closeBtn = e.target.closest('[data-close]');
  if (closeBtn) { $('#' + closeBtn.dataset.close).hidden = true; }
});
$('#dayChip').addEventListener('click', () => {
  $('#dayGrid').innerHTML = state.data.days.map(d =>
    `<button type="button" data-pick="${d.day}" class="${d.day === state.data.activeDay ? 'is-on' : ''}">${d.day}</button>`
  ).join('');
  $('#daySheet').hidden = false;
});
$('#dayGrid').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-pick]'); if (!btn) return;
  state.data.activeDay = Number(btn.dataset.pick);
  saveData();
  $('#daySheet').hidden = true;
  renderAll();
  showScreen(state.screen);
});
$('#dayList').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-day]'); if (!btn) return;
  state.data.activeDay = Number(btn.dataset.day);
  saveData(); renderKeys(); renderDecode(); renderEncode(); renderTable();
});
$('#themeBtn').addEventListener('click', () => {
  state.data.settings.theme = state.data.settings.theme === 'dark' ? 'light' : 'dark';
  saveData(); renderAll();
});
function stepMonth(delta) {
  const [yy, mm] = state.data.month.split('-').map(Number);
  const d = new Date(yy, mm - 1 + delta, 1);
  state.data.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  saveData(); renderKeys();
}
$('#monthPrev').addEventListener('click', () => stepMonth(-1));
$('#monthNext').addEventListener('click', () => stepMonth(1));
$$('.key-grid').forEach(g => {});
document.addEventListener('input', (e) => {
  const input = e.target.closest('.key-grid input'); if (!input) return;
  const axis = input.dataset.axis, idx = Number(input.dataset.idx);
  const v = input.value.replace(/[^0-9]/g, '').slice(-1);
  input.value = v;
  if (v === '') return;
  day()[axis][idx] = Number(v);
  saveData();
});
$('#keyReset').addEventListener('click', () => {
  const k = day(); k.pages = [...DIGITS]; k.top = [...DIGITS]; k.left = [...DIGITS];
  saveData(); renderKeys(); toast('رجعت 0-9 بالترتيب');
});
$('#keyCopy').addEventListener('click', () => {
  const k = day();
  copyText(`الصفحات: ${k.pages.join(' ')}\nالعلوي: ${k.top.join(' ')}\nالشمال: ${k.left.join(' ')}`, 'اتنسخت');
});

$('#tabbar').addEventListener('click', (e) => {
  const btn = e.target.closest('button'); if (!btn) return;
  showScreen(btn.dataset.tab);
});

/* ---------- import / export ---------- */
function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return null;
  const split = (line) => {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { if (q && line[i+1] === '"') { cur += '"'; i++; } else q = !q; }
      else if ((ch === ',' || ch === ';') && !q) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out.map(s => s.trim());
  };
  const norm = (h) => String(h).replace(/^\uFEFF/, '').toLowerCase()
    .replace(/[\s_]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064B-\u0652]/g, '');
  const header = split(lines[0]).map(norm);
  const keyOf = (h) => {
    const t = norm(h);
    if (/^(page|pageno|pagenumber|صفحه|الصفحه|رقمالصفحه|ص)$/.test(t)) return 'page';
    if (/^(row|rownumber|صف|الصف|رقمالصف|ش|شمال)$/.test(t)) return 'row';
    if (/^(column|col|عمود|العمود|رقمالعمود|ع|علوي)$/.test(t)) return 'column';
    if (/^(letters|letter|حروف|الحروف|ح)$/.test(t)) return 'letters';
    if (/^(numbers|number|num|ارقام|الارقام|رقم|n)$/.test(t)) return 'numbers';
    if (/^(word|words|كلمه|الكلمه|نص|النص|w)$/.test(t)) return 'word';
    if (/^(role|type|نوع|دور|وظيفه|r)$/.test(t)) return 'role';
    return null;
  };
  const map = header.map(keyOf);
  if (!map.includes('page') || !map.includes('row') || !map.includes('column')) return null;
  const cells = [];
  for (const line of lines.slice(1)) {
    const cols = split(line);
    const rec = {};
    map.forEach((k, i) => { if (k) rec[k] = cols[i] || ''; });
    const page = Number(rec.page), row = Number(rec.row), column = Number(rec.column);
    if (![page, row, column].every(n => Number.isInteger(n) && n >= 0 && n <= 9)) continue;
    cells.push({page, row, column, letters: rec.letters || '', numbers: rec.numbers || '', word: rec.word || '', role: (rec.role || 'normal')});
  }
  return cells;
}

function applyCells(cells, replaceAll) {
  const data = state.data;
  if (replaceAll) data.pages = blankPages();
  let n = 0;
  for (const c of cells) {
    const role = ROLES.includes(c.role) ? c.role : 'normal';
    data.pages[c.page].cells[c.row][c.column] = {
      letters: c.letters || '', numbers: c.numbers || '', word: c.word || '', role
    };
    n++;
  }
  data.settings.tableLocked = true;
  saveData(data, true);
  return n;
}

function importPayload(text) {
  const trimmed = text.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      if (parsed.length === 10 && parsed[0] && parsed[0].cells) {
        const data = repair({...state.data, pages: parsed});
        state.data.pages = data.pages;
        state.data.settings.tableLocked = true;
        saveData(state.data, true);
        return countCells();
      }
      return applyCells(parsed.map(o => ({
        page: Number(o.page ?? o.pageIndex), row: Number(o.row), column: Number(o.column ?? o.col),
        letters: o.letters, numbers: o.numbers, word: o.word, role: o.role
      })).filter(c => [c.page, c.row, c.column].every(n => Number.isInteger(n) && n >= 0 && n <= 9)), true);
    }
    if (parsed && parsed.pages) {
      const data = repair({...state.data, ...parsed});
      state.data.pages = data.pages;
      state.data.settings.tableLocked = true;
      saveData(state.data, true);
      return countCells();
    }
    throw new Error('شكل الملف مش مفهوم');
  }
  const cells = parseCsv(trimmed);
  if (!cells) throw new Error('مفيش أعمدة صفحة/صف/عمود في الملف');
  return applyCells(cells, true);
}

function countCells() {
  let n = 0;
  for (const p of state.data.pages) for (const row of p.cells) for (const c of row) if (cellValue(c)) n++;
  return n;
}

$('#importFile').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const msg = $('#importMsg');
  try {
    const text = await file.text();
    const n = importPayload(text);
    msg.hidden = false;
    msg.textContent = `اتحمّل ${n} خانة، والجدول اتقفل.`;
    renderAll(); showScreen('table');
  } catch (err) {
    msg.hidden = false;
    msg.textContent = `مش عرفت أقرا الملف: ${err.message}`;
  } finally {
    e.target.value = '';
  }
});

$('#exportTable').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state.data, null, 1)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `fak-alshafra-${state.data.month}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('نزلت نسخة');
});
$('#exportNow').addEventListener('click', () => $('#exportTable').click());

/* ---------- boot ---------- */
state.data = loadData();
renderAll();
showScreen('decode');
