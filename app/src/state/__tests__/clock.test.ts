import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));
vi.mock('../../services/crash', () => ({ reportError: () => {} }));

const { useTendo } = await import('../store');

const at = (iso: string) => new Date(iso);
const state = () => useTendo.getState();

/** A ready account that started on 1 Dec 2026, with one daily commitment. */
function start() {
  useTendo.setState(useTendo.getInitialState(), true);
  useTendo.setState({
    stage: 'ready', today: '2026-12-01',
    account: { name: 'Ari', username: 'ari', email: 'a@x.io', provider: 'email', ageConfirmed: true, usernameChangedOn: null, startedOn: '2026-12-01' },
  });
  state().addCommitment({
    name: 'Journal', category: 'Mind', track: 'simple', target: null, unit: null, pattern: { kind: 'daily' },
    startDate: '2026-12-01', endDate: null, timeOfDay: 'any', why: '',
  });
}

beforeEach(start);

describe('clock errors', () => {
  it('undoes a jump to the future once the clock is corrected', () => {
    state().rollover(at('2026-12-10T12:00:00'));
    state().rollover(at('2031-01-01T10:00:00'));
    expect(state().today).toBe('2031-01-01');

    state().rollover(at('2026-12-10T12:05:00'));
    expect(state().today).toBe('2026-12-10');
    expect(Object.keys(state().days).every(d => d <= '2026-12-10')).toBe(true);
    expect(state().days['2026-12-10'].closed).toBe(false);
  });

  it('keeps an honest absence: days missed while away stay closed', () => {
    state().rollover(at('2026-12-10T12:00:00'));
    state().rollover(at('2026-12-31T09:00:00')); // three weeks later, no clock trouble
    state().rollover(at('2026-12-31T09:30:00'));
    expect(state().today).toBe('2026-12-31');
    expect(state().days['2026-12-20'].closed).toBe(true);
  });

  it('never goes back further than where the app was before the jump', () => {
    state().rollover(at('2026-12-10T12:00:00'));
    state().rollover(at('2027-06-01T12:00:00'));
    state().rollover(at('2026-12-05T12:00:00')); // clock now set too far back
    expect(state().today).toBe('2026-12-10');
  });

  it('moves anything logged on the wrong day onto the real one', () => {
    state().rollover(at('2026-12-10T12:00:00'));
    state().rollover(at('2031-01-01T10:00:00'));
    const id = state().commitments[0].id;
    state().setMood('Good');
    state().setDone(id, true);

    state().rollover(at('2026-12-10T12:05:00'));
    const day = state().days['2026-12-10'];
    expect(day.mood).toBe('Good');
    expect(day.entries[id].state).toBe('done');
  });
});

describe('editing after the first record', () => {
  it('changes the target and unit but keeps the tracking type', () => {
    const id = state().addCommitment({
      name: 'Water', category: 'Body', track: 'amount', target: 2, unit: 'L', pattern: { kind: 'daily' },
      startDate: '2026-12-01', endDate: null, timeOfDay: 'any', why: '',
    });
    state().setProgress(id, 1);
    state().updateCommitment(id, {
      name: 'Water', category: 'Body', track: 'duration', target: 8, unit: 'glasses', pattern: { kind: 'daily' },
      startDate: '2026-12-01', endDate: null, timeOfDay: 'any', why: '',
    });
    const c = state().commitments.find(x => x.id === id)!;
    expect(c.track).toBe('amount');
    expect(c.target).toBe(8);
    expect(c.unit).toBe('glasses');
  });
});
