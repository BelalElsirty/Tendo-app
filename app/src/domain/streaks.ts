import { addDays, weekStart } from './dates';
import { isActiveOn, isScheduledOn, isWeekly, weeklyTarget } from './schedule';
import { entryOf, weeklyCount } from './score';
import type { Commitment, DateKey, DayRecord } from './types';

const LOOKBACK = 400;

type Verdict = 'kept' | 'missed' | 'neutral';

/**
 * How one day counts toward a commitment's streak. A closed day reads its frozen summary, so pausing,
 * resuming or editing a commitment later never rewrites its past: a commitment that wasn't scored that
 * day (paused, not scheduled, skipped, optional) is neutral. Today, still open, reads live state.
 */
function verdict(c: Commitment, rec: DayRecord | undefined, d: DateKey): Verdict {
  const s = rec?.closed ? rec.summary : null;
  if (s) {
    if (s.status === 'recovery') return 'neutral';
    const item = s.items.find(x => x.id === c.id);
    if (!item) return 'neutral';
    return item.outcome === 'completed' ? 'kept' : 'missed';
  }
  if (!isActiveOn(c, d) || !isScheduledOn(c, d) || isWeekly(c, d) || rec?.recovery) return 'neutral';
  const e = entryOf(rec, c.id);
  if (e.state === 'skipped' || e.optional) return 'neutral';
  return e.state === 'done' || (c.target != null && e.progress >= c.target) ? 'kept' : 'missed';
}

/**
 * Consecutive scheduled occurrences kept. Skip, optional and pauses preserve without incrementing;
 * today only counts once it is done, and an unfinished today never breaks the run (PRD §16).
 */
export function commitmentStreak(c: Commitment, days: Record<DateKey, DayRecord>, today: DateKey): number {
  if (isWeekly(c, today)) return weeklyStreak(c, days, today);
  let streak = 0;
  for (let i = 0; i < LOOKBACK; i++) {
    const d = addDays(today, -i);
    if (d < c.createdOn) break;
    const v = verdict(c, days[d], d);
    if (v === 'kept') streak++;
    else if (v === 'missed' && d !== today) break;
  }
  return streak;
}

/**
 * Was the commitment on the board at any point in this stretch of closed days? `null` when the days
 * were closed by an earlier build that didn't record it, so the caller keeps the old behaviour.
 */
function onBoard(c: Commitment, days: Record<DateKey, DayRecord>, from: DateKey, to: DateKey): boolean | null {
  let known = false;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const planned = days[d]?.summary?.planned;
    if (!planned) continue;
    known = true;
    if (planned.includes(c.id)) return true;
  }
  return known ? false : null;
}

/** Weekly-target streaks count successful weeks; the current week counts once met, a paused week holds. */
function weeklyStreak(c: Commitment, days: Record<DateKey, DayRecord>, today: DateKey): number {
  let streak = 0;
  let wk = weekStart(today);
  for (let i = 0; i < 60; i++) {
    const end = i === 0 ? today : addDays(wk, 6);
    if (end < c.createdOn) break;
    const met = weeklyCount(c, days, end) >= weeklyTarget(c, end);
    if (met) streak++;
    else if (i > 0 && onBoard(c, days, wk, end) !== false) break;
    wk = addDays(wk, -7);
  }
  return streak;
}

export function bestCommitmentStreak(c: Commitment, days: Record<DateKey, DayRecord>, today: DateKey): number {
  let best = 0;
  let run = 0;
  for (let d = c.createdOn; d <= today; d = addDays(d, 1)) {
    const v = verdict(c, days[d], d);
    if (v === 'kept') { run++; best = Math.max(best, run); } else if (v === 'missed' && d !== today) run = 0;
  }
  return Math.max(best, commitmentStreak(c, days, today));
}

/**
 * Personal streak: closed days at or above the success threshold. Recovery, travel and
 * empty days preserve it without incrementing; a scored day below threshold resets.
 */
export function personalStreak(days: Record<DateKey, DayRecord>, today: DateKey): { current: number; best: number } {
  const keys = Object.keys(days).filter(k => k < today && days[k].closed).sort();
  let run = 0;
  let best = 0;
  for (const k of keys) {
    const s = days[k].summary;
    if (!s || s.status !== 'scored') continue;
    if (s.success) { run++; best = Math.max(best, run); } else run = 0;
  }
  return { current: run, best };
}

/** Share of scheduled occurrences kept over the last `n` days (null when none). */
export function keptRate(c: Commitment, days: Record<DateKey, DayRecord>, today: DateKey, n: number): number | null {
  let occ = 0;
  let kept = 0;
  for (let i = 1; i <= n; i++) {
    const d = addDays(today, -i);
    if (d < c.createdOn) break;
    const item = days[d]?.summary?.items.find(x => x.id === c.id);
    if (!item) continue;
    occ++;
    if (item.outcome === 'completed') kept++;
  }
  return occ ? kept / occ : null;
}

export type DotState = 'kept' | 'missed' | 'skipped' | 'off' | 'today' | 'none';

/** Last 14 days for the detail grid, oldest first. */
export function recentDots(c: Commitment, days: Record<DateKey, DayRecord>, today: DateKey, n = 14): { date: DateKey; state: DotState }[] {
  const out: { date: DateKey; state: DotState }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = addDays(today, -i);
    const rec = days[d];
    const e = entryOf(rec, c.id);
    let state: DotState = 'none';
    const closed = rec?.closed ? rec.summary : null;
    if (d < c.createdOn) state = 'none';
    else if (d === today) state = e.state === 'done' ? 'kept' : e.state === 'skipped' ? 'skipped' : 'today';
    else if (closed) {
      // Frozen record: what counted that day, whatever the commitment's state is now.
      const item = closed.items.find(x => x.id === c.id);
      state = item ? (item.outcome === 'completed' ? 'kept' : 'missed') : closed.skippedIds.includes(c.id) ? 'skipped' : 'off';
    } else state = e.state === 'skipped' ? 'skipped' : e.state === 'done' ? 'kept' : 'off';
    out.push({ date: d, state });
  }
  return out;
}
