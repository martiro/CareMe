import * as C from './core.js';
import { LANGS } from './i18n.js';
import { photos, isPhoto, loadPhotos, putPhotos, keepOnly, shrink } from './photos.js';
const { iso, addDays, parse } = C;
const $ = s => document.querySelector(s);
const h = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const COL = [0, 1, 2, 3, 4, 5, 6, 7].map(n => `var(--k${n})`); // definiti in style.css, chiari e scuri
const UNITS = ['compressa', 'capsula', 'gocce', 'ml', 'bustina', 'fiala', 'puff', 'cerotto', 'applicazione', 'unità'];
const col = i => COL[i.color] || COL[0];
const today = () => iso(new Date());

// ---------- Stato ----------
const KEY = 'careme'; // nome precedente dell'app: non cambiarlo, o chi l'ha installata perde i dati
const empty = () => ({ v: 1, therapies: [], log: {}, prn: [], notified: {}, notes: [], tick: 0 });
let S = empty(), storageOk = true;
try { S = { ...empty(), ...JSON.parse(localStorage.getItem(KEY) || localStorage.getItem('dosi') /* nome precedente */ || '{}') }; } catch { storageOk = false; }
// ---------- Lingua ----------
let _, LOC;
function setLang() {
  const nav = navigator.languages || [navigator.language || 'en'];
  const k = LANGS[S.lang] ? S.lang : nav.map(l => l.slice(0, 2).toLowerCase()).find(l => LANGS[l]) || 'en';
  _ = LANGS[k]; LOC = nav.find(l => l.toLowerCase().startsWith(k + '-')) || _.locale; document.documentElement.lang = k; $('#nav').setAttribute('aria-label', _.sections);
}
function setTheme() { const t = S.theme; if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }
setLang(); setTheme();
const wday = (w, style) => new Date(2024, 0, 7 + w, 12).toLocaleDateString(LOC, { weekday: style });
const MON = [1, 2, 3, 4, 5, 6, 0], initials = () => MON.map(w => wday(w, 'narrow').toUpperCase());

function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); storageOk = true; } catch { storageOk = false; toast(_.saveFail); } }
addEventListener('storage', e => { if (e.key === KEY && e.newValue) { S = { ...empty(), ...JSON.parse(e.newValue) }; setLang(); setTheme(); loadPhotos().catch(() => {}).then(() => { if (!dlg.open) render(); }); } });

let tab = 'oggi', day = today(), month = today().slice(0, 7), draft = null, pending = null, lastToday = today();

// ---------- Formati ----------
const fd = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => parse(s).toLocaleDateString(LOC, o);
const short = s => fd(s, { day: 'numeric', month: 'short' });
const hm = ts => new Date(ts).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const nameOf = i => [i.name, i.strength].filter(Boolean).join(' ');
const unitOf = (u, q = 1) => Object.hasOwn(_.units, u) ? _.units[u][q > 1 || q === 0 ? 1 : 0] : u;
const qtyOf = (q, u) => `${C.fmtQty(q, _.dec)} ${unitOf(u, q)}`;
const pl = u => unitOf(u, 2);
const sup = (t, i) => C.supply(t, i, S.log, today());
const lowItems = () => S.therapies.flatMap(t => t.items.map(i => ({ t, i, s: sup(t, i) }))).filter(x => x.s?.low);
const stockText = (i, s) => [_.stockLeft(qtyOf(s.left, i.unit)), s.out ? _.stockOut(short(s.out)) : i.kind !== 'prn' && s.missing === 0 ? _.stockEnough : '', s.out && s.missing ? _.stockMissing(qtyOf(s.missing, i.unit)) : ''].filter(Boolean).join(' ');
function freqOf(p) {
  if (p.freq === 'every') return _.everyN(p.every);
  if (p.freq === 'week') return MON.filter(w => p.week.includes(w)).map(w => wday(w, 'short')).join(', ');
  return _.everyDay;
}
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.className = 'on'; clearTimeout(tt); tt = setTimeout(() => t.className = '', 3500); }

// Pillola disegnata in proporzione alla dose: intera, metà, un quarto
function pill(q, c, s = 30, mark = '') {
  const box = `<svg class="pill ${mark === 'today' ? 'td' : ''}" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true">`;
  if (mark === 'taken') return box + '<circle cx="12" cy="12" r="11.400" fill="var(--ok)"/><path d="M7 12.500l3.500 3.500 6.500-7.500" fill="none" stroke="var(--card)" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  if (mark === 'skipped') return box + '<circle cx="12" cy="12" r="10.500" fill="none" stroke="var(--mut)" stroke-width="1.800"/><path d="M8.500 8.500l7 7M15.500 8.500l-7 7" stroke="var(--mut)" stroke-width="2.200" stroke-linecap="round"/></svg>';
  if (mark === 'late') return box + '<circle cx="12" cy="12" r="10.500" fill="var(--card)" stroke="var(--late)" stroke-width="1.800"/><path d="M12 6.500v6.500M12 16.800v.1" stroke="var(--late)" stroke-width="2.800" stroke-linecap="round"/></svg>';
  const f = q == null ? 1 : q >= 1 ? 1 : q, a = 2 * Math.PI * f, x = 12 + 9.5 * Math.sin(a), y = 12 - 9.5 * Math.cos(a);
  const shape = f === 1 ? '<circle cx="12" cy="12" r="10.500"' : `<path d="M12 12V2.500A9.500 9.500 0 ${f > .5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}Z"`;
  return box + `<circle cx="12" cy="12" r="10.500" fill="var(--card)" stroke="${c}" stroke-width="1.800"/>${shape} fill="${c}"/></svg>`;
}
// Foto del farmaco, se c'è, con accanto la quantità disegnata
const pics = i => (i.photos || []).filter(id => photos.has(id));
function visual(i, q, key) {
  const p = pics(i); if (!p.length) return pill(q, col(i), 34);
  return `<button class="ph" data-a="photo" data-i="${h(i.id)}"${key ? ` data-k="${h(key)}"` : ''} aria-label="${h(_.openPhoto(i.name))}"><img src="${photos.get(p[0])}" alt="">${q ? pill(q, col(i), 26) : ''}</button>`;
}
const OK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l5 5 9-11"/></svg>';

// ---------- Viste ----------
const due = d => C.at(d.date, d.time).getTime();
const status = d => S.log[d.key]?.s || (Date.now() > due(d) + 30 * 6e4 ? 'late' : 'todo');

function doseHTML(d) {
  const st = status(d), l = S.log[d.key], inf = C.phaseInfo(d, S.log), future = d.date > today();
  const txt = st === 'taken' ? `<b>${d.i.kind === 'event' ? _.done : _.taken}${l.ts ? _.atTime(hm(l.ts)) : ''}</b>` : st === 'skipped' ? _.skipped : st === 'late' ? `<b>${_.toRecord}</b>` : '';
  const count = inf ? `<div class="st">${_.dosePos(inf.n, inf.tot)}${d.i.phases.length > 1 ? _.thisStrength : ''}${_.takenN(inf.taken)}</div>` : '';
  const chg = inf?.first ? `<div class="st chg">${h(_.changesToday(qtyOf(d.qty, d.i.unit)))}</div>`
    : inf?.last && inf.next ? `<div class="st chg">${h(_.changesTomorrow(qtyOf(inf.next.qty, d.i.unit)))}</div>` : '';
  return `<article class="dose ${st}">${visual(d.i, d.qty, d.key)}<div class="grow"><h3>${h(nameOf(d.i))}</h3>
    ${d.qty ? `<div><strong>${h(qtyOf(d.qty, d.i.unit))}</strong></div>` : ''}${count}${chg}
    ${d.i.notes ? `<div class="st">${h(d.i.notes)}</div>` : ''}<div class="st">${txt}
    ${!future && (st === 'todo' || st === 'late') ? `<button class="skip" data-a="skip" data-k="${h(d.key)}">${_.skip}</button>` : st === 'skipped' ? `<button class="skip" data-a="undo" data-k="${h(d.key)}">${_.undo}</button>` : ''}</div></div>
    ${future ? '' : `<button class="chk" data-a="take" data-k="${h(d.key)}" aria-pressed="${st === 'taken'}" aria-label="${st === 'taken' ? _.undo : _.markTaken}: ${h(d.i.name)}">${st === 'taken' ? OK : ''}</button>`}</article>`;
}
const prnToday = (i, date) => S.prn.filter(p => p.item === i.id && iso(new Date(p.ts)) === date);

