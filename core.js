// Logica pura: date, fasi, dosi, calendario .ics (nessun accesso a DOM o storage)
export const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const at = (date, time) => { const [h, m] = time.split(':').map(Number); const d = parse(date); d.setHours(h, m, 0, 0); return d; };
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function parseQty(v) {
  const s = String(v).trim().replace(',', '.');
  const m = s.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
  const n = m ? (+m[1] || 0) + (+m[3] ? m[2] / m[3] : NaN) : s === '' ? NaN : Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}
export function fmtQty(n, dec = ',') {
  const i = Math.floor(n), f = { 0.25: '¼', 0.5: '½', 0.75: '¾' }[n - i];
  return f ? (i || '') + f : String(Math.round(n * 100) / 100).replace('.', dec);
}

export const itemStart = (t, i) => addDays(t.start, i.offset || 0);

// Fasi con date assolute; end null = senza fine
export function phaseSpans(t, i) {
  let start = itemStart(t, i); const out = [];
  for (const p of i.phases || []) {
    const end = p.days ? addDays(start, p.days - 1) : null;
    out.push({ ...p, start, end });
    if (!end) break;
    start = addDays(end, 1);
  }
  return out;
}
export function hits(p, date) {
  if (date < p.start || (p.end && date > p.end)) return false;
  if (p.freq === 'every') return diffDays(p.start, date) % (p.every || 1) === 0;
  if (p.freq === 'week') return (p.week || []).includes(parse(date).getDay());
  return true;
}
export function dosesOn(t, i, date) {
  if (i.kind === 'prn') return [];
  if (i.kind === 'event')
    return itemStart(t, i) === date ? [{ key: `${i.id}|${date}|0`, t, i, date, time: i.time, qty: null }] : [];
  const p = phaseSpans(t, i).find(p => date >= p.start && (!p.end || date <= p.end));
  return p && hits(p, date)
    ? p.times.map((time, n) => ({ key: `${i.id}|${date}|${n}`, t, i, date, time, qty: p.qty })) : [];
}
export const dayDoses = (ts, date) =>
  ts.flatMap(t => t.items.flatMap(i => dosesOn(t, i, date))).sort((a, b) => a.time.localeCompare(b.time));

export function itemEnd(t, i) {
  if (i.kind === 'prn') return undefined;
  if (i.kind === 'event') return itemStart(t, i);
  const s = phaseSpans(t, i); return s.length ? s[s.length - 1].end : itemStart(t, i);
}
// null = senza fine
export function therapyEnd(t) {
  const e = t.items.map(i => itemEnd(t, i)).filter(x => x !== undefined);
  return !e.length || e.includes(null) ? null : e.sort().pop();
}
export function allDoses(t, i, max = 400) {
  const out = [], end = itemEnd(t, i); let d = itemStart(t, i);
  for (let n = 0; n < 1500 && out.length < max && (!end || d <= end); n++, d = addDays(d, 1)) out.push(...dosesOn(t, i, d));
  return out;
}

export function phaseTotal(p) {
  if (!p.end) return null;
  let c = 0; for (let d = p.start; d <= p.end; d = addDays(d, 1)) if (hits(p, d)) c += p.times.length;
  return c;
}
// Posizione di una dose nella sua fase: "n di tot", dosi già prese, fase successiva
export function phaseInfo(dose, log) {
  if (dose.i.kind) return null;
  const sp = phaseSpans(dose.t, dose.i), x = sp.findIndex(p => dose.date >= p.start && (!p.end || dose.date <= p.end));
  const p = sp[x]; if (!p || !p.end) return null;
  let n = 0, taken = 0;
  for (let d = p.start; d <= p.end; d = addDays(d, 1)) for (const o of dosesOn(dose.t, dose.i, d)) {
    if (o.date < dose.date || (o.date === dose.date && o.time <= dose.time)) n++;
    if (log[o.key]?.s === 'taken') taken++;
  }
  return { n, tot: phaseTotal(p), taken, first: x > 0 && dose.date === p.start, last: dose.date === p.end, next: sp[x + 1] || null };
}

