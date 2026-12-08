'use strict';
/* مشكاة العارفين — قرآن وأذكار وأهل البيت، كل حاجة بمصدرها */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return AR(Math.floor(s / 60)) + ':' + AR(String(s % 60).padStart(2, '0')); };

const RECITERS = [
  { id: 'kazimi', name: 'عامر الكاظمي', base: 'https://yahosein.net/quran/mp3/1/kazimi/kazimi', pad: 3 },
  { id: 'sarraf', name: 'مصطفى الصراف', base: 'https://yahosein.net/quran/mp3/1/mostafasaraf/mostafasaraf', pad: 3 },
  { id: 'hamdan', name: 'حسين حمدان', base: 'https://yahosein.net/quran/mp3/1/hamdan/hamdan', pad: 3 },
  { id: 'fatimi', name: 'السيد مرتضى سادات فاطمي', base: 'https://yahosein.net/quran/mp3/1/fatimi/fatimi', pad: 3 },
  { id: 'panahitosi', name: 'جواد بناهي طوسي', base: 'https://yahosein.net/quran/mp3/1/panahitosi/panahitosi', pad: 3 }
];

const LOCAL = new Set([1, 36, 55, 67, 97, 103, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]);
const DEF = { theme: 'green', font: 19, reciter: 'kazimi', vol: 90, speed: 1, fx: 'off', lastSurah: 1, tasbih: { id: 'subhan', step: 0, count: 0, target: 33 } };
const S = Object.assign({}, DEF, JSON.parse(localStorage.getItem('mishkat.settings') || '{}'));
const saveS = () => localStorage.setItem('mishkat.settings', JSON.stringify(S));

const cache = {};
async function data(name) {
  if (cache[name]) return cache[name];
  const r = await fetch('./data/' + name + '.json?v=26');
  if (!r.ok) throw new Error('data ' + name);
  cache[name] = await r.json();
  return cache[name];
}

/* ---------- audio ---------- */
const audio = $('#audio');
let actx = null, srcNode = null, gainNode = null, eqLow = null, eqHigh = null, fxOk = false, fxChecked = false;
let queue = [], qi = -1, playingKind = 'surah';

function trackUrl(item) {
  if (item.kind === 'surah') {
    if (LOCAL.has(+item.n)) return './audio/' + String(item.n).padStart(3, '0') + '.mp3';
    const r = RECITERS.find(x => x.id === (item.reciter || S.reciter)) || RECITERS[0];
    return r.base + String(item.n).padStart(r.pad, '0') + '.mp3';
  }
  return item.url;
}
function buildFx() {
  if (actx) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  actx = new Ctx();
  srcNode = actx.createMediaElementSource(audio);
  gainNode = actx.createGain();
  eqLow = actx.createBiquadFilter(); eqLow.type = 'lowshelf'; eqLow.frequency.value = 180;
  eqHigh = actx.createBiquadFilter(); eqHigh.type = 'highshelf'; eqHigh.frequency.value = 3200;
  const comp = actx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.knee.value = 22; comp.ratio.value = 3.2; comp.attack.value = .004; comp.release.value = .22;
  srcNode.connect(eqLow); eqLow.connect(eqHigh); eqHigh.connect(comp); comp.connect(gainNode); gainNode.connect(actx.destination);
  applyFx();
}
function applyFx() {
  if (!gainNode) return;
  const on = S.fx !== 'off';
  gainNode.gain.value = on ? Math.min(2.2, (S.vol / 100) * 1.75) : (S.vol / 100);
  eqLow.gain.value = on ? 4.5 : 0;
  eqHigh.gain.value = on ? 2.5 : 0;
}
async function corsOk(url) {
  try {
    const r = await fetch(url, { method: 'GET', headers: { Range: 'bytes=0-1' }, mode: 'cors' });
    return r.ok || r.status === 206;
  } catch (e) { return false; }
}
async function prepareFx(url) {
  if (fxChecked) return fxOk;
  fxChecked = true;
  fxOk = await corsOk(url);
  return fxOk;
}

function playItem(item, list) {
  if (list) queue = list;
  qi = queue.findIndex(x => x.id === item.id);
  if (qi < 0) { queue = [item]; qi = 0; }
  const it = queue[qi];
  playingKind = it.kind;
  ytMode = false; document.body.classList.remove('yt-on'); if ($('#yt-wrap')) $('#yt-wrap').hidden = true; if (ytPoll) { clearInterval(ytPoll); ytPoll = null; }
  $('#player').hidden = false;
  $('#pl-title').textContent = it.title;
  $('#pl-sub').textContent = it.sub || '';
  const url = trackUrl(it);
  const useFx = S.fx !== 'off';
  prepareFx(url).then(ok => {
    audio.crossOrigin = (useFx && ok) ? 'anonymous' : null;
    audio.src = url;
    if (useFx && ok) { buildFx(); try { actx.resume(); } catch (e) {} }
    audio.playbackRate = S.speed || 1;
    audio.volume = Math.min(1, S.vol / 100);
    applyFx();
    audio.play().catch(() => setState('اضغط تشغيل'));
    $('#pl-state').textContent = (useFx ? (ok ? 'تأثير الصوت شغّال' : 'المصدر مش بيسمح بالتأثير') : '');
  });
  localStorage.setItem('mishkat.lastPlay', JSON.stringify({ kind: it.kind, id: it.id }));
  markPlaying();
}

