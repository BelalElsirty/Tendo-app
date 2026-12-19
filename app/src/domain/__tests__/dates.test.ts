import { describe, expect, it } from 'vitest';
import { addDays, calendarDate, daysBetween, isValidCustomDayEnd, longLabel, tendoDate, weekday, weekStart } from '../dates';

// These run in CI under several host timezones (npm run test:tz). Nothing here may depend on the
// timezone of the machine running it: a phone in Auckland and a server in UTC must agree.

describe('date keys are pure calendar values', () => {
  it('adds days across month, year and leap-day boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('crosses daylight-saving changes without drifting', () => {
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09'); // US spring forward on the 8th
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26'); // EU fall back on the 25th
    expect(daysBetween('2026-01-01', '2026-12-31')).toBe(364);
  });

  it('keeps every calendar day, even where a country skipped one', () => {
    // Samoa skipped 30 December 2011. Local-time arithmetic there jumped from the 29th to the 31st.
    expect(addDays('2011-12-29', 1)).toBe('2011-12-30');
  });

  it('knows the weekday of a date anywhere', () => {
    expect(weekday('2026-12-18')).toBe(4); // Friday, Monday = 0
    expect(weekStart('2026-12-18')).toBe('2026-12-14');
    expect(longLabel('2026-12-18')).toBe('Friday, 18 December');
  });
});

describe('the Tendo day for a moment, in a given timezone', () => {
  const instant = new Date('2026-03-08T10:30:00Z');

  it('reads the calendar date in the user\'s timezone, not the host\'s', () => {
    expect(calendarDate(instant, 'Pacific/Auckland')).toBe('2026-03-08'); // 23:30 local
    expect(calendarDate(instant, 'America/Los_Angeles')).toBe('2026-03-08'); // 03:30 local
    expect(calendarDate(new Date('2026-03-08T11:30:00Z'), 'Pacific/Auckland')).toBe('2026-03-09'); // 00:30
  });

  it('applies the day end on the wall clock', () => {
    // 23:30 in Auckland with an 11 PM day end: the day has already rolled over.
    expect(tendoDate(instant, -60, 'Pacific/Auckland')).toBe('2026-03-09');
    // 03:30 in Los Angeles on the morning clocks sprang forward, day end 3 AM: the new day has begun.
    // Subtracting 3 hours from the instant instead would land on 23:30 PST and wrongly say the 7th.
    expect(tendoDate(instant, 180, 'America/Los_Angeles')).toBe('2026-03-08');
    expect(tendoDate(new Date('2026-03-08T10:30:00Z'), 240, 'America/Los_Angeles')).toBe('2026-03-07'); // 4 AM end
  });
});

describe('custom day end', () => {
  it('accepts night times only', () => {
    for (const ok of ['21:00', '23:59', '00:30', '05:59']) expect(isValidCustomDayEnd(ok), ok).toBe(true);
    for (const bad of ['06:00', '12:00', '13:00', '20:59', '24:00', '9:00', 'ab:cd']) expect(isValidCustomDayEnd(bad), bad).toBe(false);
  });
});
