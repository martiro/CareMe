import * as C from './core.js';
const { iso, addDays, parse, fmtQty } = C;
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
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); storageOk = true; } catch { storageOk = false; toast('Salvataggio non riuscito: memoria del browser non disponibile'); } }
addEventListener('storage', e => { if (e.key === KEY && e.newValue) { S = { ...empty(), ...JSON.parse(e.newValue) }; render(); } });

let tab = 'oggi', day = today(), month = today().slice(0, 7), draft = null, pending = null, lastToday = today();

// ---------- Formati ----------
const fd = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => parse(s).toLocaleDateString('it-IT', o);
const short = s => fd(s, { day: 'numeric', month: 'short' });
const hm = ts => new Date(ts).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const nameOf = i => [i.name, i.strength].filter(Boolean).join(' ');
const PL = { compressa: 'compresse', capsula: 'capsule', bustina: 'bustine', fiala: 'fiale', cerotto: 'cerotti', applicazione: 'applicazioni' };
const qtyOf = (q, u) => `${fmtQty(q)} ${q > 1 ? PL[u] || u : u}`;
function freqOf(p) {
  if (p.freq === 'every') return `ogni ${p.every} giorni`;
  if (p.freq === 'week') return p.week.map(w => ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'][w]).join(', ');
  return 'ogni giorno';
}
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.className = 'on'; clearTimeout(tt); tt = setTimeout(() => t.className = '', 3500); }

// Pillola disegnata in proporzione alla dose: intera, metà, un quarto
function pill(q, c, s = 30, on = true) {
  const f = q == null ? 1 : q >= 1 ? 1 : q, a = 2 * Math.PI * f, x = 12 + 10 * Math.sin(a), y = 12 - 10 * Math.cos(a);
  const shape = f === 1 ? '<circle cx="12" cy="12" r="10"' : `<path d="M12 12V2A10 10 0 ${f > .5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}Z"`;
  return `<svg class="pill" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="${c}" stroke-width="1.5" opacity=".5"/>${shape} fill="${c}" opacity="${on ? 1 : .22}"/></svg>`;
}
const OK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l5 5 9-11"/></svg>';

// ---------- Viste ----------
const due = d => C.at(d.date, d.time).getTime();
const status = d => S.log[d.key]?.s || (Date.now() > due(d) + 30 * 6e4 ? 'late' : 'todo');

function doseHTML(d) {
  const st = status(d), l = S.log[d.key], inf = C.phaseInfo(d, S.log), future = d.date > today();
  const txt = st === 'taken' ? `<b>${d.i.kind === 'event' ? 'Fatto' : 'Presa'}${l.ts ? ' alle ' + hm(l.ts) : ''}</b>` : st === 'skipped' ? 'Saltata' : st === 'late' ? '<b>Da registrare</b>' : '';
  const count = inf ? `<div class="st">Dose <strong>${inf.n} di ${inf.tot}</strong>${d.i.phases.length > 1 ? ' a questo dosaggio' : ''}, prese ${inf.taken}</div>` : '';
  const chg = inf?.first ? `<div class="st chg">Da oggi la dose cambia: ${h(qtyOf(d.qty, d.i.unit))}</div>`
    : inf?.last && inf.next ? `<div class="st chg">Da domani ${h(qtyOf(inf.next.qty, d.i.unit))}</div>` : '';
  return `<article class="dose ${st}">${pill(d.qty, col(d.i), 34)}<div class="grow"><h3>${h(nameOf(d.i))}</h3>
    ${d.qty ? `<div><strong>${h(qtyOf(d.qty, d.i.unit))}</strong></div>` : ''}${count}${chg}
    ${d.i.notes ? `<div class="st">${h(d.i.notes)}</div>` : ''}<div class="st">${txt}
    ${!future && (st === 'todo' || st === 'late') ? `<button class="skip" data-a="skip" data-k="${h(d.key)}">Salta</button>` : st === 'skipped' ? `<button class="skip" data-a="undo" data-k="${h(d.key)}">Annulla</button>` : ''}</div></div>
    ${future ? '' : `<button class="chk" data-a="take" data-k="${h(d.key)}" aria-pressed="${st === 'taken'}" aria-label="${st === 'taken' ? 'Annulla' : 'Segna come presa'}: ${h(d.i.name)}">${st === 'taken' ? OK : ''}</button>`}</article>`;
}
const prnToday = (i, date) => S.prn.filter(p => p.item === i.id && iso(new Date(p.ts)) === date);