/* ===== مشغّل يوتيوب جوه التطبيق ===== */
let YTP = null, ytMode = false, ytPoll = null, ytQ = [], ytI = -1;
function ytFrame(track) {
  const host = document.getElementById('yt-host');
  if (!host) return;
  const src = 'https://www.youtube-nocookie.com/embed/' + track.vid +
    '?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1&origin=' + encodeURIComponent(location.origin);
  host.innerHTML = '<iframe src="' + src + '" title="' + (track.title || '').replace(/"/g, '') +
    '" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>';
}
function ytShow(track, list) {
  if (list) ytQ = list;
  ytI = ytQ.findIndex(t => t.vid === track.vid);
  if (ytI < 0) { ytQ = [track]; ytI = 0; }
  ytMode = true;
  document.body.classList.add('yt-on');
  try { audio.pause(); } catch (e) {}
  $('#yt-wrap').hidden = false;
  $('#player').hidden = false;
  $('#pl-title').textContent = track.title;
  $('#pl-sub').textContent = track.radood + (track.date ? ' · ' + AR(track.date) : '');
  $('#pl-state').textContent = 'شغّال جوه التطبيق';
  ytFrame(track);
  $('#pl-toggle').innerHTML = '<svg class="ic"><use href="#i-pause"/></svg>';
  $('#pl-fill').style.width = '0%';
  $('#pl-time').textContent = '٠:٠٠';
  $('#pl-dur').textContent = '—';
  markRows();
}
function ytNext() { if (ytI + 1 < ytQ.length) { ytI++; ytShow(ytQ[ytI]); } }
function ytPrev() { if (ytI > 0) { ytI--; ytShow(ytQ[ytI]); } }
function markRows() {
  const cur = ytQ[ytI];
  $$('.trk').forEach(r => {
    const on = cur && r.dataset.vid === cur.vid;
    r.classList.toggle('on', !!on);
    const b = r.querySelector('.pbtn');
    if (b) b.innerHTML = '<svg class="ic"><use href="#' + (on ? 'i-pause' : 'i-play') + '"/></svg>';
    const bar = r.querySelector('.tprog i');
    if (bar && !on) bar.style.width = '0%';
  });
}
function markPlaying() {
  const it = queue[qi];
  $('#pl-toggle').innerHTML = '<svg class="ic"><use href="#' + (audio.paused ? 'i-play' : 'i-pause') + '"/></svg>';
  if (it) $('#pl-sub').textContent = it.sub || '';
}
function setState(t) { $('#pl-state').textContent = t; }
function togglePlay() {
  if (ytMode) { const cur = ytQ[ytI]; if (cur) ytShow(cur); return; }
  if (!audio.src) { const last = queue[qi]; if (last) playItem(last); return; }
  if (audio.paused) audio.play().catch(() => {}); else audio.pause();
}
audio.addEventListener('play', markPlaying);
audio.addEventListener('pause', markPlaying);
audio.addEventListener('timeupdate', () => {
  const d = audio.duration || 0;
  $('#pl-fill').style.width = d ? (audio.currentTime / d * 100) + '%' : '0%';
  $('#pl-time').textContent = fmt(audio.currentTime);
  $('#pl-dur').textContent = fmt(d);
});
audio.addEventListener('ended', () => { if (qi + 1 < queue.length) { qi++; playItem(queue[qi]); } else markPlaying(); });
audio.addEventListener('error', () => setState('مش قادر يشغّل الصوت'));
$('#pl-toggle').addEventListener('click', togglePlay);
$('#pl-prev').addEventListener('click', () => { if (ytMode) { ytPrev(); return; } if (qi > 0) { qi--; playItem(queue[qi]); } });
$('#pl-next').addEventListener('click', () => { if (ytMode) { ytNext(); return; } if (qi + 1 < queue.length) { qi++; playItem(queue[qi]); } });
$('#pl-bar').addEventListener('click', e => {
  const r = e.currentTarget.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width;
  if (audio.duration) audio.currentTime = Math.max(0, Math.min(1, x)) * audio.duration;
});

/* ---------- helpers ---------- */
function head(title, sub) {
  const d = el('div', 'page-head');
  d.appendChild(el('h1', 'page-title', title));
  if (sub) d.appendChild(el('p', 'page-sub', sub));
  d.appendChild(el('div', 'orn'));
  return d;
}
function row(o) {
  const a = el('a', 'row');
  a.href = o.href || '#/';
  if (o.num != null) a.appendChild(el('div', 'num', o.num));
  const t = el('div', 'txt');
  t.appendChild(el('div', 't1', o.t1));
  if (o.t2) t.appendChild(el('div', 't2', o.t2));
  a.appendChild(t);
  if (o.badge) a.appendChild(el('span', 'badge', o.badge));
  a.appendChild(el('span', 'chev', '›'));
  return a;
}
function paper(title, src, body, cls) {
  const p = el('div', 'paper');
  p.appendChild(el('h3', '', title));
  if (src) p.appendChild(el('p', 'src', src));
  const b = el('div', 'body' + (cls ? ' ' + cls : ''), body);
  p.appendChild(b);
  return p;
}
function sheet(title, node) {
  const wrap = el('div', 'sheet');
  const box = el('div', 'box');
  const hd = el('div', 'hd');
  hd.appendChild(el('b', '', title));
  const x = el('button', 'icon-btn sm', '✕');
  x.addEventListener('click', () => wrap.remove());
  hd.appendChild(x);
  box.appendChild(hd);
  box.appendChild(node);
  wrap.appendChild(box);
  wrap.addEventListener('click', e => { if (e.target === wrap) wrap.remove(); });
  document.body.appendChild(wrap);
  return wrap;
}

/* ---------- screens ---------- */
const VIEW = $('#view');

async function home() {
  VIEW.innerHTML = '';
  const arch = el('div', 'arch');
  arch.appendChild(el('div', 'bism', 'بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ'));
  const ay = el('div', 'ayah', '—');
  arch.appendChild(ay);
  arch.appendChild(el('div', 'ref', ''));
  VIEW.appendChild(arch);
  if (S.read && S.read.n) {
    const card = el('a', 'resume');
    card.href = '#/surah/' + S.read.n;
    card.innerHTML = '<svg class="ic"><use href="#i-quran"/></svg><span class="rt"><b>كمّلي وردك</b><i>سورة ' + S.read.name + '</i></span>';
    VIEW.appendChild(card);
  }
  data('quran').then(q => {
    const pool = [[1, 1], [2, 255], [24, 35], [13, 28], [94, 5], [2, 152], [3, 139], [65, 3], [39, 53], [57, 4]];
    const day = Math.floor(Date.now() / 86400000) % pool.length;
    const [s, a] = pool[day];
    const su = q.surahs[s - 1];
    ay.textContent = su.ayahs[a - 1];
    arch.querySelector('.ref').textContent = 'سورة ' + su.name + ' — آية ' + AR(a);
  }).catch(() => { ay.textContent = '﴿ أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ ﴾'; });

  const g = el('div', 'grid');
  const tiles = [
    ['/quran', 'i-quran', 'القرآن الكريم', '٥ قرّاء — تلاوة كاملة', 'wide'],
    ['/adhkar', 'i-beads', 'الأذكار', 'عدّاد لكل ذكر'],
    ['/duas', 'i-dua', 'أدعية وزيارات', 'كميل، عاشوراء، التوسّل'],
    ['/sahifa', 'i-book', 'الصحيفة السجادية', 'أدعية الإمام زين العابدين'],
    ['/kafi', 'i-hadith', 'أحاديث أهل البيت', 'من الكافي'],
    ['/nahj', 'i-book', 'نهج البلاغة', 'الإمام علي عليه السلام'],
    ['/stories', 'i-story', 'قصص', 'من القرآن'],
    ['/tibb', 'i-tibb', 'الطب والشفاء', 'آيات وأدعية'],
    ['/radood', 'i-mic', 'رواديد', 'سيد سلام، الخاقاني، باسم'],
    ['/tasbih', 'i-rings', 'المسبحة', 'تسبيح الزهراء والعدّاد'],
    ['/prayer', 'i-prayer', 'مواقيت الصلاة', 'المنصورة — والقبلة'],
    ['/settings', 'i-gear', 'الإعدادات', 'الصوت، الخط، المصادر']
  ];
  tiles.forEach(([href, ic, t, s, wide]) => {
    const a = el('a', 'tile' + (wide ? ' wide' : ''));
    a.href = '#' + href;
    a.innerHTML = '<svg class="ic"><use href="#' + ic + '"/></svg>';
    const txt = el('div', 'txt');
    txt.appendChild(el('b', '', t));
    txt.appendChild(el('span', '', s));
    a.appendChild(txt);
    const glow = el('div', 'glow'); a.appendChild(glow);
    g.appendChild(a);
  });
  VIEW.appendChild(g);
  VIEW.appendChild(el('p', 'note', 'كل نص هنا من كتاب معروف ومكتوب مصدره تحته. مفيش حديث أو نسبة من غير مصدر.'));
  try {
    const h = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
    $('#hijri').textContent = h.replace(/\s*هـ\s*$/,'') + ' هـ';
  } catch (e) { $('#hijri').textContent = ''; }
}

async function quran() {
  VIEW.innerHTML = '';
  VIEW.appendChild(head('القرآن الكريم', '١١٤ سورة — اختاري القارئ وابدئي. الصوت بيتحمّل من موقع يا حسين.'));
  const chips = el('div', 'chips');
  RECITERS.forEach(r => {
    const b = el('button', 'chip' + (r.id === S.reciter ? ' on' : ''), r.name);
    b.addEventListener('click', () => { S.reciter = r.id; saveS(); quran(); });
    chips.appendChild(b);
  });
  VIEW.appendChild(chips);
  const search = el('div', 'search');
  search.innerHTML = '<span style="color:var(--ink-3)">⌕</span>';
  const inp = el('input'); inp.placeholder = 'دوّري على سورة…';
  search.appendChild(inp);
  VIEW.appendChild(search);
  const list = el('div', 'list');
  VIEW.appendChild(list);
  const q = await data('quran');
  const draw = (f = '') => {
    list.innerHTML = '';
    q.surahs.filter(s => !f || s.name.includes(f) || s.en.toLowerCase().includes(f.toLowerCase()) || String(s.n) === f)
      .forEach(s => {
        const r = row({ href: '#/surah/' + s.n, num: AR(s.n), t1: 'سورة ' + s.name, t2: s.type === 'Meccan' ? 'مكية · ' + AR(s.ayahs.length) + ' آية' : 'مدنية · ' + AR(s.ayahs.length) + ' آية', badge: LOCAL.has(s.n) ? 'بدون نت' : null });
        list.appendChild(r);
      });
  };
  inp.addEventListener('input', () => draw(inp.value.trim()));
  draw();
}

async function surah(n) {
  n = +n;
  VIEW.innerHTML = '';
  const q = await data('quran');
  const s = q.surahs[n - 1];
  const rec = RECITERS.find(r => r.id === S.reciter) || RECITERS[0];
  const local = LOCAL.has(n);
  VIEW.appendChild(head('سورة ' + s.name, (s.type === 'Meccan' ? 'مكية' : 'مدنية') + ' · ' + AR(s.ayahs.length) + ' آية · بصوت ' + rec.name + (local ? ' · محفوظة على جهازك' : '')));
  const tools = el('div', 'dua-tools');
  const play = el('button', 'btn solid', '▶ اسمعي السورة');
  play.addEventListener('click', () => {
    const list = q.surahs.map(x => ({ id: 's' + x.n, kind: 'surah', n: x.n, title: 'سورة ' + x.name, sub: rec.name }));
    playItem(list[n - 1], list);
  });
  tools.appendChild(play);
  const all = el('a', 'btn ghost'); all.href = '#/quran'; all.textContent = 'كل السور';
  tools.appendChild(all);
  const mark = el('button', 'btn ghost', 'علّمي وقفتي هنا');
  mark.addEventListener('click', () => {
    S.read = { n: n, name: s.name, at: Date.now() };
    saveS();
    toast('اتحفظ وردك: سورة ' + s.name);
  });
  tools.appendChild(mark);
  VIEW.appendChild(tools);
  const rd = el('div', 'reader');
  const p = el('div', 'paper');
  p.appendChild(el('h3', '', 'سورة ' + s.name));
  p.appendChild(el('p', 'src', 'النص: المصحف الشريف (رواية حفص عن عاصم) — الصوت: ' + rec.name + ' — يا حسين'));
  const body = el('div', 'body ayah');
  s.ayahs.forEach((a, i) => {
    body.appendChild(document.createTextNode(a + ' '));
    body.appendChild(el('span', 'ayah-mark', '﴿' + AR(i + 1) + '﴾'));
    body.appendChild(document.createTextNode(' '));
  });
  p.appendChild(body);
  rd.appendChild(p);
  VIEW.appendChild(rd);
  window.scrollTo(0, 0);
}

async function adhkar() {
  VIEW.innerHTML = '';
  VIEW.appendChild(head('الأذكار', 'اضغطي على الذكر عشان تعدّيه. العدّاد بيتحفظ على موبايلك.'));
  const c = await data('content');
  const counts = JSON.parse(localStorage.getItem('mishkat.counts') || '{}');
  c.adhkar.forEach(d => {
    const box = el('div', 'dhikr');
    box.appendChild(el('div', 'txt', d.text));
    box.appendChild(el('div', 'src', d.source));
    const btn = el('button', 'count-btn', 'اضغطي للعدّ · ' + AR(counts[d.id] || 0) + ' / ' + AR(d.repeat || 1));
    if ((counts[d.id] || 0) >= (d.repeat || 1)) btn.classList.add('done');
    btn.addEventListener('click', () => {
      counts[d.id] = (counts[d.id] || 0) + 1;
      localStorage.setItem('mishkat.counts', JSON.stringify(counts));
      const done = counts[d.id] >= (d.repeat || 1);
      btn.textContent = done ? 'تمّ ✓ · ' + AR(counts[d.id]) : 'اضغطي للعدّ · ' + AR(counts[d.id]) + ' / ' + AR(d.repeat || 1);
      btn.classList.toggle('done', done);
      if (navigator.vibrate) navigator.vibrate(12);
    });
    box.appendChild(btn);
    VIEW.appendChild(box);
  });
}


/* ===== المفضلة والمشاركة ===== */
const FAV_KEY = 'mishkat.favs';
const getFavs = () => { try { return JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); } catch (e) { return []; } };
const setFavs = a => localStorage.setItem(FAV_KEY, JSON.stringify(a));
const isFav = (k, id) => getFavs().some(f => f.key === k + ':' + id);
function toggleFav(k, id, title, sub, href) {
  let a = getFavs();
  const key = k + ':' + id;
  if (a.some(f => f.key === key)) { a = a.filter(f => f.key !== key); toast('اتشال من المفضلة'); }
  else { a.unshift({ key, kind: k, id, title, sub: sub || '', href: href || '' }); toast('اتحفظ في المفضلة'); }
  setFavs(a);
  return isFav(k, id);
}
function favBtn(k, id, title, sub, href) {
  const b = el('button', 'favbtn');
  const paint = () => {
    const on = isFav(k, id);
    b.classList.toggle('on', on);
    b.innerHTML = '<svg class="ic"><use href="#' + (on ? 'i-star-fill' : 'i-star') + '"/></svg> ' + (on ? 'في المفضلة' : 'أضيفي للمفضلة');
  };
  paint();
  b.addEventListener('click', () => { toggleFav(k, id, title, sub, href); paint(); });
  return b;
}
function shareBtn(title, url) {
  const b = el('button', 'favbtn');
  b.innerHTML = '<svg class="ic"><use href="#i-share"/></svg> مشاركة';
  b.addEventListener('click', async () => {
    const u = url || location.href;
    try {
      if (navigator.share) await navigator.share({ title, text: title, url: u });
      else { await navigator.clipboard.writeText(title + ' — ' + u); toast('اتنسخ اللينك'); }
    } catch (e) {}
  });
  return b;
}
function favs() {
  VIEW.innerHTML = '';
  VIEW.appendChild(head('المفضلة', 'كل اللي حفظتيه في مكان واحد.'));
  const a = getFavs();
  if (!a.length) {
    VIEW.appendChild(el('p', 'empty', 'لسه مفيش حاجة في المفضلة. اضغطي النجمة في أي دعاء أو زيارة وهو هيظهر هنا.'));
    return;
  }
  const list = el('div', 'list');
  a.forEach(f => {
    const r = row({ href: f.href || '#/', num: '★', t1: f.title, t2: f.sub });
    const del = el('button', 'favdel');
    del.textContent = '✕';
    del.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); setFavs(getFavs().filter(x => x.key !== f.key)); favs(); });
    r.appendChild(del);
    list.appendChild(r);
  });
  VIEW.appendChild(list);
}