function viewOggi() {
  const t = today(), ds = C.dayDoses(S.therapies, day), done = ds.filter(d => S.log[d.key]?.s === 'taken').length;
  if (!S.therapies.length) return `<h1>CureMe</h1><p>${_.intro}</p>
    <div class="card"><h3>${_.startT}</h3><p class="mut">${_.startP}</p>
    <div class="row"><button class="pri" data-a="newT">${_.newTherapy}</button><button class="btn" data-a="import">${_.importFile}</button></div><p><button class="skip" data-a="tour">${_.tourSee}</button></p></div>`;
  const wd = (parse(day).getDay() + 6) % 7, mon = addDays(day, -wd);
  const ini = initials(), strip = [...Array(7)].map((_, n) => { const d = addDays(mon, n); return `<button data-a="day" data-d="${d}" class="${d === day ? 'sel' : ''} ${d === t ? 'now' : ''}" aria-label="${fd(d)}"${d === day ? ' aria-current="date"' : ''}><small>${ini[n]}</small><b>${+d.slice(8)}</b></button>`; }).join('');
  let old = null, nOld = 0;
  for (let n = 1; n <= 14; n++) { const d = addDays(t, -n), m = C.dayDoses(S.therapies, d).filter(x => !S.log[x.key]).length; if (m) { nOld += m; old = d; } }
  const slots = Map.groupBy ? [...Map.groupBy(ds, d => d.time)] : Object.entries(ds.reduce((o, d) => ((o[d.time] ??= []).push(d), o), {}));
  const prn = S.therapies.filter(x => day >= x.start).flatMap(x => x.items.filter(i => i.kind === 'prn'));
  return `<div class="row sp head"><h1${day === t ? '' : ' class="date"'}>${day === t ? _.today : h(fd(day, { weekday: 'long', day: 'numeric', month: 'short' }))}</h1>${day !== t ? `<button class="btn" data-a="day" data-d="${t}">${_.today}</button>` : `<span class="mut">${h(fd(t))}</span>`}</div>
    <div class="strip">${strip}</div>
    <div id="day">
    ${day === t && nOld ? `<div class="card row sp"><span class="grow">${_.pastDue(nOld)}</span><button class="btn" data-a="day" data-d="${old}">${_.view}</button></div>` : ''}
    ${day === t ? lowItems().map(x => `<div class="card low"><h3>${h(_.buy(nameOf(x.i)))}</h3><p>${h(stockText(x.i, x.s))}</p><button class="btn" data-a="restock" data-i="${h(x.i.id)}">${_.bought}</button></div>`).join('') : ''}
    ${ds.length ? `<p class="mut">${_.recorded(done, ds.length)}</p>` : `<div class="card">${_.nothing}</div>`}
    ${slots.map(([tm, l]) => `<section class="slot"><time>${tm}</time><div>${l.map(doseHTML).join('')}</div></section>`).join('')}
    ${prn.length ? `<h2>${_.asNeeded}</h2>` + prn.map(i => { const u = prnToday(i, day), full = i.max && u.length >= i.max;
      return `<div class="card"><div class="row sp">${pics(i).length ? visual(i, null) : ''}<h3 class="grow">${h(nameOf(i))}</h3>${day === t ? `<button class="btn" data-a="prn" data-i="${h(i.id)}">${_.record}</button>` : ''}</div>
      <p>${h(qtyOf(i.qty, i.unit))}${i.max ? _.maxDay(i.max) : ''}</p>${i.notes ? `<p class="mut">${h(i.notes)}</p>` : ''}${i.warn ? `<p class="err">${h(i.warn)}</p>` : ''}
      <p class="${full ? 'err' : 'mut'}">${u.length ? _.prnCount(u.length, i.max) : _.prnNone}${full ? _.maxReached : ''}</p>
      ${u.map(p => `<div class="row sp"><span>${_.atHour(hm(p.ts))}</span><button class="skip" data-a="prnDel" data-id="${h(p.id)}">${_.del}</button></div>`).join('')}</div>`; }).join('') : ''}</div>`;
}

function viewCal() {
  const first = month + '-01', wd = (parse(first).getDay() + 6) % 7, st = addDays(first, -wd), t = today();
  let cells = '';
  for (let n = 0; n < 42; n++) {
    const d = addDays(st, n); if (n >= 35 && n % 7 === 0 && d.slice(0, 7) !== month) break;
    const its = [...new Map(C.dayDoses(S.therapies, d).map(x => [x.i.id, x.i])).values()];
    cells += `<button data-a="day" data-d="${d}" class="${d.slice(0, 7) !== month ? 'out' : ''} ${d === t ? 'now' : ''}" aria-label="${fd(d)}: ${its.length ? h(its.map(i => i.name).join(', ')) : _.none}">${+d.slice(8)}<span class="dots">${its.map(i => `<i style="background:${col(i)}"></i>`).join('')}</span></button>`;
  }
  return `<div class="row sp"><h1>${h(fd(first, { month: 'long', year: 'numeric' }))}</h1><div class="row"><button class="btn" data-a="mon" data-n="-1" aria-label="${_.prevMonth}">‹</button><button class="btn" data-a="mon" data-n="1" aria-label="${_.nextMonth}">›</button></div></div>
    <div class="month" style="margin-top:16px">${initials().map(x => `<small>${x}</small>`).join('')}${cells}</div>
    <div class="leg">${S.therapies.flatMap(x => x.items).filter(i => i.kind !== 'prn').map(i => `<span><i style="width:11px;height:11px;border-radius:50%;background:${col(i)}"></i>${h(i.name)}</span>`).join('')}</div>`;
}

function stockLine(t, i) {
  const s = sup(t, i); if (!s && !i.pack) return '';
  return `<div class="stk">${s ? `<p class="${s.low ? 'err' : ''}">${h(stockText(i, s))}</p>` : ''}<button class="btn" data-a="restock" data-i="${h(i.id)}">${_.addStock}</button></div>`;
}
// Una fase: quantità, date, stato e le sue dosi (pillole fino a 14, poi una barra)
function phaseHTML(t, i, p, when, plain) {
  const now = today(), ds = [];
  if (p.end) for (let d = p.start; d <= p.end; d = addDays(d, 1)) ds.push(...C.dosesOn(t, i, d));
  const marks = ds.map(d => { if (plain) return ''; const s = status(d); return s === 'todo' ? (d.date === now ? 'today' : '') : s; }), count = m => marks.filter(x => x === m).length;
  const taken = count('taken'), late = count('late'), skipped = count('skipped');
  const state = plain ? '' : p.start > now ? 'next' : p.end && (p.end < now || taken + skipped === ds.length) ? 'done' : 'now';
  const text = [p.end ? (p.start === p.end ? short(p.start) : _.fromTo(short(p.start), short(p.end))) : _.from(short(p.start)) + _.noEnd, p.end ? (plain ? _.nDoses(ds.length) : _.takenOf(taken, ds.length)) : ''].filter(Boolean).join(', ');
  const pct = n => ds.length ? (n / ds.length * 100).toFixed(1) : 0;
  return `<div class="fa ${state}"><div class="row sp"><strong class="q">${h(qtyOf(p.qty, i.unit))}</strong>${plain ? '' : `<span class="tag ${state}">${h(state === 'done' ? _.phDone : state === 'now' ? _.phNow : _.phFrom(short(p.start)))}</span>`}</div>
    ${when ? `<div class="mut cap">${h(when)}</div>` : ''}<div class="mut">${h(text)}</div>
    ${!ds.length ? '' : ds.length <= 14 ? `<div class="pl" aria-hidden="true">${ds.map((d, n) => pill(d.qty, col(i), 34, marks[n])).join('')}</div>`
      : `<div class="bar" aria-hidden="true"><i style="width:${pct(taken)}%;background:var(--ok)"></i><i style="width:${pct(skipped)}%;background:var(--mut)"></i><i style="width:${pct(late)}%;background:var(--late)"></i></div>`}
    ${late ? `<div class="err sm">${_.lateN(late)}</div>` : ''}${skipped ? `<div class="mut">${_.skippedN(skipped)}</div>` : ''}</div>`;
}
function itemHTML(t, i) {
  let body;
  if (i.kind === 'prn') body = `<p>${_.asNeeded}: ${h(qtyOf(i.qty, i.unit))}${i.max ? _.maxDay(i.max) : ''}</p>${i.warn ? `<p class="err">${h(i.warn)}</p>` : ''}`;
  else if (i.kind === 'event') body = `<p class="cap">${h(fd(C.itemStart(t, i)))}, ${i.time}</p>`;
  else {
    const sp = C.phaseSpans(t, i), when = p => _.freqTimes(freqOf(p), p.times.join(_.and)), same = sp.every(p => when(p) === when(sp[0]));
    body = (same && sp[0] ? `<p class="mut cap">${h(when(sp[0]))}</p>` : '') + sp.map(p => phaseHTML(t, i, p, same ? '' : when(p))).join('');
  }
  return `<div class="item"><div class="row sp">${pics(i).length ? visual(i, null) : ''}<h3 class="grow">${h(nameOf(i))}</h3><button class="btn" data-a="editI" data-t="${h(t.id)}" data-i="${h(i.id)}" aria-label="${_.edit}: ${h(i.name)}">${_.edit}</button></div>${body}${i.notes ? `<p class="mut">${h(i.notes)}</p>` : ''}${stockLine(t, i)}</div>`;
}
function viewTer() {
  return `<div class="row sp"><h1>${_.therapies}</h1><button class="pri" data-a="newT">${_.newShort}</button></div>
    ${S.therapies.map(t => { const e = C.therapyEnd(t); return `<section class="card"><div class="row sp"><div class="grow"><h3>${h(t.name)}</h3><span class="mut">${e ? _.fromTo(short(t.start), short(e)) : _.from(short(t.start))}${e && e < today() ? _.ended : ''}</span></div><button class="btn" data-a="editT" data-t="${h(t.id)}">${_.edit}</button></div>
      ${t.notes ? `<p>${h(t.notes)}</p>` : ''}${t.items.map(i => itemHTML(t, i)).join('')}
      <div class="row" style="margin-top:14px"><button class="pri" data-a="newI" data-t="${h(t.id)}">${_.addMed}</button><button class="btn" data-a="expT" data-t="${h(t.id)}">${_.export}</button></div></section>`; }).join('') || `<div class="card">${_.noTherapies}</div>`}`;
}