function viewOggi() {
  const t = today(), ds = C.dayDoses(S.therapies, day), done = ds.filter(d => S.log[d.key]?.s === 'taken').length;
  if (!S.therapies.length) return `<h1>CareMe</h1><p>Qui vedrai cosa prendere, quando e a che punto sei.</p>
    <div class="card"><h3>Inizia con una terapia</h3><p class="mut">Creala a mano oppure importa un file già pronto.</p>
    <div class="row"><button class="pri" data-a="newT">Nuova terapia</button><button class="btn" data-a="import">Importa file</button></div></div>`;
  const wd = (parse(day).getDay() + 6) % 7, mon = addDays(day, -wd);
  const strip = [...Array(7)].map((_, n) => { const d = addDays(mon, n); return `<button data-a="day" data-d="${d}" class="${d === day ? 'sel' : ''} ${d === t ? 'now' : ''}" aria-label="${fd(d)}"${d === day ? ' aria-current="date"' : ''}><small>${'LMMGVSD'[n]}</small><b>${+d.slice(8)}</b></button>`; }).join('');
  let old = null, nOld = 0;
  for (let n = 1; n <= 14; n++) { const d = addDays(t, -n), m = C.dayDoses(S.therapies, d).filter(x => !S.log[x.key]).length; if (m) { nOld += m; old = d; } }
  const slots = Map.groupBy ? [...Map.groupBy(ds, d => d.time)] : Object.entries(ds.reduce((o, d) => ((o[d.time] ??= []).push(d), o), {}));
  const prn = S.therapies.filter(x => day >= x.start).flatMap(x => x.items.filter(i => i.kind === 'prn'));
  return `<div class="row sp"><h1>${day === t ? 'Oggi' : h(fd(day, { weekday: 'long', day: 'numeric', month: 'short' }))}</h1>${day !== t ? `<button class="btn" data-a="day" data-d="${t}">Oggi</button>` : `<span class="mut">${h(fd(t))}</span>`}</div>
    <div class="strip">${strip}</div>
    ${day === t && nOld ? `<div class="card row sp"><span class="grow">${nOld === 1 ? 'Una dose' : nOld + ' dosi'} dei giorni scorsi da registrare</span><button class="btn" data-a="day" data-d="${old}">Vedi</button></div>` : ''}
    ${ds.length ? `<p class="mut">${done} di ${ds.length} registrate</p>` : '<div class="card">Niente in programma in questo giorno.</div>'}
    ${slots.map(([tm, l]) => `<section class="slot"><time>${tm}</time><div>${l.map(doseHTML).join('')}</div></section>`).join('')}
    ${prn.length ? '<h2>Solo se serve</h2>' + prn.map(i => { const u = prnToday(i, day), full = i.max && u.length >= i.max;
      return `<div class="card"><div class="row sp"><h3 class="grow">${h(nameOf(i))}</h3>${day === t ? `<button class="btn" data-a="prn" data-i="${h(i.id)}">Registra</button>` : ''}</div>
      <p>${h(qtyOf(i.qty, i.unit))}${i.max ? `, massimo ${i.max} al giorno` : ''}</p>${i.notes ? `<p class="mut">${h(i.notes)}</p>` : ''}${i.warn ? `<p class="err">${h(i.warn)}</p>` : ''}
      <p class="${full ? 'err' : 'mut'}">${u.length ? `Registrate: ${u.length}${i.max ? ' di ' + i.max : ''}` : 'Nessuna registrata'}${full ? '. Massimo raggiunto.' : ''}</p>
      ${u.map(p => `<div class="row sp"><span>Ore ${hm(p.ts)}</span><button class="skip" data-a="prnDel" data-id="${h(p.id)}">Elimina</button></div>`).join('')}</div>`; }).join('') : ''}`;
}