async function duas() {
  VIEW.innerHTML = '';
  VIEW.appendChild(head('أدعية وزيارات', 'نصوص كاملة بمصدرها.'));
  const ds = await data('duas');
  const list = el('div', 'list');
  ds.forEach(d => list.appendChild(row({ href: '#/dua/' + d.id, num: '﷽', t1: d.title, t2: d.sub })));
  VIEW.appendChild(list);
}

async function dua(id) {
  VIEW.innerHTML = '';
  const ds = await data('duas');
  const d = ds.find(x => x.id === id) || ds[0];
  VIEW.appendChild(head(d.title, d.sub));
  const acts = el('div', 'actrow');
  acts.appendChild(favBtn('dua', d.id, d.title, d.sub, '#/dua/' + d.id));
  acts.appendChild(shareBtn(d.title));
  VIEW.appendChild(acts);
  const rd = el('div', 'reader');
  rd.appendChild(paper(d.title, 'المصدر: ' + d.source, d.text));
  VIEW.appendChild(rd);
  VIEW.appendChild(el('p', 'note', 'النص منقول زي ما هو من المصدر المذكور.'));
  window.scrollTo(0, 0);
}

async function sahifa() {
  VIEW.innerHTML = '';
  VIEW.appendChild(head('الصحيفة السجادية', 'أدعية الإمام علي بن الحسين زين العابدين عليه السلام — ٥٠ دعاءً.'));
  const items = await data('sahifa');
  const list = el('div', 'list');
  items.forEach((d, i) => list.appendChild(row({ href: '#/sahifa/' + i, num: AR(d.n), t1: d.title ? d.title.slice(0, 64) : 'الدعاء ' + AR(d.n), t2: 'الدعاء ' + AR(d.n) })));
  VIEW.appendChild(list);
}

