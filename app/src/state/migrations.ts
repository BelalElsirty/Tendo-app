// Persisted-state versioning. Pure so it can be unit-tested without AsyncStorage.
//
// When the shape of persisted data changes:
//   1. bump STORE_VERSION,
//   2. add a step keyed by the new version that upgrades the previous version's data,
//   3. add a test that feeds a snapshot of the previous version through `migrate`.
// Steps never delete user data they don't understand; they only reshape it.

import { newId } from '../services/ids';

/** Persisted data as read from storage: shape unknown until migrated. */
export type Persisted = Record<string, unknown>;

export type MigrationStep = (state: Persisted) => Persisted;

export const STORE_VERSION = 3;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);

/**
 * v2: commitment ids become UUIDs to match the database. Every reference moves with its commitment:
 * day entries (keyed by id), the day's priority, and closed-day snapshots. Ids that are already UUIDs
 * keep their value, so running the step twice changes nothing. Anything unrecognised is left as is.
 */
export function upgradeIdsToUuid(state: Persisted, makeId: () => string): Persisted {
  const map = new Map<string, string>();
  const idFor = (old: unknown) => (typeof old === 'string' ? map.get(old) ?? old : old);
  const commitments = Array.isArray(state.commitments) ? state.commitments.map(c => {
    if (!isObj(c) || typeof c.id !== 'string') return c;
    const id = UUID.test(c.id) ? c.id : makeId();
    map.set(c.id, id);
    return { ...c, id };
  }) : state.commitments;
  if (!map.size || !isObj(state.days)) return { ...state, commitments };

  const days: Obj = {};
  for (const [date, d] of Object.entries(state.days)) {
    if (!isObj(d)) { days[date] = d; continue; }
    const entries = isObj(d.entries) ? Object.fromEntries(Object.entries(d.entries).map(([k, v]) => [idFor(k) as string, v])) : d.entries;
    const s = d.summary;
    const summary = isObj(s) ? {
      ...s,
      items: Array.isArray(s.items) ? s.items.map(i => (isObj(i) ? { ...i, id: idFor(i.id) } : i)) : s.items,
      skippedIds: Array.isArray(s.skippedIds) ? s.skippedIds.map(idFor) : s.skippedIds,
    } : s;
    days[date] = { ...d, entries, priorityId: idFor(d.priorityId), summary };
  }
  return { ...state, commitments, days };
}

/**
 * v3: the two themes, Warm dark and Pure black, became three colour themes plus a pure black option.
 * Both old themes map to the new default; someone on Pure black keeps their black background.
 */
export function upgradeTheme(state: Persisted): Persisted {
  const s = state.settings;
  if (!isObj(s) || (s.theme !== 'warm' && s.theme !== 'black')) return state;
  return { ...state, settings: { ...s, theme: 'teal', pureBlack: s.theme === 'black' } };
}

/** Step N upgrades data saved at version N − 1 to version N. */
export const steps: Record<number, MigrationStep> = {
  2: s => upgradeIdsToUuid(s, newId),
  3: upgradeTheme,
};

/**
 * Brings data saved at `from` up to `to`, one step at a time. Data from a newer build
 * (a downgrade) is passed through unchanged rather than guessed at.
 */
export function migrate(state: unknown, from: number, to = STORE_VERSION, table = steps): Persisted {
  let s = (state && typeof state === 'object' ? state : {}) as Persisted;
  if (from >= to) return s;
  for (let v = from + 1; v <= to; v++) {
    const step = table[v];
    if (!step) throw new Error(`No store migration to version ${v}`);
    s = step(s);
  }
  return s;
}

/**
 * Combines migrated data with the store's fresh state. Settings merge key by key so a setting
 * added in a later build gets its default instead of `undefined`.
 */
export function mergePersisted<S extends { settings: object }>(persisted: unknown, current: S): S {
  const p = (persisted && typeof persisted === 'object' ? persisted : {}) as Partial<S>;
  return {
    ...current,
    ...p,
    settings: { ...current.settings, ...(p.settings && typeof p.settings === 'object' ? p.settings : {}) },
  };
}