function viewAltro() {
  const p = 'Notification' in window ? Notification.permission : 'no';
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return `<h1>${_.more}</h1>${storageOk ? '' : `<p class="err">${_.noStorage}</p>`}
    <div class="card row sp"><div class="grow"><h3>${_.tour}</h3><span class="mut">${_.tourP}</span></div><button class="btn" data-a="tour">${_.tourB}</button></div>
    ${installed() ? '' : `<div class="card"><h3>${_.installT}</h3><p>${_.installP}</p>${self.installPrompt ? `<button class="pri wide" data-a="install">${_.installB}</button>` : ios ? `<p><strong>${_.installIOS}</strong></p>${S.therapies.length ? `<p class="mut">${_.installIOSData}</p>` : ''}` : `<p><strong>${_.installMenu}</strong></p>`}</div>`}
    <div class="card"><h3>${_.icsT}</h3><p>${_.icsP}</p><p class="mut">${_.icsN}</p><button class="pri wide" data-a="ics">${_.icsB}</button></div>
    <div class="card"><h3>${_.notT}</h3><p>${_.notP}</p>
    ${p === 'granted' ? `<p><strong>${_.notOn}</strong></p><button class="btn" data-a="testN">${_.notTest}</button>` : p === 'denied' ? `<p class="err">${_.notDenied}</p>` : p === 'no' ? `<p>${_.notNo}</p>` : `<button class="btn" data-a="askN">${_.notAsk}</button>`}</div>
    <div class="card"><h3><label for="lang" style="margin:0;font-size:inherit">${_.language}</label></h3><select id="lang">${Object.entries(LANGS).map(([k, l]) => `<option value="${k}" lang="${k}"${l === _ ? ' selected' : ''}>${l.label}</option>`).join('')}</select>
      <h3 style="margin-top:18px"><label for="theme" style="margin:0;font-size:inherit">${_.theme}</label></h3><select id="theme">${Object.keys(_.themes).map(k => opt(k, _.themes[k], S.theme || 'auto')).join('')}</select></div>
    <div class="card"><h3>${_.dataT}</h3><p>${_.dataP}</p>
    <div class="row"><button class="btn" data-a="backup">${_.backup}</button><button class="btn" data-a="import">${_.importFile}</button></div>
    <p><button class="dan" data-a="wipe">${_.wipe}</button></p></div>
    <p class="mut">${_.disclaimer}</p>
    <div class="row sp ver"><span>${_.version(self.APP_VERSION)}</span>${waiting ? '' : `<button class="btn" data-a="check">${_.check}</button>`}</div>
    ${releases.length ? `<details id="hist"${histOpen ? ' open' : ''}><summary>${_.history}</summary>${releases.map(r => release(r, true)).join('')}</details>` : ''}`;
}

// ---------- Installazione e aggiornamenti ----------
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const refresh = () => { if (!dlg.open) render(); };
// Novità: quelle di questa versione e quelle della versione in attesa, lette dalla sua cache già scaricata
let releases = [], news = [], histOpen = false;
const vnum = v => String(v).split('.').reduce((a, n) => a * 1000 + (+n || 0), 0);
const cleanLog = j => (Array.isArray(j) ? j : []).filter(r => r && /^\d+\.\d+\.\d+$/.test(r.version)).sort((a, b) => vnum(b.version) - vnum(a.version));
const loadHistory = async () => { releases = cleanLog(await (await fetch('changelog.json')).json()); };
async function loadNews() {
  news = [];
  const names = (await caches.keys()).filter(k => /^careme-\d+\.\d+\.\d+$/.test(k) && vnum(k.slice(7)) > vnum(self.APP_VERSION)).sort((a, b) => vnum(b.slice(7)) - vnum(a.slice(7)));
  for (const k of names) {
    const r = await (await caches.open(k)).match('changelog.json');
    if (r) { news = cleanLog(await r.json()).filter(x => vnum(x.version) > vnum(self.APP_VERSION)); return; }
  }
}
const langKey = () => Object.keys(LANGS).find(k => LANGS[k] === _);
const points = r => { const l = r[langKey()] || r.en; return `<ul>${(Array.isArray(l) ? l : []).map(x => `<li>${h(x)}</li>`).join('')}</ul>`; };
const release = (r, date) => `<h4>${h(r.version)}${date && DATE.test(r.date) ? ` <span class="mut">${h(fd(r.date, { day: 'numeric', month: 'long', year: 'numeric' }))}</span>` : ''}</h4>${points(r)}`;
document.addEventListener('toggle', e => { const k = e.target.dataset?.det; if (k && draft) { draft.open ??= new Set(); e.target.open ? draft.open.add(k) : draft.open.delete(k); } if (e.target.id === 'hist') histOpen = e.target.open; }, true);

let reg = null, waiting = null, updating = false, lastCheck = 0;
addEventListener('installchange', refresh);
addEventListener('appinstalled', () => { self.installPrompt = null; toast(_.installed); refresh(); });
matchMedia('(display-mode: standalone)').addEventListener?.('change', refresh);

// Segue il download di una nuova versione fino a quando è pronta. Al primo avvio (nessuna versione attiva) non c'è nulla da proporre.
function follow(w) {
  return new Promise(ok => {
    const step = () => {
      if (w.state === 'installed' && reg.active) { waiting = w; loadNews().catch(() => {}).finally(refresh); }
      if (w.state !== 'installing') { w.removeEventListener('statechange', step); ok(w.state !== 'redundant'); }
    };
    w.addEventListener('statechange', step); step();
  });
}
async function startSW() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  const had = !!navigator.serviceWorker.controller; let going = false;
  navigator.serviceWorker.addEventListener('message', e => fromNotif(e.data));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (((had && !dlg.open) || updating) && !going) { going = true; location.reload(); } });
  try {
    reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); lastCheck = Date.now();
    reg.addEventListener('updatefound', () => { if (reg.installing) follow(reg.installing); });
    for (const w of [reg.waiting, reg.installing]) if (w) follow(w);
    if (reg.active) reg.update().catch(() => {}); // il controllo automatico del browser può tardare
  } catch { }
}

const ICON = { avv: 'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4', oggi: 'M5 13l5 5 9-11', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', ter: 'M7 17l10-10M5.5 11.500l6-6a4.900 4.900 0 017 7l-6 6a4.900 4.900 0 01-7-7z', altro: 'M4 7h16M4 12h16M4 17h16' };
function render() {
  $('#view').innerHTML = (waiting ? `<div class="card upd"><h3>${news[0] ? h(_.newVersionN(news[0].version)) : _.newVersion}</h3>${news.length > 1 ? news.map(r => release(r)).join('') : news.length ? points(news[0]) : ''}<div class="row sp"><span class="mut grow">${_.newVersionP}</span><button class="pri" data-a="update">${_.update}</button></div></div>` : '') + { oggi: viewOggi, avv: viewAvv, cal: viewCal, ter: viewTer, altro: viewAltro }[tab]();
  const nu = unread().length;
  $('#nav').innerHTML = [['oggi', _.today], ['avv', _.notices], ['cal', _.calendar], ['ter', _.therapies], ['altro', _.more]].map(([k, l]) =>
    `<button data-a="tab" data-t="${k}"${tab === k ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[k]}"/></svg>${k === 'avv' && nu ? `<b class="cnt" aria-label="${_.unread(nu)}">${nu}</b>` : ''}${l}</button>`).join('');
  $('#view').classList.toggle('swipe', tab === 'oggi' && S.therapies.length > 0);
  badge();
}

// ---------- Finestre ----------
const dlg = $('#dlg');
function open(html) { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); }
const close = () => { dlg.close(); draft = pending = null; };
function ask(title, text, label, fn, danger) {
  pending = fn;
  open(`<h2 style="margin-top:0">${h(title)}</h2><p>${h(text)}</p><div class="foot"><button class="btn" data-a="close">${_.cancel}</button><button class="${danger ? 'dan' : 'pri'}" data-a="yes">${h(label)}</button></div>`);
}
const opt = (v, l, cur) => `<option value="${h(v)}"${String(v) === String(cur) ? ' selected' : ''}>${h(l)}</option>`;

function formT() {
  const t = draft.t;
  open(`<h2 style="margin-top:0">${draft.isNew ? _.newTherapy : _.editTherapy}</h2>
    <label>${_.name}<input data-f="name" value="${h(t.name)}" placeholder="${_.exTherapy}"></label>
    <label>${_.firstDay}<input type="date" data-f="start" value="${h(t.start)}"></label>
    <label>${_.notes}<textarea data-f="notes" rows="2">${h(t.notes)}</textarea></label><p class="err" id="err" role="alert"></p>
    <div class="foot">${draft.isNew ? '' : `<button class="dan" data-a="delT">${_.del}</button>`}<button class="btn" data-a="close">${_.cancel}</button><button class="pri" data-a="saveT">${draft.isNew ? _.addFirst : _.save}</button></div>`);
}
// Farmaco, a passaggi: una domanda per schermata. Il riepilogo ('sum') è anche il punto di partenza quando si modifica.
const newPhase = () => ({ qty: '', days: '', endless: false, freq: 'day', every: 2, week: [], times: [] });
const SLOTS = ['08:00', '13:00', '20:00', '22:00'];
const stepsOf = k => k === 'event' ? ['what', 'when', 'sum'] : k === 'prn' ? ['what', 'dose', 'sum'] : ['what', 'dose', 'when', 'sum'];
const phasesOf = d => d.i.phases.map((p, x) => ({ ...p, ...(d.split || !x ? {} : { freq: d.i.phases[0].freq, every: d.i.phases[0].every, week: d.i.phases[0].week, times: d.i.phases[0].times }), days: p.endless ? null : p.days }));
const kindName = k => ({ plan: _.tPlan, prn: _.tPrn, event: _.tEvent })[k];