async function sahifaOne(i) {
  VIEW.innerHTML = '';
  const items = await data('sahifa');
  const d = items[+i] || items[0];
  VIEW.appendChild(head('الدعاء ' + AR(d.n), d.title.slice(0, 90)));
  const rd = el('div', 'reader');
  rd.appendChild(paper('الدعاء ' + AR(d.n), 'المصدر: الصحيفة السجادية — الإمام زين العابدين عليه السلام', d.text));
  VIEW.appendChild(rd);
  window.scrollTo(0, 0);
}

async function kafi() {
  VIEW.innerHTML = '';
  VIEW.appendChild(head('أحاديث أهل البيت', 'من كتاب الكافي — كتاب العقل والجهل، للشيخ الكليني.'));
  const had = await data('kafi');
  const list = el('div', 'list');
  had.forEach(h => {
    const a = el('div', 'row'); a.style.alignItems = 'flex-start';
    a.appendChild(el('div', 'num', AR(h.n)));
    const t = el('div', 'txt');
    const body = el('div', 't1', h.text);
    body.style.fontFamily = 'var(--naskh)'; body.style.fontSize = '16px'; body.style.lineHeight = '1.9';
    body.style.display = '-webkit-box'; body.style.webkitLineClamp = '4'; body.style.webkitBoxOrient = 'vertical'; body.style.overflow = 'hidden';
    t.appendChild(body);
    t.appendChild(el('div', 't2', 'الكافي — كتاب العقل والجهل، الحديث ' + AR(h.n)));
    a.appendChild(t);
    a.addEventListener('click', () => {
      const open = body.style.webkitLineClamp === 'unset';
      body.style.webkitLineClamp = open ? '4' : 'unset';
    });
    list.appendChild(a);
  });
  VIEW.appendChild(list);
  VIEW.appendChild(el('p', 'note', 'اضغطي على الحديث يتفتح كله. النصوص منقولة من نسخة الكتاب على ويكي مصدر.'));
}

async function nahj() {
  VIEW.innerHTML = '';
  VIEW.appendChild(head('نهج البلاغة', 'كلام الإمام علي عليه السلام — اختيار الشريف الرضي.'));
  const n = await data('nahj');
  const list = el('div', 'list');
  list.appendChild(row({ href: '#/nahj/khotba', num: '١', t1: n.khotba.title, t2: 'خطبة' }));
  n.hikam.forEach((h, i) => {
    const a = el('div', 'row'); a.style.alignItems = 'flex-start';
    a.appendChild(el('div', 'num', AR(i + 1)));
    const t = el('div', 'txt');
    const b = el('div', 't1', h); b.style.fontFamily = 'var(--naskh)'; b.style.fontSize = '16px'; b.style.lineHeight = '1.9';
    t.appendChild(b);
    t.appendChild(el('div', 't2', 'من حكم أمير المؤمنين عليه السلام'));
    a.appendChild(t);
    list.appendChild(a);
  });
  VIEW.appendChild(list);
}

async function nahjOne(which) {
  const n = await data('nahj');
  VIEW.innerHTML = '';
  if (which === 'khotba') {
    VIEW.appendChild(head(n.khotba.title, 'نهج البلاغة — الإمام علي عليه السلام'));
    const rd = el('div', 'reader');
    rd.appendChild(paper(n.khotba.title, 'المصدر: نهج البلاغة، تحقيق صبحي الصالح', n.khotba.text));
    VIEW.appendChild(rd);
  }
  window.scrollTo(0, 0);
}

async function stories() {
  VIEW.innerHTML = '';
  VIEW.appendChild(head('قصص', 'قصص من القرآن الكريم — كل قصة بآياتها.'));
  const c = await data('content');
  const list = el('div', 'list');
  c.stories.forEach(s => list.appendChild(row({ href: '#/story/' + s.id, num: '❖', t1: s.title, t2: s.sub })));
  VIEW.appendChild(list);
}

async function story(id) {
  VIEW.innerHTML = '';
  const c = await data('content');
  const s = c.stories.find(x => x.id === id) || c.stories[0];
  VIEW.appendChild(head(s.title, s.sub));
  const rd = el('div', 'reader');
  s.parts.forEach(p => rd.appendChild(paper(p.title || s.title, p.ref, p.text, p.cls)));
  VIEW.appendChild(rd);
  window.scrollTo(0, 0);
}

async function tibb() {
  VIEW.innerHTML = '';
  VIEW.appendChild(head('الطب والشفاء', 'آيات الشفاء وأدعية العافية، وفصول من الرسالة الذهبية للإمام الرضا عليه السلام.'));
  const c = await data('content');
  const rd = el('div', 'reader');
  c.tibb.forEach(t => rd.appendChild(paper(t.title, t.source, t.text)));
  VIEW.appendChild(rd);
  if (c.risala) {
    VIEW.appendChild(head('من الرسالة الذهبية', 'الإمام علي بن موسى الرضا عليه السلام — فصول في حفظ الصحة، بنصّها وصفحتها.'));
    const r2 = el('div', 'reader');
    c.risala.forEach(t => r2.appendChild(paper(t.title, t.source, t.text)));
    VIEW.appendChild(r2);
    VIEW.appendChild(el('p', 'note', c.risalaNote));
  }
  VIEW.appendChild(el('p', 'note', c.tibbNote));
}