function viewCal() {
  const first = month + '-01', wd = (parse(first).getDay() + 6) % 7, st = addDays(first, -wd), t = today();
  let cells = '';
  for (let n = 0; n < 42; n++) {
    const d = addDays(st, n); if (n >= 35 && n % 7 === 0 && d.slice(0, 7) !== month) break;
    const its = [...new Map(C.dayDoses(S.therapies, d).map(x => [x.i.id, x.i])).values()];
    cells += `<button data-a="day" data-d="${d}" class="${d.slice(0, 7) !== month ? 'out' : ''} ${d === t ? 'now' : ''}" aria-label="${fd(d)}: ${its.length ? h(its.map(i => i.name).join(', ')) : 'niente'}">${+d.slice(8)}<span class="dots">${its.map(i => `<i style="background:${col(i)}"></i>`).join('')}</span></button>`;
  }
  return `<div class="row sp"><h1>${h(fd(first, { month: 'long', year: 'numeric' }))}</h1><div class="row"><button class="btn" data-a="mon" data-n="-1" aria-label="Mese precedente">‹</button><button class="btn" data-a="mon" data-n="1" aria-label="Mese successivo">›</button></div></div>
    <div class="month" style="margin-top:16px">${[...'LMMGVSD'].map(x => `<small>${x}</small>`).join('')}${cells}</div>
    <div class="leg">${S.therapies.flatMap(x => x.items).filter(i => i.kind !== 'prn').map(i => `<span><i style="width:11px;height:11px;border-radius:50%;background:${col(i)}"></i>${h(i.name)}</span>`).join('')}</div>`;
}

function itemHTML(t, i) {
  let body;
  if (i.kind === 'prn') body = `<p>Solo se serve: ${h(qtyOf(i.qty, i.unit))}${i.max ? `, massimo ${i.max} al giorno` : ''}</p>${i.warn ? `<p class="err">${h(i.warn)}</p>` : ''}`;
  else if (i.kind === 'event') body = `<p>${h(fd(C.itemStart(t, i)))}, ore ${i.time}</p>`;
  else {
    const sp = C.phaseSpans(t, i), all = C.itemEnd(t, i) ? C.allDoses(t, i, 121) : [];
    body = sp.map(p => `<p>${h(qtyOf(p.qty, i.unit))}, ${freqOf(p)} alle ${p.times.join(' e ')}<br><span class="mut">${p.end ? (p.start === p.end ? short(p.start) : `dal ${short(p.start)} al ${short(p.end)}`) : `dal ${short(p.start)}, senza fine`}</span></p>`).join('');
    if (all.length && all.length <= 120) {
      const k = all.filter(d => S.log[d.key]?.s === 'taken').length;
      body += `<div class="blister" role="img" aria-label="${k} dosi prese su ${all.length}">${all.map(d => pill(d.qty, col(i), 22, S.log[d.key]?.s === 'taken')).join('')}</div><p class="mut">${k} prese su ${all.length}</p>`;
    }
  }
  return `<div class="item"><div class="row sp"><h3 class="grow">${h(nameOf(i))}</h3><button class="btn" data-a="editI" data-t="${h(t.id)}" data-i="${h(i.id)}" aria-label="Modifica ${h(i.name)}">Modifica</button></div>${body}${i.notes ? `<p class="mut">${h(i.notes)}</p>` : ''}</div>`;
}
function viewTer() {
  return `<div class="row sp"><h1>Terapie</h1><button class="pri" data-a="newT">Nuova</button></div>
    ${S.therapies.map(t => { const e = C.therapyEnd(t); return `<section class="card"><div class="row sp"><div class="grow"><h3>${h(t.name)}</h3><span class="mut">dal ${short(t.start)}${e ? ' al ' + short(e) : ''}${e && e < today() ? ', conclusa' : ''}</span></div><button class="btn" data-a="editT" data-t="${h(t.id)}">Modifica</button></div>
      ${t.notes ? `<p>${h(t.notes)}</p>` : ''}${t.items.map(i => itemHTML(t, i)).join('')}
      <div class="row" style="margin-top:14px"><button class="pri" data-a="newI" data-t="${h(t.id)}">Aggiungi farmaco</button><button class="btn" data-a="expT" data-t="${h(t.id)}">Esporta</button></div></section>`; }).join('') || '<div class="card">Nessuna terapia. Creane una, o importa un file da Altro.</div>'}`;
}