const stepBody = {
  what: d => { const i = d.i, k = i.kind; return `<div role="group">${[['plan', _.tPlan, _.kPlan], ['prn', _.tPrn, _.kPrn], ['event', _.tEvent, _.kEvent]].map(([v, t, p]) => `<button class="opt" id="k-${v}" data-a="kind" data-v="${v}" aria-pressed="${k === v}"><strong>${t}</strong><span>${p}</span></button>`).join('')}</div>
    <label>${_.name}<input data-f="name" value="${h(i.name)}" autocomplete="off"></label>
    ${k === 'event' ? '' : `<div class="g2"><label>${_.strength}<input data-f="strength" value="${h(i.strength)}" placeholder="${_.exStrength}" autocomplete="off"></label>
    <label>${_.unit}<select data-f="unit">${UNITS.concat(UNITS.includes(i.unit) ? [] : [i.unit]).map(u => opt(u, unitOf(u), i.unit)).join('')}</select></label></div>`}`; },
  dose: d => {
    const i = d.i, chips = (q, x) => i.unit !== 'compressa' ? '' : `<div class="chips">${['1/4', '1/2', '1', '2'].map(v => `<button id="q-${x}-${v}" data-a="qty" data-x="${x}" data-v="${v}" aria-pressed="${C.parseQty(q) === C.parseQty(v)}">${C.fmtQty(C.parseQty(v))}</button>`).join('')}</div>`;
    if (i.kind === 'prn') return `<label>${h(_.howMany(pl(i.unit)))}<input data-f="qty" value="${h(i.qty)}" inputmode="text" autocomplete="off"></label>${chips(i.qty, '')}
      <label>${_.maxPerDay}<input type="number" inputmode="numeric" min="1" data-f="max" value="${h(i.max)}"></label><label>${_.warn}<input data-f="warn" value="${h(i.warn)}"></label>`;
    const many = i.phases.length > 1, last = i.phases.length - 1;
    return `<div class="two" role="group"><button class="opt" id="m-0" data-a="vary" data-v="0" aria-pressed="${!many}"><strong>${_.dSame}</strong></button><button class="opt" id="m-1" data-a="vary" data-v="1" aria-pressed="${many}"><strong>${_.dVar}</strong></button></div>
      ${many ? `<p class="mut">${_.dVarHint}</p>` : ''}
      ${i.phases.map((p, x) => `<div class="${many ? 'phase' : ''}" data-p="${x}">${many ? `<div class="row sp"><strong class="q">${x + 1}. ${x ? _.then : _.first}</strong>${last > 1 ? `<button class="dan" data-a="delP" data-x="${x}" aria-label="${_.removeStep}">${_.remove}</button>` : ''}</div>` : ''}
        <div class="g2"><label>${h(_.howMany(pl(i.unit)))}<input data-f="qty" value="${h(p.qty)}" autocomplete="off"></label><label>${_.forDays}<input type="number" inputmode="numeric" min="1" data-f="days" value="${h(p.days)}"${p.endless ? ' disabled' : ''}></label></div>${chips(p.qty, x)}
        ${x === last ? `<label class="ck"><input type="checkbox" id="endless" data-f="endless" data-r${p.endless ? ' checked' : ''}>${_.noEndCk}</label>` : ''}</div>`).join('')}
      ${many ? `<button class="btn wide" style="margin-top:12px" data-a="addP">${_.addStep}</button>` : ''}`; },
  when: d => {
    const i = d.i;
    if (i.kind === 'event') return `<div class="g2"><label>${_.startDay}<input type="date" data-f="date" value="${h(i.date)}"></label><label>${_.time}<input type="time" data-f="time" value="${h(i.time)}"></label></div>`;
    const block = (p, x) => `<div class="${d.split ? 'phase' : ''}" data-p="${x}">${d.split ? `<strong>${x + 1}. ${h(C.parseQty(p.qty) ? qtyOf(C.parseQty(p.qty), i.unit) : '')}</strong>` : ''}
      <label>${_.whichTimes}</label>${x ? '' : `<p class="mut">${_.timesHint}</p>`}<div class="chips slots">${SLOTS.map((v, n) => `<button id="s-${x}-${n}" data-a="slot" data-x="${x}" data-v="${v}" aria-pressed="${p.times.includes(v)}">${_.slots[n]}<small>${v}</small></button>`).join('')}</div>
      <div class="row" style="margin-top:8px">${p.times.map((t, n) => `<span class="time"><input type="time" data-f="t${n}" value="${h(t)}" aria-label="${_.timeN(n + 1)}"><button data-a="delH" data-x="${x}" data-n="${n}" aria-label="${_.removeTime}">×</button></span>`).join('')}<button class="btn" data-a="addH" data-x="${x}">${_.addTime}</button></div>
      <label>${_.freq}<select id="f-${x}" data-f="freq" data-r>${opt('day', _.fDay, p.freq)}${opt('every', _.fEvery, p.freq)}${opt('week', _.fWeek, p.freq)}</select></label>
      ${p.freq === 'every' ? `<label>${_.everyHow}<input type="number" inputmode="numeric" min="2" data-f="every" value="${h(p.every)}"></label>` : ''}
      ${p.freq === 'week' ? `<div class="wd">${MON.map(w => `<button id="w-${x}-${w}" data-a="wd" data-x="${x}" data-w="${w}" aria-pressed="${p.week.includes(w)}" aria-label="${wday(w, 'long')}">${wday(w, 'narrow').toUpperCase()}</button>`).join('')}</div>` : ''}</div>`;
    return `<label>${_.startDay}<input type="date" data-f="date" value="${h(i.date)}"></label>
      ${(d.split ? i.phases : i.phases.slice(0, 1)).map(block).join('')}
      ${i.phases.length > 1 ? `<label class="ck"><input type="checkbox" id="split" data-f="split" data-r${d.split ? ' checked' : ''}>${_.split}</label>` : ''}
      <h3 style="margin-top:20px">${_.preview}</h3><div id="prev">${preview(d)}</div>`; },
  sum: d => {
    const i = d.i, k = i.kind, g = ghost(d), qs = k === 'prn' ? C.parseQty(i.qty) : 0;
    const row = (step, t, v) => `<div class="rev"><div class="grow"><span class="mut">${t}</span><div>${h(v)}</div></div><button class="btn" data-a="goto" data-v="${step}" aria-label="${_.change}: ${t}">${_.change}</button></div>`;
    const det = (id, t, v, body) => `<details data-det="${id}"${d.open?.has(id) ? ' open' : ''}><summary>${t}${v ? `<span class="mut" style="margin-left:8px">${h(v)}</span>` : ''}</summary>${body}</details>`;
    return row('what', _.rWhat, `${nameOf(i)}. ${kindName(k)}`)
      + (k === 'prn' ? row('dose', _.rDose, (qs ? qtyOf(qs, i.unit) : '') + (i.max ? _.maxDay(i.max) : '')) : '')
      + (k === 'plan' ? row('dose', _.rDose, g ? g.phases.map(p => _.forN(qtyOf(p.qty, i.unit), p.days)).join(_.thenJ.replace(' ', '\n')) : '') : '')
      + (k === 'event' ? row('when', _.rWhen, `${DATE.test(i.date) ? fd(i.date) : ''}, ${i.time}`) : '')
      + (k === 'plan' ? row('when', _.rWhen, g ? [...new Set(g.phases.map(p => _.freqTimes(freqOf(p), p.times.join(_.and))))].join('; ') : '') + `<h3 style="margin-top:18px">${_.preview}</h3>${preview(d)}` : '')
      + `<h3 style="margin-top:22px">${_.optional}</h3>`
      + det('notes', _.notes, i.notes, `<textarea data-f="notes" rows="2" placeholder="${_.exNotes}" aria-label="${_.notes}">${h(i.notes)}</textarea>`)
      + (k === 'event' ? '' : det('photos', _.photos, i.photos.length || '', `<p class="mut">${_.photoHint}</p>
        <div class="row">${i.photos.map(id => `<span class="thumb"><img src="${d.fresh[id] || photos.get(id) || ''}" alt=""><button data-a="delPh" data-id="${h(id)}" aria-label="${_.removePhoto}">×</button></span>`).join('')}</div>
        ${i.photos.length < 3 ? `<div class="row" style="margin-top:8px"><button class="btn" data-a="cam">${_.takePhoto}</button><button class="btn" data-a="gal">${_.pickPhoto}</button></div>` : ''}`)
      + det('stock', _.stock.replace(/ \(.*\)/, ''), i.left !== '' ? i.left + ' ' + pl(i.unit) : '', `<div class="g2"><label>${h(_.perBox(pl(i.unit)))}<input data-f="pack" inputmode="decimal" value="${h(i.pack)}"></label><label>${_.leftNow}<input data-f="left" inputmode="decimal" value="${h(i.left)}" placeholder="${_.leftPh}"></label></div>
        <label>${k === 'prn' ? _.leadDoses : _.leadDays}<input type="number" min="1" max="90" data-f="lead" value="${h(i.lead)}"></label><p class="mut">${_.stockHint}</p>`))
      + det('color', _.color, '', `<div class="sw">${COL.map((c, n) => `<button id="c-${n}" data-a="col" data-n="${n}" aria-pressed="${i.color === n}" aria-label="${_.colorN(n + 1)}"><i style="background:${c}"></i></button>`).join('')}</div>`); },
};
// Elemento valido ricavato dalla bozza, per l'anteprima; null se manca ancora qualcosa
function ghost(d) {
  try {
    if (!DATE.test(d.i.date)) return null; const ps = phasesOf(d); if (ps.some((p, x) => !d.i.phases[x].endless && !p.days)) return null;
    return clean({ ...d.i, id: 'bozza', kind: 'plan', name: d.i.name || '-', photos: [], stock: null, pack: null, lead: null, phases: ps });
  } catch { return null; }
}
function preview(d) {
  const i = ghost(d); if (!i) return `<p class="mut">${_.previewWait}</p>`;
  const t = { start: d.i.date }, sp = C.phaseSpans(t, i), when = p => _.freqTimes(freqOf(p), p.times.join(_.and)), same = sp.every(p => when(p) === when(sp[0]));
  const tot = sp.every(p => p.end) ? round4(sp.reduce((a, p) => a + C.phaseTotal(p) * p.qty, 0)) : 0;
  return (same ? `<p class="mut cap">${h(when(sp[0]))}</p>` : '') + sp.map(p => phaseHTML(t, i, p, same ? '' : when(p), true)).join('') + (tot ? `<p><strong>${h(_.totalQty(qtyOf(tot, i.unit)))}</strong></p>` : '');
}
// Controlli del singolo passaggio: lancia il messaggio da mostrare
function checkStep(step, d) {
  const i = d.i, no = m => { throw new Error(m); };
  if (step === 'what' && !i.name.trim()) no(_.eName);
  if (step === 'dose' && i.kind === 'prn') { if (!C.parseQty(i.qty)) no(_.eQtyNeed); if (i.max && !int(i.max, 1, 99)) no(_.eMax); }
  if (step === 'dose' && i.kind === 'plan') i.phases.forEach((p, x) => {
    if (!C.parseQty(p.qty)) no(_.eQtyNeed);
    if (x === i.phases.length - 1 && p.endless) return;
    if (!p.days) no(i.phases.length > 1 ? _.eDaysStep : _.eDaysNeed); if (!int(p.days, 1, 3650)) no(_.eDays);
  });
  if (step === 'when') {
    if (!DATE.test(i.date)) no(_.eDate);
    if (i.kind === 'event') { if (!TIME.test(i.time)) no(_.eTime); return; }
    phasesOf(d).forEach(p => { if (!p.times.length) no(_.eTimeNeed); if (!p.times.every(t => TIME.test(t))) no(_.eTimes); if (p.freq === 'week' && !p.week.length) no(_.eWeek); if (p.freq === 'every' && !int(p.every, 1, 365)) no(_.eEvery); });
  }
}
function formI(moved) {
  const d = draft, steps = stepsOf(d.i.kind), n = steps.indexOf(d.step), top = dlg.scrollTop, act = document.activeElement?.id;
  const title = { what: _.wWhat, dose: _.wDose, when: d.i.kind === 'event' ? _.wWhenEvent : _.wWhen, sum: _.wSum }[d.step], sum = d.step === 'sum';
  open(`${d.isNew && !d.review ? `<div class="mut">${_.stepOf(n + 1, steps.length)}</div><div class="prog" aria-hidden="true">${steps.map((x, k) => `<i class="${k <= n ? 'on' : ''}"></i>`).join('')}</div>` : ''}
    <h2 class="big" id="wt" tabindex="-1">${sum && !d.isNew ? h(nameOf(d.i)) : title}</h2>${stepBody[d.step](d)}
    <div class="foot stick"><p class="err" id="err" role="alert"></p>${sum && !d.isNew ? `<button class="dan" data-a="delI">${_.del}</button>` : ''}<span class="grow"></span>
    ${sum || !n || d.review ? `<button class="btn" data-a="close">${_.cancel}</button>` : `<button class="btn" data-a="back">${_.back}</button>`}
    <button class="pri" data-a="${sum ? 'saveI' : 'next'}">${sum ? _.save : d.review ? _.ok : _.next}</button></div>`);
  if (moved) { dlg.scrollTop = 0; $('#wt').focus({ preventScroll: true }); } else { dlg.scrollTop = top; if (act) document.getElementById(act)?.focus({ preventScroll: true }); }
}