async function radood() {
  VIEW.innerHTML = '';
  VIEW.appendChild(head('رواديد', 'قصائد من القنوات الرسمية — بتشتغل جوه التطبيق من غير ما تخرجي.'));

  const CATS = [
    ['albums', 'ألبومات'], ['new', 'أحدث الإصدارات'], ['all', 'الكل'],
    ['husayni', 'حسيني'], ['sad', 'حزين'], ['madih', 'مدح وفرح']
  ];
  const catOf = t => {
    const x = (t.title + ' ' + (t.occasion || '')).toLowerCase();
    if (/حزن|حزين|دمع|بكاء|نياح|نوحة/.test(x)) return 'sad';
    if (/حسين|كربلاء|عاشور|عباس|زينب|أربعين|علي_الأكبر/.test(x)) return 'husayni';
    if (/مدح|فرح|عيد|زفاف|مولد/.test(x)) return 'madih';
    return 'husayni';
  };

  const tr = await data('radood');
  tr.forEach(t => { t.cat = catOf(t); });
  const sorted = tr.slice().sort((a, b) => (a.date < b.date ? 1 : -1));

  let cur = 'new';
  let only = null; // reciter filter
  let album = null;
  const albums = await data('albums').catch(() => []);

  // ---- شريط الرواديد ----
  const reciters = [];
  const seen = {};
  sorted.forEach(t => {
    if (!seen[t.radood]) { seen[t.radood] = { name: t.radood, cover: t.vid, n: 0 }; reciters.push(seen[t.radood]); }
    seen[t.radood].n++;
  });
  const strip = el('div', 'artists');
  const allCard = el('button', 'artist' + (only === null ? ' on' : ''));
  allCard.innerHTML = '<span class="av av-all"><svg class="ic"><use href="#i-mic"/></svg></span><span class="an">كل الرواديد</span>';
  allCard.addEventListener('click', () => { only = null; draw(); });
  strip.appendChild(allCard);
  const mixCard = el('button', 'artist mix');
  mixCard.innerHTML = '<span class="av av-mix"><svg class="ic"><use href="#i-play"/></svg></span><span class="an">ميكس مشكاة</span><span class="ac">كل الرواديد</span>';
  mixCard.addEventListener('click', () => { const m = mixList(); if (m.length) ytShow(m[0], m); });
  strip.appendChild(mixCard);
  reciters.forEach(r => {
    const b = el('button', 'artist' + (only === r.name ? ' on' : ''));
    b.innerHTML = '<img class="av" src="https://i.ytimg.com/vi/' + r.cover + '/mqdefault.jpg" alt="" loading="lazy">' +
      '<span class="an">' + r.name + '</span><span class="ac">' + AR(r.n) + ' قصيدة</span>';
    b.addEventListener('click', () => { only = (only === r.name ? null : r.name); draw(); });
    strip.appendChild(b);
  });
  VIEW.appendChild(strip);

  // ---- الفلاتر ----
  const chips = el('div', 'chips');
  const playAll = el('button', 'playall');
  playAll.innerHTML = '<svg class="ic"><use href="#i-play"/></svg> تشغيل الكل';

  const grid = el('div', 'rgrid');
  const shown = () => {
    if (album) return album.tracks.map(t => ({ vid: t.vid, title: t.title, radood: 'سيد سلام الحسيني', date: '', cat: 'husayni', album: true }));
    let a = sorted.filter(t => !only || t.radood === only);
    if (cur === 'albums') a = a.filter(t => t.radood === 'سيد سلام الحسيني');
    else if (cur !== 'all' && cur !== 'new') a = a.filter(t => t.cat === cur);
    return a;
  };
  const mixList = () => {
    const by = {};
    sorted.forEach(t => { (by[t.radood] = by[t.radood] || []).push(t); });
    const keys = Object.keys(by), out = [];
    for (let i = 0; i < 15; i++) keys.forEach(k => { if (by[k][i]) out.push(by[k][i]); });
    return out;
  };
  const drawAlbums = () => {
    grid.innerHTML = '';
    grid.classList.add('agrid');
    {
      albums.forEach(a => {
        const c = el('div', 'acell');
        const art = el('div', 'aart');
        art.innerHTML = '<img src="' + (a.cover || ('https://i.ytimg.com/vi/' + (a.tracks[0] && a.tracks[0].vid) + '/mqdefault.jpg')) + '" alt="" loading="lazy">';
        art.addEventListener('click', () => { album = a; draw(); });
        c.appendChild(art);
        c.appendChild(el('div', 'r1', a.title));
        c.appendChild(el('div', 'r2', AR(a.tracks.length) + ' قصيدة'));
        grid.appendChild(c);
      });
      return;
    }
  };
  const draw = () => {
    grid.innerHTML = '';
    grid.classList.remove('agrid');
    if (cur === 'albums' && !album) { backRow.hidden = true; backRow.innerHTML = ''; drawAlbums(); return; }
    backRow.innerHTML = '';
    backRow.hidden = !(cur === 'albums' && album);
    if (cur === 'albums' && album) {
      const back = el('button', 'chip on', '→ كل الألبومات');
      back.addEventListener('click', () => { album = null; draw(); });
      backRow.appendChild(back);
      backRow.appendChild(el('span', 'albname', album.title));
    }
    const list = shown();
    $$('.artist', strip).forEach(a => {
      const nm = a.querySelector('.an').textContent;
      a.classList.toggle('on', only ? nm === only : nm === 'كل الرواديد');
    });
    list.forEach(t => {
      const c = el('div', 'trk rcell');
      c.dataset.vid = t.vid;
      const art = el('div', 'rart');
      art.innerHTML = '<img src="https://i.ytimg.com/vi/' + t.vid + '/mqdefault.jpg" alt="" loading="lazy">' +
        '<span class="pbtn"><svg class="ic"><use href="#i-play"/></svg></span>';
      art.addEventListener('click', () => {
        if (ytMode && ytQ[ytI] && ytQ[ytI].vid === t.vid) { togglePlay(); return; }
        ytShow(t, list);
      });
      c.appendChild(art);
      c.appendChild(el('div', 'r1', t.title.replace(/\s*\|.*$/, '')));
      c.appendChild(el('div', 'r2', t.radood + (t.date ? ' · ' + AR(t.date) : '')));
      const modes = el('div', 'modes');
      const vb = el('button', 'mode', 'فيديو');
      vb.addEventListener('click', e => { e.stopPropagation(); ytShow(t, list); });
      modes.appendChild(vb);
      if (t.mp3) {
        const ab = el('button', 'mode on', 'صوت');
        ab.addEventListener('click', e => {
          e.stopPropagation();
          playItem({ kind: 'radood', id: t.vid, title: t.title, sub: t.radood, url: t.mp3 }, list.map(x => ({ kind: 'radood', id: x.vid, title: x.title, sub: x.radood, url: x.mp3 || '' })));
        });
        modes.appendChild(ab);
      }
      c.appendChild(modes);
      grid.appendChild(c);
    });
    if (!list.length) grid.appendChild(el('p', 'note', 'مفيش قصائد في التصنيف ده لسه.'));
    playAll.onclick = () => { if (list.length) ytShow(list[0], list); };
    markRows();
  };

  CATS.forEach(([k, label]) => {
    const b = el('button', 'chip' + (k === cur ? ' on' : ''), label);
    b.addEventListener('click', () => { cur = k; album = null; $$('.chip', chips).forEach(c => c.classList.remove('on')); b.classList.add('on'); draw(); });
    chips.appendChild(b);
  });
  VIEW.appendChild(chips);

  const backRow = el('div', 'backrow');
  backRow.hidden = true;
  const bar = el('div', 'secbar');
  bar.appendChild(el('div', 'grp-lbl', 'القصائد'));
  bar.appendChild(playAll);
  VIEW.appendChild(bar);
  VIEW.appendChild(backRow);
  VIEW.appendChild(grid);
  draw();
  VIEW.appendChild(el('p', 'note', '«فيديو» بيشغّل القصيدة جوه التطبيق من القناة الرسمية، وبيتوقف أول ما تخرجي من القسم (مفيش تشغيل في الخلفية من يوتيوب). «صوت» بيظهر بس لو القصيدة منشورة كملف صوتي من الناشر نفسه بيسمح بالاستخدام ده، ولسه مفيش قصايد بالشكل ده — فكل القصايد دلوقتي فيديو.'));
  VIEW.appendChild(el('p', 'note', 'القصائد ملك أصحابها. كل قصيدة بتتشغّل جوه التطبيق من القناة الرسمية للرادود، واسم الشاعر بيتكتب لما يكون مذكور في المنشور نفسه.'));
}