function viewAltro() {
  const p = 'Notification' in window ? Notification.permission : 'no';
  return `<h1>Altro</h1>${storageOk ? '' : '<p class="err">La memoria del browser non è disponibile: i dati non vengono salvati.</p>'}
    <div class="card"><h3>Promemoria nel calendario</h3><p>Suonano anche ad app chiusa. Crea un file con tutte le dosi da oggi in poi e importalo nel calendario del telefono.</p>
    <p class="mut">Se poi cambi la terapia, elimina i vecchi eventi e importa di nuovo il file.</p><button class="pri wide" data-a="ics">Crea file per il calendario</button></div>
    <div class="card"><h3>Notifiche dell'app</h3><p>Arrivano solo mentre l'app è aperta. Si ripetono ogni 15 minuti finché non registri la dose.</p>
    ${p === 'granted' ? '<p><strong>Attive</strong></p><button class="btn" data-a="testN">Prova notifica</button>' : p === 'denied' ? '<p class="err">Bloccate. Riattivale dalle impostazioni del browser.</p>' : p === 'no' ? '<p>Non disponibili qui. Su iPhone aggiungi prima l\'app alla schermata Home.</p>' : '<button class="btn" data-a="askN">Attiva notifiche</button>'}</div>
    <div class="card"><h3>I tuoi dati</h3><p>Restano solo su questo dispositivo. Se cancelli i dati del browser li perdi, quindi salva una copia ogni tanto.</p>
    <div class="row"><button class="btn" data-a="backup">Salva copia</button><button class="btn" data-a="import">Importa file</button></div>
    <p><button class="dan" data-a="wipe">Cancella tutto</button></p></div>
    <p class="mut">L'app ricorda ciò che inserisci e non verifica dosi o interazioni. Se salti una dose, non raddoppiare la successiva: segui il foglio illustrativo o chiedi al medico.</p>`;
}