// ---------- Guida ----------
// Le illustrazioni sono le schermate vere, compilate con un esempio e non toccabili
let tourN = 0;
function tourArt(n) {
  const ph = (qty, days) => ({ ...newPhase(), qty, days, times: ['13:00'] });
  const d = { fresh: {}, i: { kind: 'plan', name: _.exMed, strength: '', unit: 'compressa', color: 0, photos: [], date: today(), phases: [ph('1', 5), ph('1/2', 5)] } };
  if (n === 1) return stepBody.what(d);
  if (n === 2) return stepBody.dose(d);
  if (n === 3) return `<div class="chips slots">${SLOTS.map((v, k) => `<button aria-pressed="${k === 1}">${_.slots[k]}<small>${v}</small></button>`).join('')}</div>${preview(d)}`;
  if (n === 4) { const i = { ...ghost(d), id: 'guida' }, t = { start: today() }; i.phases.forEach(p => { p.times = ['23:59']; }); return doseHTML(C.dosesOn(t, i, today())[0]); }
  if (n === 5) return `<div class="card" style="background:var(--bg)"><h3>${_.icsT}</h3><span class="btn wide fake">${_.icsB}</span></div>`;
  if (n === 6) return `<div class="card" style="background:var(--bg)"><div class="row"><span class="btn fake">${_.takePhoto}</span><span class="btn fake">${_.addStock}</span><span class="btn fake">${_.backup}</span></div></div>`;
  return `<img src="icons/icon-192.png" alt="" width="120" height="120" style="display:block;margin:20px auto;border-radius:28px">`;
}
function showTour(moved) {
  const [t, p] = _.tours[tourN], last = tourN === _.tours.length - 1;
  open(`<div data-tour><div class="prog" aria-hidden="true">${_.tours.map((x, k) => `<i class="${k <= tourN ? 'on' : ''}"></i>`).join('')}</div>
    <h2 class="big" id="wt" tabindex="-1">${t}</h2><p>${p}</p><div class="art" inert aria-hidden="true">${tourArt(tourN).replace(/ id="[^"]*"/g, '')}</div>
    <div class="foot stick">${last ? '' : `<button class="btn" data-a="close">${_.tourSkip}</button>`}<span class="grow"></span>${tourN ? `<button class="btn" data-a="tourGo" data-n="-1">${_.back}</button>` : ''}
    ${last ? `<button class="pri" data-a="${S.therapies.length ? 'close' : 'newT'}">${S.therapies.length ? _.close : _.tourStart}</button>` : `<button class="pri" data-a="tourGo" data-n="1">${_.next}</button>`}</div></div>`);
  dlg.scrollTop = 0; $('#wt').focus({ preventScroll: true });
}
const err = m => { $('#err').textContent = m; if (!$('#err').closest('.stick')) $('#err').scrollIntoView({ block: 'center' }); };
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/, DATE = /^\d{4}-\d\d-\d\d$/;
const int = (v, lo, hi) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : null; };

// Valida e normalizza un elemento, sia dal modulo sia da un file importato. Lancia un messaggio leggibile.
function clean(i) {
  const bad = m => { throw new Error(m); };
  const o = { id: i.id || C.uid(), name: String(i.name || '').trim(), notes: String(i.notes || '').trim(), color: int(i.color, 0, COL.length - 1) ?? 0 };
  if (!o.name) bad(_.eName);
  o.offset = int(i.offset || 0, -3650, 3650) ?? 0;
  o.photos = (Array.isArray(i.photos) ? i.photos : []).slice(0, 3);
  if (i.kind === 'event') { o.photos = []; if (!TIME.test(i.time)) bad(_.eTime); return { ...o, kind: 'event', time: i.time }; }
  o.strength = String(i.strength || '').trim(); o.unit = String(i.unit || 'compressa');
  const q = v => C.parseQty(v) ?? bad(_.eQty), st = i.stock;
  o.pack = i.pack == null || String(i.pack).trim() === '' ? null : C.parseQty(i.pack) ?? bad(_.eStock);
  o.lead = i.lead == null || i.lead === '' ? (i.kind === 'prn' ? 3 : 5) : int(i.lead, 1, 90) ?? bad(_.eLead);
  o.stock = st && Number.isFinite(st.n) && st.n >= 0 ? { n: st.n, ts: Number(st.ts) || 0, w: !!st.w } : null;
  if (i.kind === 'prn') {
    const max = i.max ? int(i.max, 1, 99) ?? bad(_.eMax) : null;
    return { ...o, kind: 'prn', qty: q(i.qty), max, warn: String(i.warn || '').trim() };
  }
  if (!Array.isArray(i.phases) || !i.phases.length) bad(_.ePhase);
  o.phases = i.phases.map((p, x) => {
    const days = p.days ? int(p.days, 1, 3650) ?? bad(_.eDays) : null;
    if (!days && x < i.phases.length - 1) bad(_.eLast);
    const freq = ['every', 'week'].includes(p.freq) ? p.freq : 'day', r = { qty: q(p.qty), days, freq };
    if (freq === 'every') r.every = int(p.every, 1, 365) ?? bad(_.eEvery);
    if (freq === 'week') { r.week = [...new Set((p.week || []).filter(w => int(w, 0, 6) !== null))].sort(); if (!r.week.length) bad(_.eWeek); }
    r.times = [...new Set(p.times || [])].sort();
    if (!r.times.length || !r.times.every(t => TIME.test(t))) bad(_.eTimes);
    return r;
  });
  return o;
}
// src: foto nel file importato; bring: foto da salvare, con nuovi id
function cleanT(t, keepIds, src, bring) {
  if (!t || !Array.isArray(t.items)) throw new Error(_.eTherapy);
  return { id: keepIds && t.id || C.uid(), name: String(t.name || _.therapy), start: DATE.test(t.start) ? t.start : today(), notes: String(t.notes || ''), items: t.items.map(i => clean({ ...i, id: keepIds ? i.id : null, stock: keepIds ? i.stock : null, photos: (Array.isArray(i.photos) ? i.photos : []).filter(p => src && Object.hasOwn(src, p) && isPhoto(src[p])).slice(0, 3).map(p => { const id = C.uid(); bring[id] = src[p]; return id; }) })) };
}

const usedPhotos = ts => new Set(ts.flatMap(t => t.items.flatMap(i => i.photos || [])));
const photosOf = ts => Object.fromEntries([...usedPhotos(ts)].filter(id => photos.has(id)).map(id => [id, photos.get(id)]));
const sweep = () => keepOnly(usedPhotos(S.therapies)).catch(() => {});
async function store(map) { try { await putPhotos(map); return true; } catch { return false; } }

function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
}

// ---------- Azioni ----------
const T = id => S.therapies.find(t => t.id === id);
function findDose(key) { const [id, date] = key.split('|'); return DATE.test(date) ? C.dayDoses(S.therapies, date).find(d => d.key === key && d.i.id === id) : null; }
// Scorta: la quantità scalata (q) resta nella registrazione, così annullandola torna indietro
const round4 = n => Math.round(n * 1e4) / 1e4;
function spend(i, qty) {
  if (!i.stock || !qty) return {};
  const q = Math.min(qty, i.stock.n); i.stock.n = round4(i.stock.n - q); return { q, d: Date.now() };
}
function giveBack(i, l) { if (i?.stock && l?.q && l.d >= i.stock.ts) i.stock.n = round4(i.stock.n + l.q); }
const itemOf = id => S.therapies.flatMap(t => t.items).find(i => i.id === id);
// Un solo avviso per ogni volta che la scorta scende sotto la soglia
function checkStock() {
  let add = false; const low = new Map(lowItems().map(x => [x.i.id, x]));
  for (const i of S.therapies.flatMap(t => t.items)) {
    if (!i.stock || i.stock.w === low.has(i.id)) continue;
    i.stock.w = low.has(i.id); add = true; const k = 'stock|' + i.id;
    S.notes = S.notes.filter(n => n.stock !== i.id);
    if (!i.stock.w) { reg?.getNotifications({ tag: k }).then(l => l.forEach(n => n.close())).catch(() => {}); continue; }
    const now = Date.now(); S.notes.unshift({ k, stock: i.id, due: now, at: now, title: nameOf(i), qty: null, unit: '', seen: false });
    if ('Notification' in window && Notification.permission === 'granted') notify(_.buy(nameOf(i)), stockText(i, low.get(i.id).s), k, photos.get(pics(i)[0]));
  }
  return add;
}
function mark(key, s) {
  const d = findDose(key); if (!d || d.date > today()) return;
  giveBack(d.i, S.log[key]);
  if (s) S.log[key] = { s, ts: d.date === today() ? Date.now() : null, ...(s === 'taken' && (d.date === today() || due(d) >= (d.i.stock?.ts || 0)) ? spend(d.i, d.qty) : {}) }; else delete S.log[key];
  checkStock(); alerts.delete(key); save(); render();
  reg?.getNotifications({ tag: key }).then(l => l.forEach(n => n.close())).catch(() => {});
}
function addPrn(i) { S.prn.push({ id: C.uid(), item: i.id, ts: Date.now(), ...spend(i, i.qty) }); checkStock(); save(); close(); render(); toast(_.recordedToast); }

