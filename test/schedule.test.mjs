import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseIcs, occurrences, zonedToEpoch } from '../src/sources/schedule.mjs';

const ICS = `BEGIN:VCALENDAR
PRODID:-//twitch.tv//StreamSchedule//1.0
BEGIN:VEVENT
UID:sat
DTSTART;TZID=/Europe/Berlin:20261205T190000
DTEND;TZID=/Europe/Berlin:20261205T220000
SUMMARY:Streaming MINECRAFT on MY SMP || !discord
  !gamble
RRULE:FREQ=WEEKLY;BYDAY=SA
EXDATE;TZID=/Europe/Berlin:20261219T190000
END:VEVENT
BEGIN:VEVENT
UID:tue
DTSTART;TZID=/Europe/Berlin:20261208T190000
DTEND;TZID=/Europe/Berlin:20261208T220000
SUMMARY:HYADES SMP
RRULE:FREQ=WEEKLY;BYDAY=TU
END:VEVENT
BEGIN:VEVENT
UID:once
DTSTART:20261224T150000Z
DTEND:20261224T160000Z
SUMMARY:Christmas special
END:VEVENT
END:VCALENDAR`;

const at = s => new Date(s).getTime();

test('zonedToEpoch handles winter and summer time in Berlin', () => {
  assert.equal(zonedToEpoch({ y: 2026, m: 12, d: 5, h: 19, mi: 0 }, 'Europe/Berlin'), at('2026-12-05T18:00:00Z'));
  assert.equal(zonedToEpoch({ y: 2026, m: 7, d: 4, h: 19, mi: 0 }, 'Europe/Berlin'), at('2026-07-04T17:00:00Z'));
});

test('parseIcs unfolds lines and reads recurrence', () => {
  const ev = parseIcs(ICS);
  assert.equal(ev.length, 3);
  assert.equal(ev[0].title, 'Streaming MINECRAFT on MY SMP || !discord !gamble');
  assert.deepEqual(ev[0].rrule.byday, ['SA']);
  assert.equal(ev[0].tz, 'Europe/Berlin');
  assert.equal(ev[0].durationMs, 3 * 3600_000);
});

test('occurrences expands weekly events, skips EXDATE, keeps one-off events', () => {
  const occ = occurrences(parseIcs(ICS), at('2026-12-05T00:00:00Z'), at('2026-12-27T00:00:00Z'));
  assert.deepEqual(occ.map(o => [o.uid, new Date(o.start).toISOString()]), [
    ['sat', '2026-12-05T18:00:00.000Z'],
    ['tue', '2026-12-08T18:00:00.000Z'],
    ['sat', '2026-12-12T18:00:00.000Z'],
    ['tue', '2026-12-15T18:00:00.000Z'],
    // 19.12. cancelled
    ['tue', '2026-12-22T18:00:00.000Z'],
    ['once', '2026-12-24T15:00:00.000Z'],
    ['sat', '2026-12-26T18:00:00.000Z'],
  ]);
  assert.equal(occ[0].end - occ[0].start, 3 * 3600_000);
  assert.equal(occ[0].key, 'sat@2026-12-05T18:00:00.000Z');
});

test('occurrences includes a stream that is already running', () => {
  const occ = occurrences(parseIcs(ICS), at('2026-12-05T19:30:00Z'), at('2026-12-06T00:00:00Z'));
  assert.equal(occ.length, 1);
  assert.equal(occ[0].uid, 'sat');
});

test('weekly events respect INTERVAL and UNTIL', () => {
  const ev = parseIcs(`BEGIN:VEVENT
UID:x
DTSTART;TZID=Europe/Berlin:20261201T200000
DTEND;TZID=Europe/Berlin:20261201T210000
SUMMARY:x
RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=TU;UNTIL=20261230T000000Z
END:VEVENT`);
  const occ = occurrences(ev, at('2026-11-01T00:00:00Z'), at('2027-02-01T00:00:00Z'));
  assert.deepEqual(occ.map(o => new Date(o.start).toISOString().slice(0, 10)), ['2026-12-01', '2026-12-15', '2026-12-29']);
});

test('upcoming: only streams starting within the next 7 days, plus one that is running', async () => {
  const { upcoming } = await import('../src/sources/schedule.mjs');
  const { readFileSync } = await import('node:fs');
  const ics = readFileSync(new URL('./fixtures/twitch-schedule.ics', import.meta.url), 'utf8');
  const now = Date.parse('2026-12-13T12:00:00Z'); // Sunday; Tue, Thu, Sat follow
  const list = upcoming(ics, now);
  assert.deepEqual(list.map(s => new Date(s.start).toISOString()), [
    '2026-12-15T18:00:00.000Z', '2026-12-17T15:00:00.000Z', '2026-12-19T18:00:00.000Z',
  ]);
  const during = upcoming(ics, Date.parse('2026-12-15T19:00:00Z'));
  assert.equal(new Date(during[0].start).toISOString(), '2026-12-15T18:00:00.000Z');
  assert.equal(during.length, 4); // running Tue + Thu, Sat, next Tue (starts within 7 days)
  assert.deepEqual(upcoming('', now), []);
});
