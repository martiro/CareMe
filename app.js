import * as C from './core.js';
import { LANGS } from './i18n.js';
import { photos, isPhoto, loadPhotos, putPhotos, keepOnly, shrink } from './photos.js';
const { iso, addDays, parse } = C;
const $ = s => document.querySelector(s);
const h = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const COL = ['#1a73c9', '#c2410c', '#15803d', '#9333ea', '#be185d', '#0e7490', '#a16207', '#64748b'];
const UNITS = ['compressa', 'capsula', 'gocce', 'ml', 'bustina', 'fiala', 'puff', 'cerotto', 'applicazione', 'unità'];
const col = i => COL[i.color] || COL[0];
const today = () => iso(new Date());

// ---------- Stato ----------
const KEY = 'careme';
const empty = () => ({ v: 1, therapies: [], log: {}, prn: [], notified: {} });
let S = empty(), storageOk = true;
try { S = { ...empty(), ...JSON.parse(localStorage.getItem(KEY) || localStorage.getItem('dosi') /* nome precedente */ || '{}') }; } catch { storageOk = false; }
// ---------- Lingua ----------
let _, LOC;
function setLang() {
  const nav = navigator.languages || [navigator.language || 'en'];
  const k = LANGS[S.lang] ? S.lang : nav.map(l => l.slice(0, 2).toLowerCase()).find(l => LANGS[l]) || 'en';
  _ = LANGS[k]; LOC = nav.find(l => l.toLowerCase().startsWith(k + '-')) || _.locale; document.documentElement.lang = k; $('#nav').setAttribute('aria-label', _.sections);
}
setLang();
const wday = (w, style) => new Date(2024, 0, 7 + w, 12).toLocaleDateString(LOC, { weekday: style });
const MON = [1, 2, 3, 4, 5, 6, 0], initials = () => MON.map(w => wday(w, 'narrow').toUpperCase());

function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); storageOk = true; } catch { storageOk = false; toast(_.saveFail); } }
addEventListener('storage', e => { if (e.key === KEY && e.newValue) { S = { ...empty(), ...JSON.parse(e.newValue) }; setLang(); loadPhotos().catch(() => {}).then(() => { if (!dlg.open) render(); }); } });

let tab = 'oggi', day = today(), month = today().slice(0, 7), draft = null, pending = null, lastToday = today();

// ---------- Formati ----------
const fd = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => parse(s).toLocaleDateString(LOC, o);
const short = s => fd(s, { day: 'numeric', month: 'short' });
const hm = ts => new Date(ts).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const nameOf = i => [i.name, i.strength].filter(Boolean).join(' ');
const unitOf = (u, q = 1) => Object.hasOwn(_.units, u) ? _.units[u][q > 1 ? 1 : 0] : u;
const qtyOf = (q, u) => `${C.fmtQty(q, _.dec)} ${unitOf(u, q)}`;
function freqOf(p) {
  if (p.freq === 'every') return _.everyN(p.every);
  if (p.freq === 'week') return MON.filter(w => p.week.includes(w)).map(w => wday(w, 'short')).join(', ');
  return _.everyDay;
}
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.className = 'on'; clearTimeout(tt); tt = setTimeout(() => t.className = '', 3500); }