const ACT = {
  tab: b => { if (b.dataset.t === 'avv') return openNotes(); tab = b.dataset.t; if (tab === 'oggi') day = today(); render(); scrollTo(0, 0); },
  day: b => { day = b.dataset.d; tab = 'oggi'; render(); scrollTo(0, 0); },
  mon: b => { const d = parse(month + '-01'); d.setMonth(d.getMonth() + +b.dataset.n); month = iso(d).slice(0, 7); render(); },
  take: b => mark(b.dataset.k, S.log[b.dataset.k]?.s === 'taken' ? null : 'taken'),
  skip: b => mark(b.dataset.k, 'skipped'), undo: b => mark(b.dataset.k, null),
  prn: b => {
    const i = S.therapies.flatMap(t => t.items).find(i => i.id === b.dataset.i), n = prnToday(i, today()).length;
    const full = i.max && n >= i.max, m = [full ? _.overMax(n, i.max) : '', i.warn].filter(Boolean).join(' ');
    m ? ask(i.name, m, full ? _.recordAnyway : _.record, () => addPrn(i)) : addPrn(i);
  },
  prnDel: b => { const p = S.prn.find(p => p.id === b.dataset.id); giveBack(itemOf(p?.item), p); S.prn = S.prn.filter(p => p.id !== b.dataset.id); checkStock(); save(); render(); },
  close, yes: () => pending?.(),
  newT: () => { draft = { isNew: true, t: { id: C.uid(), name: '', start: today(), notes: '', items: [] } }; formT(); },
  editT: b => { draft = { t: structuredClone(T(b.dataset.t)) }; formT(); },
  saveT: () => {
    const t = draft.t; if (!t.name.trim()) return err(_.eName); if (!DATE.test(t.start)) return err(_.eFirst);
    const n = S.therapies.findIndex(x => x.id === t.id); n < 0 ? S.therapies.push(t) : S.therapies[n] = t;
    const first = draft.isNew; save(); tab = 'ter'; if (first) { render(); return ACT.newI({ dataset: { t: t.id } }); } close(); render();
  },
  delT: () => { const t = draft.t; ask(_.delTherapyQ, _.delP(t.name), _.del, () => { t.items.forEach(forget); S.therapies = S.therapies.filter(x => x.id !== t.id); save(); sweep(); close(); render(); }, true); },
  newI: b => { const t = T(b.dataset.t); draft = { isNew: true, step: 'what', tid: t.id, fresh: {}, i: { photos: [], pack: '', left: '', lead: '', id: C.uid(), kind: 'plan', name: '', strength: '', unit: 'compressa', qty: '', max: '', warn: '', time: '', notes: '', date: t.start, color: t.items.length % COL.length, phases: [newPhase()] } }; formI(true); },
  editI: b => { const t = T(b.dataset.t), i = structuredClone(t.items.find(i => i.id === b.dataset.i)); const fq = q => ({ 0.25: '1/4', 0.5: '1/2', 0.75: '3/4' })[q] || String(q ?? 1).replace('.', _.dec);
    draft = { step: 'sum', review: true, tid: t.id, fresh: {}, orig: i.stock, i: { photos: [], strength: '', unit: 'compressa', lead: i.kind === 'prn' ? 3 : 5, max: '', warn: '', time: '09:00', ...i, qty: fq(i.qty), pack: i.pack ? fq(i.pack) : '', left: i.stock ? fq(i.stock.n) : '', kind: i.kind || 'plan', date: C.itemStart(t, i), phases: (i.phases || [newPhase()]).map(p => ({ ...newPhase(), ...p, qty: fq(p.qty), days: p.days || '', endless: !!i.phases && !p.days })) } };
    const sg = p => JSON.stringify([p.freq, p.freq === 'every' && p.every, p.freq === 'week' && p.week, p.times]); draft.split = draft.i.phases.some(p => sg(p) !== sg(draft.i.phases[0])); if (i.kind) draft.i.qty = fq(i.qty); formI(true); },
  // La nuova dose e la sua durata restano vuote: vanno copiate dalla ricetta, non proposte dall'app
  addP: () => { const l = draft.i.phases.at(-1); l.endless = false; draft.i.phases.push({ ...structuredClone(l), qty: '', days: '' }); formI(); },
  vary: b => { const p = draft.i.phases; if (b.dataset.v === '1') { if (p.length < 2) return ACT.addP(); } else { p.length = 1; draft.split = false; } formI(); },
  kind: b => { draft.i.kind = b.dataset.v; formI(); },
  qty: b => { const o = b.dataset.x === '' ? draft.i : draft.i.phases[+b.dataset.x]; o.qty = b.dataset.v; formI(); },
  slot: b => { const p = draft.i.phases[+b.dataset.x], v = b.dataset.v; p.times = p.times.includes(v) ? p.times.filter(t => t !== v) : [...p.times, v].sort(); formI(); },
  goto: b => { draft.step = b.dataset.v; draft.review = true; formI(true); },
  back: () => { const st = stepsOf(draft.i.kind); draft.step = st[st.indexOf(draft.step) - 1]; formI(true); },
  next: () => {
    const d = draft, st = stepsOf(d.i.kind); try { checkStep(d.step, d); } catch (e) { return err(e.message); }
    // In revisione si torna al riepilogo, ma solo se gli altri passaggi sono completi (per esempio dopo un cambio di tipo)
    d.step = d.review ? st.find(x => { try { checkStep(x, d); } catch { return true; } }) || 'sum' : st[st.indexOf(d.step) + 1]; formI(true);
  },
  tour: () => { tourN = 0; showTour(); }, tourGo: b => { tourN += +b.dataset.n; showTour(); },
  delP: b => { draft.i.phases.splice(+b.dataset.x, 1); formI(); },
  addH: b => { draft.i.phases[+b.dataset.x].times.push(''); formI(); },
  delH: b => { draft.i.phases[+b.dataset.x].times.splice(+b.dataset.n, 1); formI(); },
  wd: b => { const p = draft.i.phases[+b.dataset.x], w = +b.dataset.w; p.week = p.week.includes(w) ? p.week.filter(x => x !== w) : [...p.week, w]; formI(); },
  col: b => { draft.i.color = +b.dataset.n; formI(); },
  saveI: async () => {
    const t = T(draft.tid), isNew = draft.isNew; try {
      for (const x of stepsOf(draft.i.kind)) checkStep(x, draft);
      if (draft.i.kind !== 'prn' && !DATE.test(draft.i.date)) throw new Error(_.eDate);
      // «Rimaste» vuoto = scatola piena; se il numero non è cambiato si tiene il conteggio in corso
      const x = String(draft.i.left).trim(), was = draft.orig, same = was && x === String(({ 0.25: '1/4', 0.5: '1/2', 0.75: '3/4' })[was.n] || was.n).replace('.', _.dec);
      const n0 = x === '' ? C.parseQty(draft.i.pack) : /^0+([.,]0+)?$/.test(x) ? 0 : C.parseQty(x);
      if (x !== '' && n0 === null) throw new Error(_.eStock);
      const stock = same ? was : n0 === null ? null : { n: n0, ts: Date.now(), w: false };
      const o = clean({ ...draft.i, phases: phasesOf(draft), stock, offset: draft.i.kind === 'prn' ? 0 : C.diffDays(t.start, draft.i.date) });
      if (!await store(Object.fromEntries(o.photos.filter(id => draft.fresh[id]).map(id => [id, draft.fresh[id]])))) throw new Error(_.photoFail);
      const n = t.items.findIndex(x => x.id === o.id); n < 0 ? t.items.push(o) : t.items[n] = o;
      checkStock(); save(); sweep(); tab = 'ter';
      if (!isNew) { close(); render(); return; }
      draft = null; render();
      open(`<h2 class="big">${h(_.addedT(o.name))}</h2><p>${_.addedP}</p><div class="foot"><button class="btn" data-a="newI" data-t="${h(t.id)}">${_.addAnother}</button><button class="pri" data-a="close">${_.finished}</button></div>`);
    } catch (e) { err(e.message); }
  },
  cam: () => $('#cam').click(), gal: () => $('#gal').click(),
  delPh: b => { draft.i.photos = draft.i.photos.filter(x => x !== b.dataset.id); formI(); },
  photo: b => {
    const d = b.dataset.k && findDose(b.dataset.k), i = S.therapies.flatMap(t => t.items).find(i => i.id === b.dataset.i), q = d ? d.qty : i.kind === 'prn' ? i.qty : null;
    open(`<h2 class="big">${h(nameOf(i))}</h2>${q ? `<p class="big row">${pill(q, col(i), 40)}<span>${h(qtyOf(q, i.unit))}</span></p>` : ''}${i.notes ? `<p>${h(i.notes)}</p>` : ''}
      ${pics(i).map(id => `<img class="full" src="${photos.get(id)}" alt="${h(nameOf(i))}">`).join('')}
      <div class="foot"><button class="btn" data-a="close">${_.close}</button>${d && d.date <= today() && S.log[d.key]?.s !== 'taken' ? `<button class="pri" data-a="takeC" data-k="${h(d.key)}">${_.markTaken}</button>` : ''}</div>`);
    dlg.scrollTop = 0;
  },
  alTake: b => { mark(b.dataset.k, 'taken'); showAlert(); },
  restock: b => {
    const i = itemOf(b.dataset.i); if (!i) return; draft = { st: i.id };
    open(`<h2 style="margin-top:0">${h(nameOf(i))}</h2>${i.stock ? `<p>${h(_.stockLeft(qtyOf(i.stock.n, i.unit)))}</p>` : ''}
      <label>${h(_.boughtQ(pl(i.unit)))}<input id="stk" inputmode="decimal" value="${i.pack ? h(String(i.pack).replace('.', _.dec)) : ''}"></label><p class="err" id="err" role="alert"></p>
      <div class="foot"><button class="btn" data-a="close">${_.cancel}</button><button class="pri" data-a="saveStock">${_.save}</button></div>`);
  },
  saveStock: () => {
    const i = itemOf(draft.st), v = C.parseQty($('#stk').value); if (!i || v === null) return err(_.eStock);
    if (i.stock) i.stock.n = round4(i.stock.n + v); else i.stock = { n: v, ts: Date.now(), w: false };
    checkStock(); save(); close(); render(); toast(_.stockSaved);
  },
  clearN: () => { S.notes = []; save(); render(); },
  takeC: b => { mark(b.dataset.k, 'taken'); close(); },
  delI: () => { const { i, tid } = draft; ask(_.delQ, _.delP(i.name), _.del, () => { const t = T(tid); t.items = t.items.filter(x => x.id !== i.id); forget(i); save(); sweep(); close(); render(); }, true); },
  expT: b => { const t = T(b.dataset.t); download(`cureme-therapy-${t.name.replace(/[^\p{L}\d]+/gu, '-')}.json`, JSON.stringify({ type: 'careme-terapia', therapy: t, photos: photosOf([t]) }, null, 1), 'application/json'); },
  backup: () => download(`cureme-backup-${today()}.json`, JSON.stringify({ type: 'careme-backup', data: S, photos: photosOf(S.therapies) }), 'application/json'),
  install: async () => {
    const p = self.installPrompt; if (!p) return;
    self.installPrompt = null; p.prompt(); p.userChoice.finally(refresh); // la proposta vale una volta sola
  },
  check: async b => {
    if (!reg) return toast(_.checkNo);
    b.disabled = true; b.textContent = _.checking;
    try {
      await reg.update(); lastCheck = Date.now();
      const w = reg.installing || reg.waiting, ok = w ? await follow(w) : true;
      if (!ok) throw new Error(); if (!waiting) toast(_.upToDate); else scrollTo(0, 0);
    } catch { toast(_.checkFail); }
    refresh();
  },
  update: () => { updating = true; waiting?.postMessage('aggiorna'); },
  import: () => $('#file').click(),
  doImport: async () => {
    const t = draft.imp, v = $('#impD').value; if (!DATE.test(v)) return err(_.eFirst);
    if (!await store(draft.bring)) return err(_.photoFail);
    t.start = v;
    if ($('#impP').checked) t.items.forEach(i => { if (i.kind !== 'prn') for (let d = C.itemStart(t, i); d <= today(); d = addDays(d, 1)) C.dosesOn(t, i, d).forEach(x => { if (due(x) < Date.now()) S.log[x.key] = { s: 'taken', ts: null }; }); });
    S.therapies.push(t); save(); close(); tab = 'oggi'; day = today(); render(); toast(_.imported);
  },
  ics: () => {
    const t1 = addDays(today(), 1), buy = S.therapies.flatMap(t => t.items.map(i => ({ i, s: sup(t, i) }))).filter(x => x.s?.out).map(({ i, s }) => {
      const d = addDays(s.out, -i.lead); return { id: i.id + '-stock', date: d < t1 ? t1 : d, time: '09:00', title: _.buy(nameOf(i)) };
    });
    const x = C.toICS(S.therapies, today(), { qty: qtyOf, nOf: _.nOf }, buy); if (!x.includes('BEGIN:VEVENT')) return toast(_.icsNone);
    download('cureme-reminders.ics', x, 'text/calendar');
  },
  askN: () => { Notification.requestPermission().then(() => { render(); tick(); }); },
  testN: () => { notify(_.testT, _.testB, null); },
  wipe: () => ask(_.wipeQ, _.wipeP, _.wipe, () => { S = { ...empty(), lang: S.lang, theme: S.theme, tour: true, tick: Date.now() }; try { localStorage.removeItem('dosi'); } catch { } save(); sweep(); close(); render(); }, true),
};
function forget(i) { for (const k in S.log) if (k.startsWith(i.id + '|')) delete S.log[k]; S.prn = S.prn.filter(p => p.item !== i.id); S.notes = S.notes.filter(n => !n.k.startsWith(i.id + '|') && n.stock !== i.id); }