const ICON = { oggi: 'M5 13l5 5 9-11', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', ter: 'M7 17l10-10M5.5 11.500l6-6a4.900 4.900 0 017 7l-6 6a4.900 4.900 0 01-7-7z', altro: 'M4 7h16M4 12h16M4 17h16' };
function render() {
  $('#view').innerHTML = { oggi: viewOggi, cal: viewCal, ter: viewTer, altro: viewAltro }[tab]();
  $('#nav').innerHTML = [['oggi', 'Oggi'], ['cal', 'Calendario'], ['ter', 'Terapie'], ['altro', 'Altro']].map(([k, l]) =>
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
  open(`<h2 style="margin-top:0">${h(title)}</h2><p>${h(text)}</p><div class="foot"><button class="btn" data-a="close">Annulla</button><button class="${danger ? 'dan' : 'pri'}" data-a="yes">${h(label)}</button></div>`);
}
const opt = (v, l, cur) => `<option value="${h(v)}"${String(v) === String(cur) ? ' selected' : ''}>${h(l)}</option>`;

function formT() {
  const t = draft.t;
  open(`<h2 style="margin-top:0">${draft.isNew ? 'Nuova terapia' : 'Modifica terapia'}</h2>
    <label>Nome<input data-f="name" value="${h(t.name)}" placeholder="Es. Antibiotico"></label>
    <label>Primo giorno<input type="date" data-f="start" value="${h(t.start)}"></label>
    <label>Note<textarea data-f="notes" rows="2">${h(t.notes)}</textarea></label><p class="err" id="err" role="alert"></p>
    <div class="foot">${draft.isNew ? '' : '<button class="dan" data-a="delT">Elimina</button>'}<button class="btn" data-a="close">Annulla</button><button class="pri" data-a="saveT">Salva</button></div>`);
}
const newPhase = () => ({ qty: 1, days: 5, freq: 'day', every: 2, week: [1], times: ['08:00'] });
function formI() {
  const i = draft.i, k = i.kind || 'plan', top = dlg.scrollTop;
  const doseF = `<label>Quantità<input data-f="qty" value="${h(i.qty)}" placeholder="1, 1/2, 15"></label>`;
  const units = `<label>Unità<select data-f="unit">${UNITS.concat(UNITS.includes(i.unit) ? [] : [i.unit]).map(u => opt(u, u, i.unit)).join('')}</select></label>`;
  open(`<h2 style="margin-top:0">${draft.isNew ? 'Aggiungi' : 'Modifica'}</h2>
    <label>Tipo<select data-f="kind" data-r>${opt('plan', 'Farmaco a orari fissi', k)}${opt('prn', 'Farmaco solo se serve', k)}${opt('event', 'Visita o esame', k)}</select></label>
    <label>Nome<input data-f="name" value="${h(i.name)}"></label>
    ${k === 'event' ? '' : `<div class="g2"><label>Dosaggio<input data-f="strength" value="${h(i.strength)}" placeholder="Es. 25 mg"></label>${units}</div>`}
    ${k === 'prn' ? `<div class="g2">${doseF}<label>Massimo al giorno<input type="number" min="1" data-f="max" value="${h(i.max)}"></label></div><label>Avviso prima di registrare<input data-f="warn" value="${h(i.warn)}"></label>`
      : `<div class="g2"><label>Inizio<input type="date" data-f="date" value="${h(i.date)}"></label>${k === 'event' ? `<label>Ora<input type="time" data-f="time" value="${h(i.time)}"></label>` : ''}</div>`}
    ${k === 'plan' ? i.phases.map((p, x) => `<div class="phase" data-p="${x}"><div class="row sp"><strong>${i.phases.length > 1 ? `Fase ${x + 1}` : 'Dose'}</strong>${i.phases.length > 1 ? `<button class="dan" data-a="delP" data-x="${x}">Togli</button>` : ''}</div>
      <div class="g2"><label>Quantità<input data-f="qty" value="${h(p.qty)}" placeholder="1, 1/2, 1/4"></label><label>Giorni<input type="number" min="1" data-f="days" value="${h(p.days)}" placeholder="Senza fine"></label></div>
      <label>Frequenza<select data-f="freq" data-r>${opt('day', 'Ogni giorno', p.freq)}${opt('every', 'Ogni tot giorni', p.freq)}${opt('week', 'Giorni della settimana', p.freq)}</select></label>
      ${p.freq === 'every' ? `<label>Ogni quanti giorni<input type="number" min="2" data-f="every" value="${h(p.every)}"></label>` : ''}
      ${p.freq === 'week' ? `<div class="wd">${[1, 2, 3, 4, 5, 6, 0].map(w => `<button data-a="wd" data-x="${x}" data-w="${w}" aria-pressed="${p.week.includes(w)}" aria-label="${['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'][w]}">${'DLMMGVS'[w]}</button>`).join('')}</div>` : ''}
      <label>Orari</label><div class="row">${p.times.map((t, n) => `<span class="time"><input type="time" data-f="t${n}" value="${h(t)}" aria-label="Orario ${n + 1}">${p.times.length > 1 ? `<button data-a="delH" data-x="${x}" data-n="${n}" aria-label="Togli orario">×</button>` : ''}</span>`).join('')}<button class="btn" data-a="addH" data-x="${x}">+ orario</button></div></div>`).join('') + '<button class="btn wide" style="margin-top:12px" data-a="addP">Poi cambia dose: aggiungi fase</button>' : ''}
    <label>Note<textarea data-f="notes" rows="2" placeholder="Es. a stomaco pieno">${h(i.notes)}</textarea></label>
    <label>Colore</label><div class="sw">${COL.map((c, n) => `<button data-a="col" data-n="${n}" aria-pressed="${i.color === n}" aria-label="Colore ${n + 1}"><i style="background:${c}"></i></button>`).join('')}</div>
    <p class="err" id="err" role="alert"></p>
    <div class="foot">${draft.isNew ? '' : '<button class="dan" data-a="delI">Elimina</button>'}<button class="btn" data-a="close">Annulla</button><button class="pri" data-a="saveI">Salva</button></div>`);
  dlg.scrollTop = top;
}
const err = m => { $('#err').textContent = m; $('#err').scrollIntoView({ block: 'center' }); };
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/, DATE = /^\d{4}-\d\d-\d\d$/;
const int = (v, lo, hi) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : null; };

// Valida e normalizza un elemento, sia dal modulo sia da un file importato. Lancia un messaggio leggibile.
function clean(i) {
  const bad = m => { throw new Error(m); };
  const o = { id: i.id || C.uid(), name: String(i.name || '').trim(), notes: String(i.notes || '').trim(), color: int(i.color, 0, COL.length - 1) ?? 0 };
  if (!o.name) bad('Scrivi il nome.');
  o.offset = int(i.offset || 0, -3650, 3650) ?? 0;
  if (i.kind === 'event') { if (!TIME.test(i.time)) bad('Inserisci l\'ora.'); return { ...o, kind: 'event', time: i.time }; }
  o.strength = String(i.strength || '').trim(); o.unit = String(i.unit || 'compressa');
  const q = v => C.parseQty(v) ?? bad('Quantità non valida: usa per esempio 1, 1/2 o 0,5.');
  if (i.kind === 'prn') {
    const max = i.max ? int(i.max, 1, 99) ?? bad('Il massimo al giorno deve essere un numero intero.') : null;
    return { ...o, kind: 'prn', qty: q(i.qty), max, warn: String(i.warn || '').trim() };
  }
  if (!Array.isArray(i.phases) || !i.phases.length) bad('Serve almeno una fase.');
  o.phases = i.phases.map((p, x) => {
    const days = p.days ? int(p.days, 1, 3650) ?? bad('I giorni devono essere un numero intero.') : null;
    if (!days && x < i.phases.length - 1) bad('Solo l\'ultima fase può essere senza fine.');
    const freq = ['every', 'week'].includes(p.freq) ? p.freq : 'day', r = { qty: q(p.qty), days, freq };
    if (freq === 'every') r.every = int(p.every, 1, 365) ?? bad('Indica ogni quanti giorni.');
    if (freq === 'week') { r.week = [...new Set((p.week || []).filter(w => int(w, 0, 6) !== null))].sort(); if (!r.week.length) bad('Scegli almeno un giorno della settimana.'); }
    r.times = [...new Set(p.times || [])].sort();
    if (!r.times.length || !r.times.every(t => TIME.test(t))) bad('Controlla gli orari.');
    return r;
  });
  return o;
}
function cleanT(t, keepIds) {
  if (!t || !Array.isArray(t.items)) throw new Error('Il file non contiene una terapia valida.');
  return { id: keepIds && t.id || C.uid(), name: String(t.name || 'Terapia'), start: DATE.test(t.start) ? t.start : today(), notes: String(t.notes || ''), items: t.items.map(i => clean({ ...i, id: keepIds ? i.id : null })) };
}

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
function addPrn(i) { S.prn.push({ id: C.uid(), item: i.id, ts: Date.now() }); save(); close(); render(); toast('Registrata'); }

const ACT = {
  tab: b => { tab = b.dataset.t; if (tab === 'oggi') day = today(); render(); scrollTo(0, 0); },
  day: b => { day = b.dataset.d; tab = 'oggi'; render(); scrollTo(0, 0); },
  mon: b => { const d = parse(month + '-01'); d.setMonth(d.getMonth() + +b.dataset.n); month = iso(d).slice(0, 7); render(); },
  take: b => mark(b.dataset.k, S.log[b.dataset.k]?.s === 'taken' ? null : 'taken'),
  skip: b => mark(b.dataset.k, 'skipped'), undo: b => mark(b.dataset.k, null),
  prn: b => {
    const i = S.therapies.flatMap(t => t.items).find(i => i.id === b.dataset.i), n = prnToday(i, today()).length;
    const full = i.max && n >= i.max, m = [full ? `Hai già registrato ${n} dosi oggi: il massimo indicato è ${i.max}.` : '', i.warn].filter(Boolean).join(' ');
    m ? ask(i.name, m, full ? 'Registra comunque' : 'Registra', () => addPrn(i)) : addPrn(i);
  },
  prnDel: b => { S.prn = S.prn.filter(p => p.id !== b.dataset.id); save(); render(); },
  close, yes: () => { const f = pending; f?.(); },
  newT: () => { draft = { isNew: true, t: { id: C.uid(), name: '', start: today(), notes: '', items: [] } }; formT(); },
  editT: b => { draft = { t: structuredClone(T(b.dataset.t)) }; formT(); },
  saveT: () => {
    const t = draft.t; if (!t.name.trim()) return err('Scrivi il nome.'); if (!DATE.test(t.start)) return err('Inserisci il primo giorno.');
    const n = S.therapies.findIndex(x => x.id === t.id); n < 0 ? S.therapies.push(t) : S.therapies[n] = t;
    save(); close(); tab = 'ter'; render();
  },
  delT: () => { const t = draft.t; ask('Eliminare la terapia?', `«${t.name}» e le sue registrazioni verranno cancellate.`, 'Elimina', () => { t.items.forEach(forget); S.therapies = S.therapies.filter(x => x.id !== t.id); save(); close(); render(); }, true); },
  newI: b => { const t = T(b.dataset.t); draft = { isNew: true, tid: t.id, i: { id: C.uid(), kind: 'plan', name: '', strength: '', unit: 'compressa', qty: 1, max: '', warn: '', time: '09:00', notes: '', date: t.start, color: t.items.length % COL.length, phases: [newPhase()] } }; formI(); },
  editI: b => { const t = T(b.dataset.t), i = structuredClone(t.items.find(i => i.id === b.dataset.i)); const fq = q => ({ 0.25: '1/4', 0.5: '1/2', 0.75: '3/4' })[q] || String(q ?? 1).replace('.', ',');
    draft = { tid: t.id, i: { strength: '', unit: 'compressa', max: '', warn: '', time: '09:00', ...i, qty: fq(i.qty), kind: i.kind || 'plan', date: C.itemStart(t, i), phases: (i.phases || [newPhase()]).map(p => ({ ...newPhase(), ...p, qty: fq(p.qty) })) } }; formI(); },
  addP: () => { const l = draft.i.phases.at(-1); if (!l.days) return err('Indica prima quanti giorni dura la fase precedente.'); draft.i.phases.push({ ...structuredClone(l), qty: '' }); formI(); },
  delP: b => { draft.i.phases.splice(+b.dataset.x, 1); formI(); },
  addH: b => { draft.i.phases[+b.dataset.x].times.push('20:00'); formI(); },
  delH: b => { draft.i.phases[+b.dataset.x].times.splice(+b.dataset.n, 1); formI(); },
  wd: b => { const p = draft.i.phases[+b.dataset.x], w = +b.dataset.w; p.week = p.week.includes(w) ? p.week.filter(x => x !== w) : [...p.week, w]; formI(); },
  col: b => { draft.i.color = +b.dataset.n; formI(); },
  saveI: () => {
    const t = T(draft.tid); try {
      if (draft.i.kind !== 'prn' && !DATE.test(draft.i.date)) throw new Error('Inserisci la data.');
      const o = clean({ ...draft.i, offset: draft.i.kind === 'prn' ? 0 : C.diffDays(t.start, draft.i.date) });
      const n = t.items.findIndex(x => x.id === o.id); n < 0 ? t.items.push(o) : t.items[n] = o;
      save(); close(); render();
    } catch (e) { err(e.message); }
  },
  delI: () => { const { i, tid } = draft; ask('Eliminare?', `«${i.name}» e le sue registrazioni verranno cancellate.`, 'Elimina', () => { const t = T(tid); t.items = t.items.filter(x => x.id !== i.id); forget(i); save(); close(); render(); }, true); },
  expT: b => { const t = T(b.dataset.t); download(`terapia-${t.name.replace(/[^\p{L}\d]+/gu, '-')}.json`, JSON.stringify({ type: 'careme-terapia', therapy: t }, null, 1), 'application/json'); },
  backup: () => download(`careme-copia-${today()}.json`, JSON.stringify({ type: 'careme-backup', data: S }), 'application/json'),
  import: () => $('#file').click(),
  doImport: () => {
    const t = draft.imp, v = $('#impD').value; if (!DATE.test(v)) return err('Inserisci il primo giorno.');
    t.start = v;
    if ($('#impP').checked) t.items.forEach(i => { if (i.kind !== 'prn') for (let d = C.itemStart(t, i); d <= today(); d = addDays(d, 1)) C.dosesOn(t, i, d).forEach(x => { if (due(x) < Date.now()) S.log[x.key] = { s: 'taken', ts: null }; }); });
    S.therapies.push(t); save(); close(); tab = 'oggi'; day = today(); render(); toast('Terapia importata');
  },
  ics: () => {
    const x = C.toICS(S.therapies, today()); if (!x.includes('BEGIN:VEVENT')) return toast('Nessuna dose in programma da oggi');
    download('promemoria-careme.ics', x, 'text/calendar');
  },
  askN: async () => { await Notification.requestPermission(); render(); tick(); },
  testN: () => notify('Prova riuscita', 'Le notifiche funzionano mentre l\'app è aperta.', null),
  wipe: () => ask('Cancellare tutto?', 'Terapie e registrazioni verranno eliminate da questo dispositivo.', 'Cancella tutto', () => { S = empty(); try { localStorage.removeItem('dosi'); } catch { } save(); close(); render(); }, true),
};
function forget(i) { for (const k in S.log) if (k.startsWith(i.id + '|')) delete S.log[k]; S.prn = S.prn.filter(p => p.item !== i.id); }

document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) ACT[b.dataset.a]?.(b); });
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
      const d = j.data, n = { ...empty(), therapies: (d.therapies || []).map(t => cleanT(t, true)) };
      for (const [k, v] of Object.entries(d.log || {})) if (['taken', 'skipped'].includes(v?.s)) n.log[k] = { s: v.s, ts: Number(v.ts) || null };
      n.prn = (d.prn || []).filter(p => Number(p.ts)).map(p => ({ id: C.uid(), item: String(p.item), ts: Number(p.ts) }));
      ask('Ripristinare la copia?', 'Sostituisce tutti i dati presenti ora nell\'app.', 'Ripristina', () => { S = n; save(); close(); render(); toast('Copia ripristinata'); });
    } else if (['careme-terapia', 'dosi-terapia'].includes(j.type)) {
      const t = cleanT(j.therapy, false); draft = { imp: t };
      open(`<h2 style="margin-top:0">Importa «${h(t.name)}»</h2><p>${t.items.map(i => h(i.name)).join(', ')}</p>
        <label>Primo giorno della terapia<input type="date" id="impD" value="${today()}"></label>
        <label class="ck"><input type="checkbox" id="impP">Ho già preso tutte le dosi previste fino ad adesso</label>
        <p class="mut">Orari e date si possono cambiare dopo, in Terapie.</p><p class="err" id="err" role="alert"></p>
        <div class="foot"><button class="btn" data-a="close">Annulla</button><button class="pri" data-a="doImport">Importa</button></div>`);
    } else throw new Error('Questo file non viene da CareMe.');
  } catch (x) { toast(x instanceof SyntaxError ? 'Il file non è leggibile.' : x.message); }
});