// Pillola disegnata in proporzione alla dose: intera, metà, un quarto
function pill(q, c, s = 30, on = true) {
  const f = q == null ? 1 : q >= 1 ? 1 : q, a = 2 * Math.PI * f, x = 12 + 10 * Math.sin(a), y = 12 - 10 * Math.cos(a);
  const shape = f === 1 ? '<circle cx="12" cy="12" r="10"' : `<path d="M12 12V2A10 10 0 ${f > .5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}Z"`;
  return `<svg class="pill" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="${c}" stroke-width="1.5" opacity=".5"/>${shape} fill="${c}" opacity="${on ? 1 : .22}"/></svg>`;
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
  if (!S.therapies.length) return `<h1>CareMe</h1><p>${_.intro}</p>
    <div class="card"><h3>${_.startT}</h3><p class="mut">${_.startP}</p>
    <div class="row"><button class="pri" data-a="newT">${_.newTherapy}</button><button class="btn" data-a="import">${_.importFile}</button></div></div>`;
  const wd = (parse(day).getDay() + 6) % 7, mon = addDays(day, -wd);
  const ini = initials(), strip = [...Array(7)].map((_, n) => { const d = addDays(mon, n); return `<button data-a="day" data-d="${d}" class="${d === day ? 'sel' : ''} ${d === t ? 'now' : ''}" aria-label="${fd(d)}"${d === day ? ' aria-current="date"' : ''}><small>${ini[n]}</small><b>${+d.slice(8)}</b></button>`; }).join('');
  let old = null, nOld = 0;
  for (let n = 1; n <= 14; n++) { const d = addDays(t, -n), m = C.dayDoses(S.therapies, d).filter(x => !S.log[x.key]).length; if (m) { nOld += m; old = d; } }
  const slots = Map.groupBy ? [...Map.groupBy(ds, d => d.time)] : Object.entries(ds.reduce((o, d) => ((o[d.time] ??= []).push(d), o), {}));
  const prn = S.therapies.filter(x => day >= x.start).flatMap(x => x.items.filter(i => i.kind === 'prn'));
  return `<div class="row sp"><h1>${day === t ? _.today : h(fd(day, { weekday: 'long', day: 'numeric', month: 'short' }))}</h1>${day !== t ? `<button class="btn" data-a="day" data-d="${t}">${_.today}</button>` : `<span class="mut">${h(fd(t))}</span>`}</div>
    <div class="strip">${strip}</div>
    ${day === t && nOld ? `<div class="card row sp"><span class="grow">${_.pastDue(nOld)}</span><button class="btn" data-a="day" data-d="${old}">${_.view}</button></div>` : ''}
    ${ds.length ? `<p class="mut">${_.recorded(done, ds.length)}</p>` : `<div class="card">${_.nothing}</div>`}
    ${slots.map(([tm, l]) => `<section class="slot"><time>${tm}</time><div>${l.map(doseHTML).join('')}</div></section>`).join('')}
    ${prn.length ? `<h2>${_.asNeeded}</h2>` + prn.map(i => { const u = prnToday(i, day), full = i.max && u.length >= i.max;
      return `<div class="card"><div class="row sp">${pics(i).length ? visual(i, null) : ''}<h3 class="grow">${h(nameOf(i))}</h3>${day === t ? `<button class="btn" data-a="prn" data-i="${h(i.id)}">${_.record}</button>` : ''}</div>
      <p>${h(qtyOf(i.qty, i.unit))}${i.max ? _.maxDay(i.max) : ''}</p>${i.notes ? `<p class="mut">${h(i.notes)}</p>` : ''}${i.warn ? `<p class="err">${h(i.warn)}</p>` : ''}
      <p class="${full ? 'err' : 'mut'}">${u.length ? _.prnCount(u.length, i.max) : _.prnNone}${full ? _.maxReached : ''}</p>
      ${u.map(p => `<div class="row sp"><span>${_.atHour(hm(p.ts))}</span><button class="skip" data-a="prnDel" data-id="${h(p.id)}">${_.del}</button></div>`).join('')}</div>`; }).join('') : ''}`;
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

function itemHTML(t, i) {
  let body;
  if (i.kind === 'prn') body = `<p>${_.asNeeded}: ${h(qtyOf(i.qty, i.unit))}${i.max ? _.maxDay(i.max) : ''}</p>${i.warn ? `<p class="err">${h(i.warn)}</p>` : ''}`;
  else if (i.kind === 'event') body = `<p>${h(fd(C.itemStart(t, i)))}, ${i.time}</p>`;
  else {
    const sp = C.phaseSpans(t, i), all = C.itemEnd(t, i) ? C.allDoses(t, i, 121) : [];
    body = sp.map(p => `<p>${h(_.itemTimes(qtyOf(p.qty, i.unit), freqOf(p), p.times.join(_.and)))}<br><span class="mut">${p.end ? (p.start === p.end ? short(p.start) : _.fromTo(short(p.start), short(p.end))) : _.from(short(p.start)) + _.noEnd}</span></p>`).join('');
    if (all.length && all.length <= 120) {
      const k = all.filter(d => S.log[d.key]?.s === 'taken').length;
      body += `<div class="blister" role="img" aria-label="${_.takenOf(k, all.length)}">${all.map(d => pill(d.qty, col(i), 22, S.log[d.key]?.s === 'taken')).join('')}</div><p class="mut">${_.takenOf(k, all.length)}</p>`;
    }
  }
  return `<div class="item"><div class="row sp">${pics(i).length ? visual(i, null) : ''}<h3 class="grow">${h(nameOf(i))}</h3><button class="btn" data-a="editI" data-t="${h(t.id)}" data-i="${h(i.id)}" aria-label="${_.edit}: ${h(i.name)}">${_.edit}</button></div>${body}${i.notes ? `<p class="mut">${h(i.notes)}</p>` : ''}</div>`;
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
    ${installed() ? '' : `<div class="card"><h3>${_.installT}</h3><p>${_.installP}</p>${self.installPrompt ? `<button class="pri wide" data-a="install">${_.installB}</button>` : ios ? `<p><strong>${_.installIOS}</strong></p>${S.therapies.length ? `<p class="mut">${_.installIOSData}</p>` : ''}` : `<p><strong>${_.installMenu}</strong></p>`}</div>`}
    <div class="card"><h3>${_.icsT}</h3><p>${_.icsP}</p><p class="mut">${_.icsN}</p><button class="pri wide" data-a="ics">${_.icsB}</button></div>
    <div class="card"><h3>${_.notT}</h3><p>${_.notP}</p>
    ${p === 'granted' ? `<p><strong>${_.notOn}</strong></p><button class="btn" data-a="testN">${_.notTest}</button>` : p === 'denied' ? `<p class="err">${_.notDenied}</p>` : p === 'no' ? `<p>${_.notNo}</p>` : `<button class="btn" data-a="askN">${_.notAsk}</button>`}</div>
    <div class="card"><h3><label for="lang" style="margin:0;font-size:inherit">${_.language}</label></h3><select id="lang">${Object.entries(LANGS).map(([k, l]) => `<option value="${k}" lang="${k}"${l === _ ? ' selected' : ''}>${l.label}</option>`).join('')}</select></div>
    <div class="card"><h3>${_.dataT}</h3><p>${_.dataP}</p>
    <div class="row"><button class="btn" data-a="backup">${_.backup}</button><button class="btn" data-a="import">${_.importFile}</button></div>
    <p><button class="dan" data-a="wipe">${_.wipe}</button></p></div>
    <p class="mut">${_.disclaimer}</p>
    <div class="row sp ver"><span>${_.version(self.APP_VERSION)}</span>${waiting ? '' : `<button class="btn" data-a="check">${_.check}</button>`}</div>`;
}

// ---------- Installazione e aggiornamenti ----------
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const refresh = () => { if (!dlg.open) render(); };
let reg = null, waiting = null, lastCheck = 0;
addEventListener('installchange', refresh);
addEventListener('appinstalled', () => { self.installPrompt = null; toast(_.installed); refresh(); });
matchMedia('(display-mode: standalone)').addEventListener?.('change', refresh);

// Segue il download di una nuova versione fino a quando è pronta. Al primo avvio (nessuna versione attiva) non c'è nulla da proporre.
function follow(w) {
  return new Promise(ok => {
    const step = () => {
      if (w.state === 'installed' && reg.active) { waiting = w; refresh(); }
      if (w.state !== 'installing') { w.removeEventListener('statechange', step); ok(w.state !== 'redundant'); }
    };
    w.addEventListener('statechange', step); step();
  });
}
async function startSW() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  const had = !!navigator.serviceWorker.controller; let going = false;
  navigator.serviceWorker.addEventListener('message', e => fromNotif(e.data));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !going && !dlg.open) { going = true; location.reload(); } });
  try {
    reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); lastCheck = Date.now();
    reg.addEventListener('updatefound', () => { if (reg.installing) follow(reg.installing); });
    const w = reg.waiting || reg.installing; if (w) follow(w);
  } catch { }
}

const ICON = { oggi: 'M5 13l5 5 9-11', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', ter: 'M7 17l10-10M5.5 11.500l6-6a4.900 4.900 0 017 7l-6 6a4.900 4.900 0 01-7-7z', altro: 'M4 7h16M4 12h16M4 17h16' };
function render() {
  $('#view').innerHTML = (waiting ? `<div class="card row sp upd"><div class="grow"><h3>${_.newVersion}</h3><span class="mut">${_.newVersionP}</span></div><button class="pri" data-a="update">${_.update}</button></div>` : '') + { oggi: viewOggi, cal: viewCal, ter: viewTer, altro: viewAltro }[tab]();
  $('#nav').innerHTML = [['oggi', _.today], ['cal', _.calendar], ['ter', _.therapies], ['altro', _.more]].map(([k, l]) =>
    `<button data-a="tab" data-t="${k}"${tab === k ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[k]}"/></svg>${l}</button>`).join('');
  const late = C.dayDoses(S.therapies, today()).filter(d => status(d) === 'late').length;
  try { late ? navigator.setAppBadge?.(late)?.catch(() => {}) : navigator.clearAppBadge?.()?.catch(() => {}); } catch { }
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
    <div class="foot">${draft.isNew ? '' : `<button class="dan" data-a="delT">${_.del}</button>`}<button class="btn" data-a="close">${_.cancel}</button><button class="pri" data-a="saveT">${_.save}</button></div>`);
}
const newPhase = () => ({ qty: 1, days: 5, freq: 'day', every: 2, week: [1], times: ['08:00'] });
function formI() {
  const i = draft.i, k = i.kind || 'plan', top = dlg.scrollTop;
  const doseF = `<label>${_.qty}<input data-f="qty" value="${h(i.qty)}" placeholder="1, 1/2, 15"></label>`;
  const units = `<label>${_.unit}<select data-f="unit">${UNITS.concat(UNITS.includes(i.unit) ? [] : [i.unit]).map(u => opt(u, unitOf(u), i.unit)).join('')}</select></label>`;
  open(`<h2 style="margin-top:0">${draft.isNew ? _.add : _.edit}</h2>
    <label>${_.type}<select data-f="kind" data-r>${opt('plan', _.tPlan, k)}${opt('prn', _.tPrn, k)}${opt('event', _.tEvent, k)}</select></label>
    <label>${_.name}<input data-f="name" value="${h(i.name)}"></label>
    ${k === 'event' ? '' : `<div class="g2"><label>${_.strength}<input data-f="strength" value="${h(i.strength)}" placeholder="${_.exStrength}"></label>${units}</div>`}
    ${k === 'prn' ? `<div class="g2">${doseF}<label>${_.maxPerDay}<input type="number" min="1" data-f="max" value="${h(i.max)}"></label></div><label>${_.warn}<input data-f="warn" value="${h(i.warn)}"></label>`
      : `<div class="g2"><label>${_.start}<input type="date" data-f="date" value="${h(i.date)}"></label>${k === 'event' ? `<label>${_.time}<input type="time" data-f="time" value="${h(i.time)}"></label>` : ''}</div>`}
    ${k === 'plan' ? i.phases.map((p, x) => `<div class="phase" data-p="${x}"><div class="row sp"><strong>${i.phases.length > 1 ? _.phase(x + 1) : _.dose}</strong>${i.phases.length > 1 ? `<button class="dan" data-a="delP" data-x="${x}">${_.remove}</button>` : ''}</div>
      <div class="g2"><label>${_.qty}<input data-f="qty" value="${h(p.qty)}" placeholder="1, 1/2, 1/4"></label><label>${_.days}<input type="number" min="1" data-f="days" value="${h(p.days)}" placeholder="${_.endless}"></label></div>
      <label>${_.freq}<select data-f="freq" data-r>${opt('day', _.fDay, p.freq)}${opt('every', _.fEvery, p.freq)}${opt('week', _.fWeek, p.freq)}</select></label>
      ${p.freq === 'every' ? `<label>${_.everyHow}<input type="number" min="2" data-f="every" value="${h(p.every)}"></label>` : ''}
      ${p.freq === 'week' ? `<div class="wd">${MON.map(w => `<button data-a="wd" data-x="${x}" data-w="${w}" aria-pressed="${p.week.includes(w)}" aria-label="${wday(w, 'long')}">${wday(w, 'narrow').toUpperCase()}</button>`).join('')}</div>` : ''}
      <label>${_.times}</label><div class="row">${p.times.map((t, n) => `<span class="time"><input type="time" data-f="t${n}" value="${h(t)}" aria-label="${_.timeN(n + 1)}">${p.times.length > 1 ? `<button data-a="delH" data-x="${x}" data-n="${n}" aria-label="${_.removeTime}">×</button>` : ''}</span>`).join('')}<button class="btn" data-a="addH" data-x="${x}">${_.addTime}</button></div></div>`).join('') + `<button class="btn wide" style="margin-top:12px" data-a="addP">${_.addPhase}</button>` : ''}
    <label>${_.notes}<textarea data-f="notes" rows="2" placeholder="${_.exNotes}">${h(i.notes)}</textarea></label>
    ${k === 'event' ? '' : `<label>${_.photos}</label><p class="mut">${_.photoHint}</p>
    <div class="row">${i.photos.map(id => `<span class="thumb"><img src="${draft.fresh[id] || photos.get(id) || ''}" alt=""><button data-a="delPh" data-id="${h(id)}" aria-label="${_.removePhoto}">×</button></span>`).join('')}</div>
    ${i.photos.length < 3 ? `<div class="row" style="margin-top:8px"><button class="btn" data-a="cam">${_.takePhoto}</button><button class="btn" data-a="gal">${_.pickPhoto}</button></div>` : ''}`}
    <label>${_.color}</label><div class="sw">${COL.map((c, n) => `<button data-a="col" data-n="${n}" aria-pressed="${i.color === n}" aria-label="${_.colorN(n + 1)}"><i style="background:${c}"></i></button>`).join('')}</div>
    <p class="err" id="err" role="alert"></p>
    <div class="foot">${draft.isNew ? '' : `<button class="dan" data-a="delI">${_.del}</button>`}<button class="btn" data-a="close">${_.cancel}</button><button class="pri" data-a="saveI">${_.save}</button></div>`);
  dlg.scrollTop = top;
}
const err = m => { $('#err').textContent = m; $('#err').scrollIntoView({ block: 'center' }); };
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
  const q = v => C.parseQty(v) ?? bad(_.eQty);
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
  return { id: keepIds && t.id || C.uid(), name: String(t.name || _.therapy), start: DATE.test(t.start) ? t.start : today(), notes: String(t.notes || ''), items: t.items.map(i => clean({ ...i, id: keepIds ? i.id : null, photos: (Array.isArray(i.photos) ? i.photos : []).filter(p => src && Object.hasOwn(src, p) && isPhoto(src[p])).slice(0, 3).map(p => { const id = C.uid(); bring[id] = src[p]; return id; }) })) };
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
function mark(key, s) {
  const d = findDose(key); if (!d || d.date > today()) return;
  if (s) S.log[key] = { s, ts: d.date === today() ? Date.now() : null }; else delete S.log[key];
  save(); render();
}
function addPrn(i) { S.prn.push({ id: C.uid(), item: i.id, ts: Date.now() }); save(); close(); render(); toast(_.recordedToast); }

const ACT = {
  tab: b => { tab = b.dataset.t; if (tab === 'oggi') day = today(); render(); scrollTo(0, 0); },
  day: b => { day = b.dataset.d; tab = 'oggi'; render(); scrollTo(0, 0); },
  mon: b => { const d = parse(month + '-01'); d.setMonth(d.getMonth() + +b.dataset.n); month = iso(d).slice(0, 7); render(); },
  take: b => mark(b.dataset.k, S.log[b.dataset.k]?.s === 'taken' ? null : 'taken'),
  skip: b => mark(b.dataset.k, 'skipped'), undo: b => mark(b.dataset.k, null),
  prn: b => {
    const i = S.therapies.flatMap(t => t.items).find(i => i.id === b.dataset.i), n = prnToday(i, today()).length;
    const full = i.max && n >= i.max, m = [full ? _.overMax(n, i.max) : '', i.warn].filter(Boolean).join(' ');
    m ? ask(i.name, m, full ? _.recordAnyway : _.record, () => addPrn(i)) : addPrn(i);
  },
  prnDel: b => { S.prn = S.prn.filter(p => p.id !== b.dataset.id); save(); render(); },
  close, yes: () => pending?.(),
  newT: () => { draft = { isNew: true, t: { id: C.uid(), name: '', start: today(), notes: '', items: [] } }; formT(); },
  editT: b => { draft = { t: structuredClone(T(b.dataset.t)) }; formT(); },
  saveT: () => {
    const t = draft.t; if (!t.name.trim()) return err(_.eName); if (!DATE.test(t.start)) return err(_.eFirst);
    const n = S.therapies.findIndex(x => x.id === t.id); n < 0 ? S.therapies.push(t) : S.therapies[n] = t;
    save(); close(); tab = 'ter'; render();
  },
  delT: () => { const t = draft.t; ask(_.delTherapyQ, _.delP(t.name), _.del, () => { t.items.forEach(forget); S.therapies = S.therapies.filter(x => x.id !== t.id); save(); sweep(); close(); render(); }, true); },
  newI: b => { const t = T(b.dataset.t); draft = { isNew: true, tid: t.id, fresh: {}, i: { photos: [], id: C.uid(), kind: 'plan', name: '', strength: '', unit: 'compressa', qty: 1, max: '', warn: '', time: '09:00', notes: '', date: t.start, color: t.items.length % COL.length, phases: [newPhase()] } }; formI(); },
  editI: b => { const t = T(b.dataset.t), i = structuredClone(t.items.find(i => i.id === b.dataset.i)); const fq = q => ({ 0.25: '1/4', 0.5: '1/2', 0.75: '3/4' })[q] || String(q ?? 1).replace('.', _.dec);
    draft = { tid: t.id, fresh: {}, i: { photos: [], strength: '', unit: 'compressa', max: '', warn: '', time: '09:00', ...i, qty: fq(i.qty), kind: i.kind || 'plan', date: C.itemStart(t, i), phases: (i.phases || [newPhase()]).map(p => ({ ...newPhase(), ...p, qty: fq(p.qty) })) } }; formI(); },
  addP: () => { const l = draft.i.phases.at(-1); if (!l.days) return err(_.ePrev); draft.i.phases.push({ ...structuredClone(l), qty: '' }); formI(); },
  delP: b => { draft.i.phases.splice(+b.dataset.x, 1); formI(); },
  addH: b => { draft.i.phases[+b.dataset.x].times.push('20:00'); formI(); },
  delH: b => { draft.i.phases[+b.dataset.x].times.splice(+b.dataset.n, 1); formI(); },
  wd: b => { const p = draft.i.phases[+b.dataset.x], w = +b.dataset.w; p.week = p.week.includes(w) ? p.week.filter(x => x !== w) : [...p.week, w]; formI(); },
  col: b => { draft.i.color = +b.dataset.n; formI(); },
  saveI: async () => {
    const t = T(draft.tid); try {
      if (draft.i.kind !== 'prn' && !DATE.test(draft.i.date)) throw new Error(_.eDate);
      const o = clean({ ...draft.i, offset: draft.i.kind === 'prn' ? 0 : C.diffDays(t.start, draft.i.date) });
      if (!await store(Object.fromEntries(o.photos.filter(id => draft.fresh[id]).map(id => [id, draft.fresh[id]])))) throw new Error(_.photoFail);
      const n = t.items.findIndex(x => x.id === o.id); n < 0 ? t.items.push(o) : t.items[n] = o;
      save(); sweep(); close(); render();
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
  takeC: b => { mark(b.dataset.k, 'taken'); close(); },
  delI: () => { const { i, tid } = draft; ask(_.delQ, _.delP(i.name), _.del, () => { const t = T(tid); t.items = t.items.filter(x => x.id !== i.id); forget(i); save(); sweep(); close(); render(); }, true); },
  expT: b => { const t = T(b.dataset.t); download(`careme-therapy-${t.name.replace(/[^\p{L}\d]+/gu, '-')}.json`, JSON.stringify({ type: 'careme-terapia', therapy: t, photos: photosOf([t]) }, null, 1), 'application/json'); },
  backup: () => download(`careme-backup-${today()}.json`, JSON.stringify({ type: 'careme-backup', data: S, photos: photosOf(S.therapies) }), 'application/json'),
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
  update: () => { waiting?.postMessage('aggiorna'); },
  import: () => $('#file').click(),
  doImport: async () => {
    const t = draft.imp, v = $('#impD').value; if (!DATE.test(v)) return err(_.eFirst);
    if (!await store(draft.bring)) return err(_.photoFail);
    t.start = v;
    if ($('#impP').checked) t.items.forEach(i => { if (i.kind !== 'prn') for (let d = C.itemStart(t, i); d <= today(); d = addDays(d, 1)) C.dosesOn(t, i, d).forEach(x => { if (due(x) < Date.now()) S.log[x.key] = { s: 'taken', ts: null }; }); });
    S.therapies.push(t); save(); close(); tab = 'oggi'; day = today(); render(); toast(_.imported);
  },
  ics: () => {
    const x = C.toICS(S.therapies, today(), { qty: qtyOf, nOf: _.nOf }); if (!x.includes('BEGIN:VEVENT')) return toast(_.icsNone);
    download('careme-reminders.ics', x, 'text/calendar');
  },
  askN: () => { Notification.requestPermission().then(() => { render(); tick(); }); },
  testN: () => { notify(_.testT, _.testB, null); },
  wipe: () => ask(_.wipeQ, _.wipeP, _.wipe, () => { S = { ...empty(), lang: S.lang }; try { localStorage.removeItem('dosi'); } catch { } save(); sweep(); close(); render(); }, true),
};
function forget(i) { for (const k in S.log) if (k.startsWith(i.id + '|')) delete S.log[k]; S.prn = S.prn.filter(p => p.item !== i.id); }

let busy = false; // evita doppi tocchi durante i salvataggi
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b || busy) return;
  busy = true; try { await ACT[b.dataset.a]?.(b); } finally { busy = false; }
});
document.addEventListener('change', e => { if (e.target.id === 'lang') { S.lang = e.target.value; setLang(); save(); render(); $('#lang').focus(); } });
for (const id of ['cam', 'gal']) $('#' + id).addEventListener('change', async e => {
  const f = e.target.files[0], d = draft; e.target.value = ''; if (!f || !d?.i) return;
  try { const img = await shrink(f), k = C.uid(); if (draft !== d) return; d.fresh[k] = img; d.i.photos.push(k); formI(); } catch { if (draft === d) err(_.photoBad); }
});
dlg.addEventListener('close', () => { draft = pending = null; });
dlg.addEventListener('input', e => {
  const f = e.target.dataset.f; if (!f || !draft) return;
  const px = e.target.closest('[data-p]'), o = px ? draft.i.phases[+px.dataset.p] : draft.i || draft.t;
  if (px && /^t\d+$/.test(f)) o.times[+f.slice(1)] = e.target.value; else o[f] = e.target.value;
  if ('r' in e.target.dataset) formI();
});
$('#file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (['careme-backup', 'dosi-backup'].includes(j.type)) {
      const d = j.data, bring = {}, n = { ...empty(), lang: S.lang, therapies: (d.therapies || []).map(t => cleanT(t, true, j.photos, bring)) };
      for (const [k, v] of Object.entries(d.log || {})) if (['taken', 'skipped'].includes(v?.s)) n.log[k] = { s: v.s, ts: Number(v.ts) || null };
      n.prn = (d.prn || []).filter(p => Number(p.ts)).map(p => ({ id: C.uid(), item: String(p.item), ts: Number(p.ts) }));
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
  const o = { body, icon: 'icons/icon-192.png', tag: key || 'prova', renotify: true, data: { key }, actions: key ? [{ action: 'taken', title: _.taken }, { action: 'snooze', title: _.snooze }] : [] };
  if (image) o.image = image;
  try { const r = await navigator.serviceWorker?.getRegistration(); if (r) return await r.showNotification(title, o); delete o.actions; new Notification(title, o); } catch { toast(title); }
}
function tick() {
  if (today() !== lastToday) { if (day === lastToday) day = today(); lastToday = today(); if (!dlg.open) render(); }
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const now = Date.now(); let ch = false;
  for (const d of C.dayDoses(S.therapies, today())) {
    const w = now - due(d);
    if (S.log[d.key] || w < 0 || w > 2 * 36e5 || now - (S.notified[d.key] || 0) < 15 * 6e4) continue;
    const inf = C.phaseInfo(d, S.log);
    notify(nameOf(d.i), [d.qty ? qtyOf(d.qty, d.i.unit) + (inf ? ` (${_.nOf(inf.n, inf.tot)})` : '') : '', d.i.notes].filter(Boolean).join('. '), d.key, photos.get(pics(d.i)[0]));
    S.notified[d.key] = now; ch = true;
  }
  if (ch) { for (const k in S.notified) if (now - S.notified[k] > 864e5) delete S.notified[k]; save(); }
}
function fromNotif({ action, key }) {
  if (!key) return;
  if (action === 'taken') { mark(key, 'taken'); toast(_.doseSaved); }
  else if (action === 'snooze') { S.notified[key] = Date.now(); save(); }
  else { tab = 'oggi'; day = today(); render(); }
}
startSW();
navigator.storage?.persist?.().catch(() => {});
render();
loadPhotos().then(() => { if (photos.size && !dlg.open) render(); }).catch(() => {});
const q = new URLSearchParams(location.search);
if (q.has('dose')) { fromNotif({ action: q.get('azione'), key: q.get('dose') }); history.replaceState(null, '', './'); }
tick(); setInterval(tick, 2e4);
setInterval(() => { if (!dlg.open && !document.hidden && tab === 'oggi') render(); }, 6e4);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); if (!dlg.open) render(); if (reg && Date.now() - lastCheck > 6 * 36e5) { lastCheck = Date.now(); reg.update().catch(() => {}); } } });