/* ===== المسبحة ===== */
const TASBIH = [
  { id: 'subhan', text: 'سبحان الله', target: 33 },
  { id: 'hamd', text: 'الحمد لله', target: 33 },
  { id: 'akbar', text: 'الله أكبر', target: 34 },
  { id: 'tahlil', text: 'لا إله إلا الله', target: 100 },
  { id: 'salawat', text: 'اللهم صلّ على محمد وآل محمد', target: 100 },
  { id: 'zahra', text: 'تسبيح الزهراء عليها السلام', target: 0 }
];
const ZAHRA = [{ text: 'الله أكبر', n: 34 }, { text: 'الحمد لله', n: 33 }, { text: 'سبحان الله', n: 33 }];
function beep() {
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = new C(); const o = c.createOscillator(); const g = c.createGain();
    o.connect(g); g.connect(c.destination); o.type = 'sine'; o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.22, c.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.35);
    o.start(); o.stop(c.currentTime + 0.36);
    setTimeout(() => { try { c.close(); } catch (e) {} }, 700);
  } catch (e) {}
}
function buzz() { try { if (navigator.vibrate) navigator.vibrate([45, 55, 45]); } catch (e) {} }
function tasbih() {
  VIEW.innerHTML = '';
  VIEW.appendChild(head('المسبحة', 'عدّاد التسبيح — العدد بيتحفظ على موبايلك.'));
  if (!S.tasbih || !S.tasbih.id) S.tasbih = { id: 'subhan', step: 0, count: 0, target: 33 };
  const T = S.tasbih;
  const save = () => saveS();
  const cur = () => TASBIH.find(x => x.id === T.id) || TASBIH[0];

  const chips = el('div', 'chips');
  const targetRow = el('div', 'chips');
  const ring = el('button', 'ring');
  const num = el('div', 'ring-num');
  const phrase = el('div', 'ring-phrase');
  const sub = el('div', 'ring-sub');
  ring.appendChild(phrase); ring.appendChild(num); ring.appendChild(sub);
  const tools = el('div', 'tasbih-tools');

  const label = () => {
    if (T.id === 'zahra') {
      const st = ZAHRA[Math.min(T.step, ZAHRA.length - 1)];
      return { text: st.text, target: st.n, step: T.step };
    }
    const c = cur();
    return { text: c.text, target: T.target || c.target, step: -1 };
  };
  const draw = () => {
    const L = label();
    phrase.textContent = L.text;
    num.textContent = AR(T.count);
    const pct = L.target ? Math.min(100, T.count / L.target * 100) : 0;
    ring.style.background = 'conic-gradient(var(--gold) ' + pct + '%, rgba(255,255,255,.10) ' + pct + '%)';
    sub.textContent = L.step >= 0
      ? 'الخطوة ' + AR(L.step + 1) + ' من ٣ — الهدف ' + AR(L.target)
      : 'الهدف ' + AR(L.target);
    ring.classList.toggle('done', L.target > 0 && T.count >= L.target);
  };
  const stepDone = () => {
    buzz(); beep();
    if (T.id === 'zahra') {
      if (T.step < ZAHRA.length - 1) { T.step++; T.count = 0; save(); draw(); }
      else { T.step = 0; T.count = 0; save(); draw(); toast('تمّ تسبيح الزهراء عليها السلام'); }
    } else {
      toast('تمّ العدد — تقبّل الله');
    }
  };
  ring.addEventListener('click', () => {
    const L = label();
    T.count++;
    if (L.target && T.count >= L.target) { T.count = L.target; save(); draw(); stepDone(); return; }
    save(); draw();
  });

  TASBIH.forEach(d => {
    const b = el('button', 'chip' + (d.id === T.id ? ' on' : ''), d.text);
    b.addEventListener('click', () => {
      T.id = d.id; T.count = 0; T.step = 0;
      T.target = d.target || 33;
      save(); tasbih();
    });
    chips.appendChild(b);
  });

  if (T.id !== 'zahra') {
    [33, 34, 100].forEach(n => {
      const b = el('button', 'chip' + (T.target === n ? ' on' : ''), AR(n));
      b.addEventListener('click', () => { T.target = n; T.count = Math.min(T.count, n); save(); tasbih(); });
      targetRow.appendChild(b);
    });
  }

  const reset = el('button', 'btn-soft', 'تصفير');
  reset.addEventListener('click', () => { T.count = 0; T.step = 0; save(); draw(); });
  const minus = el('button', 'btn-soft', '−١');
  minus.addEventListener('click', () => { T.count = Math.max(0, T.count - 1); save(); draw(); });
  tools.appendChild(minus); tools.appendChild(reset);

  VIEW.appendChild(el('div', 'grp-lbl', 'الذكر'));
  VIEW.appendChild(chips);
  if (T.id !== 'zahra') { VIEW.appendChild(el('div', 'grp-lbl', 'العدد')); VIEW.appendChild(targetRow); }
  VIEW.appendChild(ring);
  VIEW.appendChild(tools);
  if (T.id === 'zahra') {
    VIEW.appendChild(el('p', 'note', 'تسبيح فاطمة الزهراء عليها السلام: ٣٤ الله أكبر، ٣٣ الحمد لله، ٣٣ سبحان الله — المصدر: مفاتيح الجنان، تعقيب الصلوات.'));
  } else {
    VIEW.appendChild(el('p', 'note', 'المسبحة بتشتغل من غير نت، والعدد محفوظ حتى لو قفلتي التطبيق.'));
  }
  draw();
}