// ---------- Notifiche (ad app aperta) ----------
async function notify(title, body, key) {
  const o = { body, icon: 'icons/icon-192.png', tag: key || 'prova', renotify: true, data: { key }, actions: key ? [{ action: 'taken', title: 'Presa' }, { action: 'snooze', title: 'Tra 15 min' }] : [] };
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
    notify(nameOf(d.i), [d.qty ? qtyOf(d.qty, d.i.unit) + (inf ? ` (${inf.n} di ${inf.tot})` : '') : '', d.i.notes].filter(Boolean).join('. '), d.key);
    S.notified[d.key] = now; ch = true;
  }
  if (ch) { for (const k in S.notified) if (now - S.notified[k] > 864e5) delete S.notified[k]; save(); }
}
function fromNotif({ action, key }) {
  if (!key) return;
  if (action === 'taken') { mark(key, 'taken'); toast('Dose registrata'); }
  else if (action === 'snooze') { S.notified[key] = Date.now(); save(); }
  else { tab = 'oggi'; day = today(); render(); }
}
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', e => fromNotif(e.data));
}
navigator.storage?.persist?.().catch(() => {});
render();
const q = new URLSearchParams(location.search);
if (q.has('dose')) { fromNotif({ action: q.get('azione'), key: q.get('dose') }); history.replaceState(null, '', './'); }
tick(); setInterval(tick, 2e4);
setInterval(() => { if (!dlg.open && !document.hidden && tab === 'oggi') render(); }, 6e4);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); if (!dlg.open) render(); } });
