// Twitch stream schedule from its public iCal feed: parse + expand weekly recurrences (what Twitch emits: RRULE WEEKLY/BYDAY, EXDATE for cancelled streams).
export const scheduleUrl = broadcasterId => `https://api.twitch.tv/helix/schedule/icalendar?broadcaster_id=${broadcasterId}`;

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const DAY = 86_400_000;

function tzOffset(ms, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
    .formatToParts(ms).map(x => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms;
}
export function zonedToEpoch({ y, m, d, h = 0, mi = 0, s = 0 }, tz) {
  const wall = Date.UTC(y, m - 1, d, h, mi, s);
  if (!tz || tz === 'UTC') return wall;
  let ms = wall - tzOffset(wall, tz);
  ms = wall - tzOffset(ms, tz); // second pass lands right across DST changes
  return ms;
}

// "TZID=/Europe/Berlin:20261205T190000" or ":20261224T150000Z" -> { local, tz }
function parseStamp(params, value) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const local = { y: +m[1], m: +m[2], d: +m[3], h: +(m[4] ?? 0), mi: +(m[5] ?? 0), s: +(m[6] ?? 0) };
  const tz = m[7] ? 'UTC' : (/TZID=\/?([^;:]+)/.exec(params)?.[1] ?? 'UTC');
  return { local, tz };
}

export function parseIcs(text) {
  const lines = text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const events = [];
  let ev = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { ev = { exdates: [] }; continue; }
    if (line === 'END:VEVENT') {
      if (ev?.dtstart) {
        const start = zonedToEpoch(ev.dtstart.local, ev.dtstart.tz);
        const end = ev.dtend ? zonedToEpoch(ev.dtend.local, ev.dtend.tz) : start + 3600_000;
        events.push({ uid: ev.uid ?? String(start), title: ev.title ?? '', local: ev.dtstart.local, tz: ev.dtstart.tz, start, durationMs: end - start, rrule: ev.rrule ?? null, exdates: new Set(ev.exdates) });
      }
      ev = null;
      continue;
    }
    if (!ev) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const [name, ...rest] = line.slice(0, i).split(';');
    const params = rest.join(';'), value = line.slice(i + 1);
    if (name === 'UID') ev.uid = value;
    else if (name === 'SUMMARY') ev.title = value.replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ');
    else if (name === 'DTSTART') ev.dtstart = parseStamp(params, value);
    else if (name === 'DTEND') ev.dtend = parseStamp(params, value);
    else if (name === 'EXDATE') for (const v of value.split(',')) { const s = parseStamp(params, v); if (s) ev.exdates.push(zonedToEpoch(s.local, s.tz)); }
    else if (name === 'RRULE') {
      const r = Object.fromEntries(value.split(';').map(kv => kv.split('=')));
      const until = r.UNTIL ? parseStamp('', r.UNTIL) : null;
      ev.rrule = { freq: r.FREQ, interval: Number(r.INTERVAL) || 1, byday: r.BYDAY ? r.BYDAY.split(',').map(d => d.slice(-2)) : null, until: until ? zonedToEpoch(until.local, until.tz) : Infinity };
    }
  }
  return events;
}

// every occurrence that overlaps [from, to), sorted by start
export function occurrences(events, from, to) {
  const out = [];
  const push = (ev, start) => {
    if (ev.exdates.has(start) || start + ev.durationMs <= from || start >= to) return;
    out.push({ uid: ev.uid, title: ev.title, start, end: start + ev.durationMs, key: `${ev.uid}@${new Date(start).toISOString()}` });
  };
  for (const ev of events) {
    if (!ev.rrule) { push(ev, ev.start); continue; }
    if (ev.rrule.freq !== 'WEEKLY') continue; // Twitch only emits weekly series
    const { y, m, d, h, mi, s } = ev.local;
    const first = Date.UTC(y, m - 1, d); // calendar days, independent of the zone
    const byday = ev.rrule.byday ?? [DAYS[new Date(first).getUTCDay()]];
    const weekStart = first - new Date(first).getUTCDay() * DAY;
    for (let day = Math.max(first, from - ev.durationMs - 2 * DAY); day < to + DAY; day += DAY) {
      const dt = new Date(day);
      if (!byday.includes(DAYS[dt.getUTCDay()])) continue;
      if (Math.floor((day - weekStart) / (7 * DAY)) % ev.rrule.interval) continue;
      const start = zonedToEpoch({ y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate(), h, mi, s }, ev.tz);
      if (start > ev.rrule.until) break;
      push(ev, start);
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

// what the site lists: a stream that is running now plus everything starting in the next 7 days
export function upcoming(icsText, now, days = 7) {
  if (!icsText) return [];
  return occurrences(parseIcs(icsText), now, now + days * DAY).filter(o => o.start < now + days * DAY);
}