/* ===== مواقيت الصلاة والقبلة (حساب فلكي محلي) ===== */
const CITY = { name: 'المنصورة', lat: 31.0409, lon: 31.3785, tz: 2 };
function jd(y, m, d) {
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}
function sunPos(date) {
  const D = jd(date.getFullYear(), date.getMonth() + 1, date.getDate()) + 0.5 - CITY.tz / 24 - 0.5;
  const n = D - 2451545.0;
  const L = (280.460 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * Math.PI / 180;
  const lam = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * Math.PI / 180;
  const eps = (23.439 - 0.0000004 * n) * Math.PI / 180;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lam));
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
  let eqt = (L - ra * 180 / Math.PI); eqt = ((eqt + 540) % 360) - 180;
  eqt = eqt * 4 / 60 * 0.9973;
  return { dec: dec * 180 / Math.PI, eqt };
}
function angleTime(angle, dec, lat) {
  const c = (Math.sin(angle * Math.PI / 180) - Math.sin(lat * Math.PI / 180) * Math.sin(dec * Math.PI / 180)) /
    (Math.cos(lat * Math.PI / 180) * Math.cos(dec * Math.PI / 180));
  if (c > 1 || c < -1) return null;
  return Math.acos(c) * 180 / Math.PI / 15;
}
function prayerTimes(date) {
  const sp = sunPos(date);
  const noon = 12 + CITY.tz - CITY.lon / 15 - sp.eqt;
  const t = a => angleTime(a, sp.dec, CITY.lat);
  const fajr = t(-16), rise = t(-0.833), set = t(-0.833), maghrib = t(-4);
  const mk = (base, off) => (off == null ? null : base - off);
  const f = (x) => {
    if (x == null) return null;
    x = ((x % 24) + 24) % 24;
    let h = Math.floor(x), m = Math.round((x - h) * 60);
    if (m === 60) { m = 0; h = (h + 1) % 24; }
    return h + ':' + String(m).padStart(2, '0');
  };
  return [
    ['الفجر', f(mk(noon, fajr))],
    ['الشروق', f(mk(noon, rise))],
    ['الظهر', f(noon + 0.05)],
    ['الغروب', f(noon + set)],
    ['المغرب', f(noon + maghrib)],
    ['منتصف الليل', f(noon + 12)]
  ];
}
function qiblaBearing(lat, lon) {
  const kLat = 21.4225 * Math.PI / 180, kLon = 39.8262 * Math.PI / 180;
  const p = lat * Math.PI / 180, dl = kLon - lon * Math.PI / 180;
  const b = Math.atan2(Math.sin(dl), Math.cos(p) * Math.tan(kLat) - Math.sin(p) * Math.cos(dl));
  return (b * 180 / Math.PI + 360) % 360;
}
function prayer() {
  VIEW.innerHTML = '';
  VIEW.appendChild(head('مواقيت الصلاة', 'حساب فلكي محلي لمدينة المنصورة — بيشتغل من غير نت.'));
  const rows = prayerTimes(new Date());
  const box = el('div', 'set');
  rows.forEach(([k, v]) => {
    const d = el('div', 'item');
    const l = el('div'); l.appendChild(el('div', 'lbl', k));
    d.appendChild(l); d.appendChild(el('span', 'ptime', v ? AR(v) : '—'));
    box.appendChild(d);
  });
  VIEW.appendChild(box);

  const bear = qiblaBearing(CITY.lat, CITY.lon);
  const q = el('div', 'qibla');
  const dial = el('div', 'dial');
  const needle = el('div', 'needle');
  needle.style.transform = 'rotate(' + bear + 'deg)';
  dial.appendChild(needle);
  q.appendChild(dial);
  const qinfo = el('div', 'qinfo');
  qinfo.appendChild(el('b', '', 'اتجاه القبلة: ' + AR(Math.round(bear)) + '° من الشمال'));
  qinfo.appendChild(el('span', '', 'السهم على الدايرة بيشاور على القبلة من الشمال. لو موبايلك بيدعم البوصلة، افتحي التطبيق وحرّكيه لحد ما يظبط.'));
  q.appendChild(qinfo);
  VIEW.appendChild(el('div', 'grp-lbl', 'القبلة'));
  VIEW.appendChild(q);

  VIEW.appendChild(el('p', 'note', 'الحساب تقديري (الفجر ١٦°، والمغرب ٤° بعد غروب الشمس — الطريقة الشائعة عند الشيعة). المرجع أعلم وأدق، خصوصًا في الفجر والمغرب.'));
}

function toast(t) {
  const d = el('div', 'toast', t);
  document.body.appendChild(d);
  setTimeout(() => d.classList.add('in'), 10);
  setTimeout(() => { d.classList.remove('in'); setTimeout(() => d.remove(), 300); }, 1900);
}

function more() {
  VIEW.innerHTML = '';
  VIEW.appendChild(head('المزيد', 'الكتب والقصص والطب والإعدادات.'));
  const list = el('div', 'list');
  [
    ['/sahifa', 'الصحيفة السجادية', '٥٠ دعاءً'],
    ['/kafi', 'أحاديث أهل البيت', 'الكافي — كتاب العقل والجهل'],
    ['/tasbih', 'المسبحة', 'تسبيح الزهراء وعدّاد التسبيح'],
    ['/prayer', 'مواقيت الصلاة', 'المنصورة — والقبلة'],
    ['/favs', 'المفضلة', 'الأدعية والزيارات اللي حفظتيها'],
    ['/nahj', 'نهج البلاغة', 'الخطبة الشقشقية وحِكم'],
    ['/stories', 'قصص', 'من القرآن'],
    ['/tibb', 'الطب والشفاء', 'آيات وأدعية'],
    ['/sources', 'المصادر', 'كل الكتب اللي اتاخدت منها النصوص'],
    ['/settings', 'الإعدادات', 'الصوت والخط والمظهر']
  ].forEach(([h, t, s]) => list.appendChild(row({ href: '#' + h, num: '•', t1: t, t2: s })));
  VIEW.appendChild(list);
}

function settings() {
  VIEW.innerHTML = '';
  VIEW.appendChild(head('الإعدادات', 'كل حاجة بتتحفظ على موبايلك.'));

  VIEW.appendChild(el('div', 'grp-lbl', 'الثيم'));
  const themes = el('div', 'themes');
  [['green', 'أخضر وذهبي', '#08251b', '#e8c983'], ['night', 'ليلي كحلي', '#0b1a2b', '#e8c983'],
   ['day', 'فاتح ورقي', '#f5f1e3', '#7d5f1e'], ['rose', 'وردي هادئ', '#241a2b', '#efc0d0']].forEach(([v, t, bg, ac]) => {
    const b = el('button', 'theme-card' + (S.theme === v ? ' on' : ''));
    const sw = el('span', 'sw');
    sw.style.background = 'linear-gradient(135deg,' + bg + ' 52%,' + ac + ' 52%)';
    b.appendChild(sw); b.appendChild(el('b', '', t));
    b.addEventListener('click', () => { S.theme = v; saveS(); applyTheme(); settings(); });
    themes.appendChild(b);
  });
  VIEW.appendChild(themes);
  const set = el('div', 'set');
  const item = (lbl, hint, ctrl) => {
    const d = el('div', 'item');
    const l = el('div');
    l.appendChild(el('div', 'lbl', lbl));
    if (hint) l.appendChild(el('div', 'hint', hint));
    d.appendChild(l);
    d.appendChild(ctrl);
    set.appendChild(d);
    return d;
  };
  const seg = (opts, val, cb) => {
    const w = el('div', 'seg');
    opts.forEach(([v, t]) => {
      const b = el('button', v === val ? 'on' : '', t);
      b.addEventListener('click', () => { cb(v); });
      w.appendChild(b);
    });
    return w;
  };
  item('حجم خط القراءة', '', (() => {
    const r = document.createElement('input'); r.type = 'range'; r.min = 16; r.max = 26; r.value = S.font;
    r.addEventListener('input', () => { S.font = +r.value; saveS(); document.documentElement.style.setProperty('--read', S.font + 'px'); });
    return r;
  })());
  item('القارئ الافتراضي', 'بيتغيّر من شاشة القرآن كمان', (() => {
    const s = document.createElement('select');
    s.style.cssText = 'background:var(--panel2);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:7px;font-family:var(--sans)';
    RECITERS.forEach(r => { const o = document.createElement('option'); o.value = r.id; o.textContent = r.name; if (r.id === S.reciter) o.selected = true; s.appendChild(o); });
    s.addEventListener('change', () => { S.reciter = s.value; saveS(); });
    return s;
  })());
  item('الصوت', '', (() => {
    const r = document.createElement('input'); r.type = 'range'; r.min = 20; r.max = 100; r.value = S.vol;
    r.addEventListener('input', () => { S.vol = +r.value; saveS(); audio.volume = Math.min(1, S.vol / 100); applyFx(); });
    return r;
  })());
  item('السرعة', '', seg([[0.75, 'أبطأ'], [1, 'عادي'], [1.25, 'أسرع']], S.speed, v => { S.speed = v; saveS(); audio.playbackRate = v; settings(); }));
  item('تأثير الصوت', 'فخم = صوت أعمق وأعلى. شغّال على السور المحفوظة في التطبيق وصوت الرواديد.', seg([['off', 'عادي'], ['on', 'فخم']], S.fx, v => {
    S.fx = v; saveS(); fxChecked = false;
    if (v === 'on') {
      sheet('تأثير الصوت', (() => {
        const d = el('div');
        d.appendChild(el('p', 'hint', 'التأثير بيشتغل على السور القصيرة المحفوظة جوه التطبيق (الفاتحة، يس، الرحمن، الملك، وقصار السور) وعلى صوت الرواديد. التلاوات الكاملة أونلاين من يا حسين مش بتسمح بالمعالجة، فهناك بتحكمي في الصوت والسرعة.'));
        return d;
      })());
    }
    settings();
  }));
  VIEW.appendChild(set);

  const set2 = el('div', 'set');
  const links = [
    ['/sources', 'المصادر والمراجع', 'كل كتاب اتاخد منه نص'],
  ];
  links.forEach(([h, t, s]) => {
    const a = el('a', 'item'); a.href = '#' + h;
    const l = el('div'); l.appendChild(el('div', 'lbl', t));
    a.appendChild(l); a.appendChild(el('span', 'chev', '›'));
    set2.appendChild(a);
  });
  const inst = el('div', 'item');
  const il = el('div');
  il.appendChild(el('div', 'lbl', 'تثبيت التطبيق على الشاشة'));
  il.appendChild(el('div', 'hint', 'أندرويد (كروم): من النقط التلاتة ⋮ اختاري «إضافة إلى الشاشة الرئيسية». آيفون (سفاري): زر المشاركة ثم «إضافة إلى الشاشة الرئيسية». لو بتفتحي اللينك جوه واتساب أو إنستجرام، افتحيه في كروم الأول.'));
  inst.appendChild(il);
  set2.appendChild(inst);
  VIEW.appendChild(set2);

  VIEW.appendChild(el('p', 'note', 'مشكاة العارفين — تطبيق خاص. النصوص كلها من مصادرها، والصوت من مصادره المذكورة تحت كل قسم.'));
}