// ---------- Scorrimento in Oggi ----------
// Sulla riga dei giorni si cambia settimana, nel resto della vista si cambia giorno
let drag = null, dragEnd = 0;
const dragEl = d => $(d.week ? '.strip' : '#day');
function dragStop() { const el = drag?.on && dragEl(drag); if (el) el.style.transform = ''; drag = null; }
document.addEventListener('pointerdown', e => {
  if (!e.isPrimary) return dragStop(); // secondo dito: è uno zoom
  drag = null;
  if (e.pointerType === 'mouse' || dlg.open || !e.target.closest('#view.swipe') || (visualViewport?.scale || 1) > 1.05) return;
  if (e.clientX < 24 || e.clientX > innerWidth - 24) return; // i bordi servono ai gesti del telefono
  drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, week: !!e.target.closest('.strip'), on: false };
});
document.addEventListener('pointermove', e => {
  if (!drag || !e.isPrimary) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.on) { if (Math.hypot(dx, dy) < 10) return; if (Math.abs(dx) < Math.abs(dy) * 1.3) { drag = null; return; } drag.on = true; }
  const el = dragEl(drag); if (el) el.style.transform = `translateX(${dx}px)`;
});
document.addEventListener('pointercancel', dragStop);
document.addEventListener('pointerup', e => {
  if (!drag || !e.isPrimary) return; if (!drag.on) { drag = null; return; }
  const d = drag, dx = e.clientX - d.x, far = Math.abs(dx); dragEnd = Date.now(); dragStop();
  if (dlg.open || tab !== 'oggi' || !(far > 60 || (far > 30 && far / (e.timeStamp - d.t) > .4))) return;
  const dir = dx < 0 ? 1 : -1; day = addDays(day, dir * (d.week ? 7 : 1)); render(); scrollTo(0, 0);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) dragEl(d)?.animate([{ transform: `translateX(${dir * 45}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' });
});
// Uno scorrimento iniziato sopra un pulsante non deve mai registrare una dose
document.addEventListener('click', e => { if (Date.now() - dragEnd < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
visualViewport?.addEventListener('resize', () => document.documentElement.classList.toggle('zoomed', visualViewport.scale > 1.05));

let busy = false; // evita doppi tocchi durante i salvataggi
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b || busy) return;
  busy = true; try { await ACT[b.dataset.a]?.(b); } finally { busy = false; }
});
document.addEventListener('change', e => { if (e.target.id === 'lang') { S.lang = e.target.value; setLang(); save(); render(); $('#lang').focus(); } else if (e.target.id === 'theme') { S.theme = e.target.value; setTheme(); save(); } });
for (const id of ['cam', 'gal']) $('#' + id).addEventListener('change', async e => {
  const f = e.target.files[0], d = draft; e.target.value = ''; if (!f || !d?.i) return;
  try { const img = await shrink(f), k = C.uid(); if (draft !== d) return; d.fresh[k] = img; d.i.photos.push(k); formI(); } catch { if (draft === d) err(_.photoBad); }
});
dlg.addEventListener('close', () => {
  if (dlg.open) return;
  draft = pending = null; if (dlg.querySelector('[data-alert]')) alerts.clear(); dlg.innerHTML = '';
  render(); if (alerts.size) showAlert();
});
dlg.addEventListener('input', e => {
  const f = e.target.dataset.f; if (!f || !draft) return;
  const px = e.target.closest('[data-p]'), o = px ? draft.i.phases[+px.dataset.p] : draft.i || draft.t;
  const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  if (f === 'split') { if (v) draft.i.phases.forEach((p, x) => { if (x) { const a = draft.i.phases[0]; Object.assign(p, { freq: a.freq, every: a.every, week: [...a.week], times: [...a.times] }); } }); draft.split = v; }
  else if (px && /^t\d+$/.test(f)) o.times[+f.slice(1)] = v; else o[f] = v;
  if ('r' in e.target.dataset) return formI();
  if (f === 'qty') { const b = (px || dlg).querySelectorAll('[data-a=qty]'); b.forEach(x => x.setAttribute('aria-pressed', C.parseQty(v) === C.parseQty(x.dataset.v))); }
  const pv = $('#prev'); if (pv) pv.innerHTML = preview(draft); const er = $('#err'); if (er) er.textContent = '';
});
$('#file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (['careme-backup', 'dosi-backup'].includes(j.type)) {
      const d = j.data, bring = {}, n = { ...empty(), lang: S.lang, theme: S.theme, tour: true, therapies: (d.therapies || []).map(t => cleanT(t, true, j.photos, bring)) };
      for (const [k, v] of Object.entries(d.log || {})) if (['taken', 'skipped'].includes(v?.s)) n.log[k] = { s: v.s, ts: Number(v.ts) || null, ...(Number(v.q) > 0 ? { q: Number(v.q), d: Number(v.d) || 0 } : {}) };
      n.prn = (d.prn || []).filter(p => Number(p.ts)).map(p => ({ id: C.uid(), item: String(p.item), ts: Number(p.ts), ...(Number(p.q) > 0 ? { q: Number(p.q), d: Number(p.d) || 0 } : {}) }));
      ask(_.restoreQ, _.restoreP, _.restore, async () => { if (!await store(bring)) return toast(_.photoFail); S = n; save(); sweep(); close(); render(); toast(_.restored); });
    } else if (['careme-terapia', 'dosi-terapia'].includes(j.type)) {
      const bring = {}, t = cleanT(j.therapy, false, j.photos, bring); draft = { imp: t, bring };
      open(`<h2 style="margin-top:0">${h(_.importQ(t.name))}</h2><p>${t.items.map(i => h(i.name)).join(', ')}</p>
        <label>${_.importDay}<input type="date" id="impD" value="${today()}"></label>
        <label class="ck"><input type="checkbox" id="impP">${_.importPast}</label>
        <p class="mut">${_.importHint}</p><p class="err" id="err" role="alert"></p>
        <div class="foot"><button class="btn" data-a="close">${_.cancel}</button><button class="pri" data-a="doImport">${_.import}</button></div>`);
    } else throw new Error(_.eFile);
  } catch (x) { toast(x instanceof SyntaxError ? _.eRead : x.message); }
});

// ---------- Notifiche (ad app aperta) ----------
async function notify(title, body, key, image) {
  const o = { body, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', requireInteraction: true, vibrate: [250, 120, 250], tag: key || 'prova', renotify: true, data: { key }, actions: key && !key.startsWith('stock|') ? [{ action: 'taken', title: _.taken }, { action: 'snooze', title: _.snooze }] : [] };
  if (image) o.image = image;
  try { const r = await navigator.serviceWorker?.getRegistration(); if (r) return await r.showNotification(title, o); delete o.actions; new Notification(title, o); } catch { toast(title); }
}
// Ogni dose che scatta finisce in S.notes. S.tick è l'ultimo controllo: alla riapertura si recupera ciò che è scattato nel frattempo.
const noteOpen = n => { const d = findDose(n.k); return d && due(d) === n.due && !S.log[n.k] ? d : null; };
const unread = () => S.notes.filter(n => !n.seen && (n.stock || noteOpen(n)));
function collect(now) {
  const from = Math.max(S.tick || now - 2 * 36e5, now - 7 * 864e5); let add = 0;
  for (let day = iso(new Date(from)); day <= today(); day = addDays(day, 1)) for (const d of C.dayDoses(S.therapies, day)) {
    const w = due(d);
    if (w <= from || w > now || S.log[d.key] || S.notes.some(n => n.k === d.key && n.due === w)) continue;
    S.notes.push({ k: d.key, due: w, at: now, title: nameOf(d.i), qty: d.qty, unit: d.i.unit || '', seen: false }); add++;
  }
  S.tick = now;
  S.notes = S.notes.filter(n => now - n.due < 30 * 864e5).sort((a, b) => b.due - a.due).slice(0, 200);
  return add;
}
function tick() {
  const turned = today() !== lastToday;
  if (turned) { if (day === lastToday) day = today(); lastToday = today(); }
  const now = Date.now(), add = collect(now) + checkStock(), visible = !document.hidden; let fired = false;
  for (const n of S.notes) {
    if (n.stock) continue;
    if (now - n.due > 2 * 36e5) break; // elenco dal più recente
    const d = noteOpen(n); if (!d || now - (S.notified[n.k] || 0) < 15 * 6e4) continue;
    const inf = C.phaseInfo(d, S.log);
    if ('Notification' in window && Notification.permission === 'granted')
      notify(nameOf(d.i), [d.qty ? qtyOf(d.qty, d.i.unit) + (inf ? ` (${_.nOf(inf.n, inf.tot)})` : '') : '', d.i.notes].filter(Boolean).join('. '), d.key, photos.get(pics(d.i)[0]));
    S.notified[n.k] = now; alerts.add(n.k); fired = true;
  }
  if (fired) for (const k in S.notified) if (now - S.notified[k] > 864e5) delete S.notified[k];
  if (add || fired || !ticked || now - ticked > 5 * 6e4) { ticked = now; save(); }
  if (fired && visible) { try { navigator.vibrate?.([250, 120, 250]); } catch { } if (!('Notification' in window) || Notification.permission !== 'granted') beep(); }
  if ((add || turned) && !dlg.open) render(); else if (add) badge();
  if (visible) showAlert();
}
// Avviso a schermo delle dosi appena scattate; se è aperta un'altra finestra aspetta che si chiuda
const alerts = new Set(); let ticked = 0;
function showAlert() {
  if (dlg.open && !dlg.querySelector('[data-alert]')) return;
  const ds = [...alerts].map(k => S.log[k] ? null : findDose(k)).filter(Boolean);
  if (!ds.length) { alerts.clear(); if (dlg.open) close(); return; }
  open(`<div data-alert><h2 class="big">${_.timeFor}</h2>${ds.map(d => `<div class="item al">${visual(d.i, d.qty, null)}<div class="grow"><h3>${h(nameOf(d.i))}</h3>${d.qty ? `<strong>${h(qtyOf(d.qty, d.i.unit))}</strong>` : ''}<div class="st">${d.time}${d.i.notes ? '. ' + h(d.i.notes) : ''}</div></div>
    <button class="pri wide" data-a="alTake" data-k="${h(d.key)}">${d.i.kind === 'event' ? _.done : _.markTaken}</button></div>`).join('')}
    <button class="btn wide" style="margin-top:16px" data-a="close">${_.in15}</button></div>`);
}
function beep() {
  try {
    const a = new AudioContext(); if (a.state === 'suspended') a.resume().catch(() => {});
    [0, .25].forEach((t, n) => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = n ? 1040 : 830; g.gain.setValueAtTime(.25, a.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + t + .22); o.connect(g).connect(a.destination); o.start(a.currentTime + t); o.stop(a.currentTime + t + .23); });
    setTimeout(() => a.close(), 1500);
  } catch { }
}
function badge() {
  const n = unread().length;
  try { n ? navigator.setAppBadge?.(n)?.catch(() => {}) : navigator.clearAppBadge?.()?.catch(() => {}); } catch { }
}
// All'apertura della sezione le nuove diventano lette, ma restano evidenziate finché ci si resta
let fresh = new Set();
function openNotes() { tab = 'avv'; fresh = new Set(); seeNotes(); render(); scrollTo(0, 0); }
function seeNotes() { let c = false; for (const n of S.notes) if (!n.seen) { n.seen = c = true; fresh.add(n.k + n.due); } if (c) save(); }
function viewAvv() {
  if (!document.hidden) seeNotes();
  const p = 'Notification' in window ? Notification.permission : 'no', days = new Map();
  for (const n of S.notes) { const k = iso(new Date(n.due)); days.set(k, [...(days.get(k) || []), n]); }
  return `<h1>${_.notices}</h1>${p === 'default' ? `<div class="card"><p>${_.notP}</p><button class="pri wide" data-a="askN">${_.notAsk}</button></div>` : p === 'denied' ? `<div class="card"><p class="err">${_.notDenied}</p></div>` : ''}
    ${S.notes.length ? '' : `<div class="card">${_.noticesNone}</div>`}
    ${[...days].map(([k, l]) => `<h2>${k === today() ? _.today : h(fd(k))}</h2>${l.map(n => {
      if (n.stock) {
        const i = itemOf(n.stock), t = S.therapies.find(t => t.items.includes(i)), s = i && sup(t, i); if (!s) return '';
        return `<article class="dose">${visual(i, null)}<div class="grow"><h3>${h(_.buy(nameOf(i)))}</h3><div class="st">${hm(n.due)}${fresh.has(n.k + n.due) ? ` <b class="new">${_.noticeNew}</b>` : ''}</div><div>${h(stockText(i, s))}</div><button class="btn" style="margin-top:8px" data-a="restock" data-i="${h(i.id)}">${_.bought}</button></div></article>`;
      }
      const l = S.log[n.k], d = noteOpen(n), src = findDose(n.k);
      return `<article class="dose ${d ? 'late' : ''} ${l?.s || ''}">${src ? visual(src.i, src.qty, src.key) : ''}<div class="grow"><h3>${h(n.title)}</h3>${n.qty ? `<div><strong>${h(qtyOf(n.qty, n.unit))}</strong></div>` : ''}
        <div class="st">${hm(n.due)}${fresh.has(n.k + n.due) ? ` <b class="new">${_.noticeNew}</b>` : ''}</div>${n.at - n.due > 3 * 6e4 ? `<div class="st">${h(_.noticeLate(hm(n.at)))}</div>` : ''}
        <div class="st">${l ? `<b>${l.s === 'taken' ? (src?.i.kind === 'event' ? _.done : _.taken) + (l.ts ? _.atTime(hm(l.ts)) : '') : _.skipped}</b>` : d ? `<b>${_.toRecord}</b> <button class="skip" data-a="skip" data-k="${h(n.k)}">${_.skip}</button>` : ''}</div></div>
        ${d ? `<button class="chk" data-a="take" data-k="${h(n.k)}" aria-label="${_.markTaken}: ${h(n.title)}"></button>` : ''}</article>`; }).join('')}`).join('')}
    ${S.notes.length ? `<p><button class="btn" data-a="clearN">${_.noticesClear}</button></p>` : ''}`;
}
function fromNotif({ action, key }) {
  if (!key) return;
  if (action === 'taken') { mark(key, 'taken'); toast(_.doseSaved); }
  else if (action === 'snooze') { S.notified[key] = Date.now(); alerts.delete(key); save(); }
  else openNotes();
}
startSW();
loadHistory().then(() => { if (tab === 'altro') refresh(); }).catch(() => {});
navigator.storage?.persist?.().catch(() => {});
render();
loadPhotos().then(() => { if (photos.size && !dlg.open) render(); }).catch(() => {});
const q = new URLSearchParams(location.search);
if (q.has('dose')) { fromNotif({ action: q.get('azione'), key: q.get('dose') }); history.replaceState(null, '', './'); }
tick(); setInterval(tick, 2e4);
// Al primo avvio, una volta sola. Chi ha già delle terapie la trova in Altro.
if (!S.tour) { S.tour = true; save(); if (!S.therapies.length && !dlg.open) ACT.tour(); }
setInterval(() => { if (!dlg.open && !document.hidden && tab === 'oggi') render(); }, 6e4);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); if (!dlg.open) render(); if (reg && Date.now() - lastCheck > 6 * 36e5) { lastCheck = Date.now(); reg.update().catch(() => {}); } } });
