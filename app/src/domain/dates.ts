import type { DateKey, DayEnd, Weekday } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

// Two kinds of time live here, and they never mix:
//  * DateKeys ('YYYY-MM-DD') are calendar values. Their arithmetic runs on UTC midnights, so it gives
//    the same answer on any machine in any timezone: a phone and a server always agree.
//  * Moments (Date) become DateKeys only through calendarDate / tendoDate, which read the wall clock
//    in an explicit IANA timezone, or the device's own when none is given.

const DAY_MS = 86_400_000;

function parse(key: DateKey): [number, number, number] {
  const [y, m, d] = key.split('-').map(Number);
  return [y, m, d];
}

const utcOf = (key: DateKey) => {
  const [y, m, d] = parse(key);
  return Date.UTC(y, m - 1, d);
};

const keyOfUtc = (ms: number): DateKey => {
  const d = new Date(ms);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
};

/** The device's local calendar date for a Date, e.g. from a native date picker. */
export function toKey(d: Date): DateKey {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

/** A local-noon Date for a DateKey, for handing to native date pickers. Not for arithmetic. */
export function pickerDate(key: DateKey): Date {
  const [y, m, d] = parse(key);
  return new Date(y, m - 1, d, 12);
}

export function addDays(key: DateKey, n: number): DateKey {
  return keyOfUtc(utcOf(key) + n * DAY_MS);
}

export function daysBetween(from: DateKey, to: DateKey): number {
  return Math.round((utcOf(to) - utcOf(from)) / DAY_MS);
}

export function weekday(key: DateKey): Weekday {
  return ((new Date(utcOf(key)).getUTCDay() + 6) % 7) as Weekday;
}

/** Monday of the week containing `key`. */
export function weekStart(key: DateKey): DateKey {
  return addDays(key, -weekday(key));
}

/**
 * Minutes after midnight at which the Tendo day closes. Negative values close the day
 * before midnight (11:00 PM = -60). Custom times before noon are read as after midnight.
 */
export function dayEndOffset(dayEnd: DayEnd, custom: string): number {
  switch (dayEnd) {
    case '11:00 PM': return -60;
    case 'Midnight': return 0;
    case '1:00 AM': return 60;
    case '2:00 AM': return 120;
    case '3:00 AM': return 180;
    case 'Custom': {
      const [h, m] = custom.split(':').map(Number);
      const mins = (h || 0) * 60 + (m || 0);
      return h < 12 ? mins : mins - 1440;
    }
  }
}

interface WallClock { y: number; m: number; d: number; h: number; min: number }

const formatters = new Map<string, Intl.DateTimeFormat>();

/** What a wall clock shows at `at`: in `timeZone` (IANA name) if given, otherwise on this device. */
function wallClock(at: Date, timeZone?: string): WallClock {
  if (!timeZone) return { y: at.getFullYear(), m: at.getMonth() + 1, d: at.getDate(), h: at.getHours(), min: at.getMinutes() };
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
    });
    formatters.set(timeZone, f);
  }
  const p: Record<string, number> = {};
  for (const part of f.formatToParts(at)) if (part.type !== 'literal') p[part.type] = Number(part.value);
  return { y: p.year, m: p.month, d: p.day, h: p.hour % 24, min: p.minute };
}

/** The calendar date at `at`, in `timeZone` or on this device. */
export function calendarDate(at: Date, timeZone?: string): DateKey {
  const w = wallClock(at, timeZone);
  return w.y + '-' + pad(w.m) + '-' + pad(w.d);
}

/**
 * A custom day end must fall in the night, 21:00–05:59. Outside it the "day end" would close the day
 * in the afternoon (13:00 reads as 1 PM, -660 minutes). Product decision: the PRD gives no range.
 */
export function isValidCustomDayEnd(hm: string): boolean {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hm)) return false;
  const h = Number(hm.slice(0, 2));
  return h >= 21 || h < 6;
}

/**
 * The Tendo day `now` belongs to, given the user's day-end boundary. The offset comes off the wall
 * clock, not the instant: "my day ends at 3 AM" means 3 AM on the clock, even on the night the clocks
 * change. Mirrors private.tendo_today() in the database. Omit `timeZone` on the device.
 */
export function tendoDate(now: Date, offsetMinutes: number, timeZone?: string): DateKey {
  const w = wallClock(now, timeZone);
  return keyOfUtc(Date.UTC(w.y, w.m - 1, w.d, w.h, w.min) - offsetMinutes * 60_000);
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** `Tuesday, 18 March` */
export function longLabel(key: DateKey): string {
  const [, m, d] = parse(key);
  return DAYS[weekday(key)] + ', ' + d + ' ' + MONTHS[m - 1];
}

/** `18 Mar` */
export function shortLabel(key: DateKey): string {
  const [, m, d] = parse(key);
  return d + ' ' + MONTHS[m - 1].slice(0, 3);
}

export function weekdayName(key: DateKey): string {
  return DAYS[weekday(key)];
}

/** `19:00` → `7:00 PM` */
export function formatClock(hm: string): string {
  const [hs, ms] = hm.split(':');
  const h = Number(hs);
  return (h % 12 || 12) + ':' + ms + ' ' + (h >= 12 ? 'PM' : 'AM');
}