const r4 = n => Math.round(n * 1e4) / 1e4;
// Scorta: quanto resta, primo giorno con una dose scoperta (out), quanto manca per finire la terapia (missing)
export function supply(t, i, log, today) {
  if (!i.stock || i.kind === 'event') return null;
  const left = i.stock.n;
  if (i.kind === 'prn') return { left, out: null, missing: null, low: left < i.lead * i.qty - 1e-6 };
  const end = itemEnd(t, i); let need = 0, out = null;
  for (let d = today, n = 0; end ? d <= end : n < 400 && !out; d = addDays(d, 1), n++)
    for (const o of dosesOn(t, i, d)) if (!log[o.key]) { need += o.qty; if (!out && need > left + 1e-6) out = d; }
  return { left, out, missing: end ? Math.max(0, Math.ceil(r4(need - left))) : null, low: !!out && diffDays(today, out) <= i.lead };
}

const esc = s => String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
function fold(l) { // max 75 ottetti per riga
  const enc = new TextEncoder(); let out = '', n = 0;
  for (const c of l) { const b = enc.encode(c).length; if (n + b > 73) { out += '\r\n '; n = 1; } out += c; n += b; }
  return out;
}
const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
// fmt: { qty(quantità, unità), nOf(n, totale) } nella lingua dell'interfaccia
export function toICS(ts, from, fmt, extra = []) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CareMe//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const loc = (d, tm) => d.replace(/-/g, '') + 'T' + tm.replace(':', '') + '00';
  const ev = (id, date, time, title, i, rule) => {
    L.push('BEGIN:VEVENT', `UID:${id}@careme`, `DTSTAMP:${stamp}`, `DTSTART:${loc(date, time)}`, 'DURATION:PT10M');
    if (rule) L.push('RRULE:' + rule);
    L.push('SUMMARY:' + esc(title));
    if (i.notes) L.push('DESCRIPTION:' + esc(i.notes));
    L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(title), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
  };
  for (const t of ts) for (const i of t.items) {
    const nm = [i.name, i.strength].filter(Boolean).join(' ');
    if (i.kind === 'event') { const d = itemStart(t, i); if (d >= from) ev(i.id, d, i.time, nm, i); continue; }
    if (i.kind === 'prn') continue;
    phaseSpans(t, i).forEach((p, pi) => {
      let first = null, count = 0;
      const lo = p.start > from ? p.start : from;
      for (let d = lo, n = 0; (p.end ? d <= p.end : n < 400 && !first); d = addDays(d, 1), n++)
        if (hits(p, d)) { first ??= d; count++; }
      if (!first) return;
      // Fasi brevi: un evento per dose, numerato (es. "3 di 5"); fasi lunghe: evento ricorrente
      if (p.end && count * p.times.length <= 120) {
        const tot = phaseTotal(p); let k = 0;
        for (let d = p.start; d <= p.end; d = addDays(d, 1)) if (hits(p, d)) p.times.forEach((tm, n) => {
          k++; if (d >= from) ev(`${i.id}-${d}-${n}`, d, tm, `${nm}: ${fmt.qty(p.qty, i.unit)} (${fmt.nOf(k, tot)})`, i);
        });
        return;
      }
      const rule = (p.freq === 'week' ? 'FREQ=WEEKLY;BYDAY=' + p.week.map(w => DOW[w]).join(',')
        : 'FREQ=DAILY' + (p.freq === 'every' ? ';INTERVAL=' + p.every : '')) + (p.end ? ';COUNT=' + count : '');
      p.times.forEach((tm, n) => ev(`${i.id}-${pi}-${n}`, first, tm, `${nm}: ${fmt.qty(p.qty, i.unit)}`, i, rule));
    });
  }
  for (const x of extra) ev(x.id, x.date, x.time, x.title, {});
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
}