async function sources() {
  VIEW.innerHTML = '';
  VIEW.appendChild(head('المصادر', 'كل نص في التطبيق ليه مصدر مكتوب.'));
  const c = await data('content');
  const list = el('div', 'list');
  c.sources.forEach(s => {
    const a = el('a', 'row'); a.href = s.url; a.target = '_blank'; a.rel = 'noopener';
    a.appendChild(el('div', 'num', '⌘'));
    const t = el('div', 'txt');
    t.appendChild(el('div', 't1', s.name));
    t.appendChild(el('div', 't2', s.note));
    a.appendChild(t);
    list.appendChild(a);
  });
  VIEW.appendChild(list);
}

/* ---------- router ---------- */
function applyTheme() {
  document.documentElement.dataset.theme = S.theme;
  const tc = { green: '#08251b', night: '#0b1a2b', day: '#f5f1e3', rose: '#241a2b' };
  document.querySelector('meta[name=theme-color]').content = tc[S.theme] || '#08251b';
  document.documentElement.style.setProperty('--read', S.font + 'px');
}
function setHijri() {
  try {
    const h = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
    $('#hijri').textContent = h.replace(/\s*هـ\s*$/,'') + ' هـ';
  } catch (e) { $('#hijri').textContent = ''; }
}
function route() {
  setHijri();
  const h = (location.hash || '#/').replace(/^#/, '');
  const p = h.split('/').filter(Boolean);
  const root = '/' + (p[0] || '');
  $$('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.r === root || (root === '/more' && ['/sahifa', '/kafi', '/nahj', '/stories', '/tibb', '/sources', '/settings'].includes(root))));
  const r = p[0] || '';
  try {
    if (!r) home();
    else if (r === 'quran') quran();
    else if (r === 'surah') surah(p[1]);
    else if (r === 'adhkar') adhkar();
    else if (r === 'duas') duas();
    else if (r === 'dua') dua(p[1]);
    else if (r === 'sahifa') p[1] != null ? sahifaOne(p[1]) : sahifa();
    else if (r === 'kafi') kafi();
    else if (r === 'nahj') p[1] ? nahjOne(p[1]) : nahj();
    else if (r === 'stories') stories();
    else if (r === 'story') story(p[1]);
    else if (r === 'tibb') tibb();
    else if (r === 'radood') radood();
    else if (r === 'tasbih') tasbih();
    else if (r === 'prayer') prayer();
    else if (r === 'favs') favs();
    else if (r === 'more') more();
    else if (r === 'settings') settings();
    else if (r === 'sources') sources();
    else home();
  } catch (e) {
    VIEW.innerHTML = '';
    VIEW.appendChild(el('p', 'empty', 'حصلت مشكلة في تحميل الصفحة. جرّبي تاني.'));
  }
  const yw = $('#yt-wrap');
  if (yw && ytMode && root !== '/radood') {
    // الفيديو بيتوقف أول ما تخرجي من قسم الرواديد — مفيش تشغيل في الخلفية من يوتيوب
    ytMode = false;
    const host = document.getElementById('yt-host');
    if (host) host.innerHTML = '';
    yw.hidden = true;
    yw.classList.remove('mini');
    $('#player').hidden = true;
    document.body.classList.remove('yt-on');
  }
  const pl = $('#player');
  document.body.classList.toggle('has-player', !!(pl && !pl.hidden));
  window.scrollTo(0, 0);
}

/* ===== بانر التثبيت ===== */
(function installBar() {
  const bar = $('#install-bar');
  if (!bar) return;
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const off = () => { try { return localStorage.getItem('mk_install_off') === '1'; } catch (e) { return false; } };
  const show = () => { bar.hidden = !!(standalone() || off()); };
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.__mkPrompt = e; show(); });
  window.addEventListener('appinstalled', () => { try { localStorage.setItem('mk_install_off', '1'); } catch (e) {} bar.hidden = true; });
  $('#install-x').addEventListener('click', () => { try { localStorage.setItem('mk_install_off', '1'); } catch (e) {} bar.hidden = true; });
  $('#install-go').addEventListener('click', async () => {
    const p = window.__mkPrompt;
    if (p) {
      p.prompt();
      try { const r = await p.userChoice; if (r && r.outcome === 'accepted') { bar.hidden = true; } } catch (e) {}
      window.__mkPrompt = null;
      return;
    }
    const d = el('div');
    const step = (ic, t) => { const r = el('div', 'inst-step'); r.appendChild(el('span', 'si', ic)); r.appendChild(el('span', '', t)); d.appendChild(r); };
    d.appendChild(el('p', 'hint', 'آيفون (سفاري) — ٣ خطوات:'));
    step('⬆️', 'دوسي على زر المشاركة تحت.');
    step('➕', 'اختاري «إضافة إلى الشاشة الرئيسية».');
    step('✅', 'دوسي «إضافة» — الأيقونة تظهر على شاشتك.');
    d.appendChild(el('p', 'hint', 'أندرويد (كروم): النقط التلاتة ⋮ ← «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».'));
    d.appendChild(el('p', 'hint', 'لو اللينك مفتوح من واتساب أو إنستجرام، افتحيه في كروم أو سفاري الأول.'));
    sheet('تثبيت مشكاة العارفين', d);
  });
  show();
  setTimeout(show, 1500);
})();

window.addEventListener('hashchange', route);
applyTheme();
$('#btn-settings').addEventListener('click', () => { location.hash = '#/settings'; });

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
route();
