import { beforeEach, describe, expect, it, vi } from 'vitest';

// In-memory AsyncStorage, with a switch to make writes fail.
const disk = new Map<string, string>();
let failWrites = false;
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => disk.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      if (failWrites) throw new Error('disk full');
      disk.set(k, v);
    },
    removeItem: async (k: string) => void disk.delete(k),
  },
}));
vi.mock('../../services/crash', () => ({ reportError: () => {} }));

const { accountKey, parkedKey, useTendo } = await import('../store');

const draft = (name: string) => ({
  name, category: 'Mind' as const, track: 'simple' as const, target: null, unit: null, pattern: { kind: 'daily' as const },
  startDate: '', endDate: null, timeOfDay: 'any' as const, why: '',
});

/** Registers, verifies and onboards an account with one commitment and a mood for today. */
async function setUp(email: string, commitment: string) {
  const s = useTendo.getState();
  await s.startRegistration({ name: 'Someone', username: email.split('@')[0], email, provider: 'email', ageConfirmed: true });
  useTendo.getState().confirmEmail();
  useTendo.getState().completeOnboarding({ commitments: [draft(commitment)], dayEnd: 'Midnight', dayEndCustom: '00:30', threshold: 80 });
  useTendo.getState().setMood('Rough');
}

const names = () => useTendo.getState().commitments.map(c => c.name);
const moods = () => Object.values(useTendo.getState().days).map(d => d.mood).filter(Boolean);

beforeEach(() => {
  disk.clear();
  failWrites = false;
  useTendo.setState(useTendo.getInitialState(), true);
});

describe('accounts on a shared device', () => {
  it('the next person to register starts empty and never sees the previous account', async () => {
    await setUp('ari@example.com', 'Journal');
    await useTendo.getState().signOut();
    expect(useTendo.getState().stage).toBe('signedOut');
    expect(names()).toEqual([]);

    const res = await useTendo.getState().startRegistration({ name: 'Bo', username: 'bo_k', email: 'bo@example.com', provider: 'email', ageConfirmed: true });
    expect(res).toBe('new');
    expect(names()).toEqual([]);
    expect(moods()).toEqual([]);
  });

  it('signing back in restores the account, mood included', async () => {
    await setUp('ari@example.com', 'Journal');
    await useTendo.getState().signOut();
    await setUp('bo@example.com', 'Run');
    await useTendo.getState().signOut();

    await useTendo.getState().signedIn({ email: 'ari@example.com', name: 'Ari', provider: 'email' });
    expect(useTendo.getState().stage).toBe('ready');
    expect(names()).toEqual(['Journal']);
    expect(moods()).toEqual(['Rough']);
  });

  it('a mistyped email opens an empty account and loses nothing', async () => {
    await setUp('ari@example.com', 'Journal');
    await useTendo.getState().signOut();

    await useTendo.getState().signedIn({ email: 'ari@exmaple.com', name: 'Ari', provider: 'email' });
    expect(names()).toEqual([]);
    await useTendo.getState().signOut();

    await useTendo.getState().signedIn({ email: '  ARI@example.com ', name: 'Ari', provider: 'email' });
    expect(names()).toEqual(['Journal']);
  });

  it('parks data an earlier build left signed out before anyone else signs in', async () => {
    await setUp('ari@example.com', 'Journal');
    // Earlier builds signed out by flipping the stage and keeping everything in the store.
    useTendo.setState({ stage: 'signedOut' });

    await useTendo.getState().signedIn({ email: 'bo@example.com', name: 'Bo', provider: 'email' });
    expect(names()).toEqual([]);
    expect(disk.has(parkedKey(accountKey({ email: 'ari@example.com', provider: 'email' })))).toBe(true);
  });

  it('registering an account this device already holds restores it instead of starting over', async () => {
    await setUp('ari@example.com', 'Journal');
    await useTendo.getState().signOut();

    const res = await useTendo.getState().startRegistration({ name: 'Ari', username: 'ari', email: 'ari@example.com', provider: 'email', ageConfirmed: true });
    expect(res).toBe('existing');
    expect(names()).toEqual(['Journal']);
  });

  it('a failed save stops the sign-out and changes nothing', async () => {
    await setUp('ari@example.com', 'Journal');
    failWrites = true;
    await expect(useTendo.getState().signOut()).rejects.toThrow('disk full');
    expect(useTendo.getState().stage).toBe('ready');
    expect(names()).toEqual(['Journal']);
  });

  it('deleting an account removes its saved copy too', async () => {
    await setUp('ari@example.com', 'Journal');
    await useTendo.getState().signOut();
    await useTendo.getState().signedIn({ email: 'ari@example.com', name: 'Ari', provider: 'email' });

    await useTendo.getState().deleteAccount();
    expect(disk.has(parkedKey(accountKey({ email: 'ari@example.com', provider: 'email' })))).toBe(false);
    await useTendo.getState().signedIn({ email: 'ari@example.com', name: 'Ari', provider: 'email' });
    expect(names()).toEqual([]);
  });

  it('an account without any data yet is discarded, not parked', async () => {
    await useTendo.getState().startRegistration({ name: 'Ari', username: 'ari', email: 'ari@example.com', provider: 'email', ageConfirmed: true });
    await useTendo.getState().signOut();
    expect([...disk.keys()].filter(k => k.includes(':account:'))).toEqual([]);
  });
});

describe('stay signed in', () => {
  it('signs out on the next launch when unticked, keeping the data for later', async () => {
    await setUp('ari@example.com', 'Journal');
    await useTendo.getState().signOut();
    await useTendo.getState().signedIn({ email: 'ari@example.com', name: 'Ari', provider: 'email', staySignedIn: false });
    expect(useTendo.getState().stage).toBe('ready');

    await useTendo.getState().onLaunch();
    expect(useTendo.getState().stage).toBe('signedOut');
    await useTendo.getState().signedIn({ email: 'ari@example.com', name: 'Ari', provider: 'email' });
    expect(names()).toEqual(['Journal']);
  });

  it('leaves accounts saved by earlier builds signed in', async () => {
    await setUp('ari@example.com', 'Journal'); // no staySignedIn field, as older saves
    await useTendo.getState().onLaunch();
    expect(useTendo.getState().stage).toBe('ready');
  });
});
