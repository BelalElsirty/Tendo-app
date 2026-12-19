import { describe, expect, it, vi } from 'vitest';

// Saved data from a version this build has no migration step for, so loading it fails.
const disk = new Map<string, string>([['tendo-v1', JSON.stringify({ state: { stage: 'ready', secret: 'keep me' }, version: -1 })]]);
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => disk.get(k) ?? null,
    setItem: async (k: string, v: string) => void disk.set(k, v),
    removeItem: async (k: string) => void disk.delete(k),
  },
}));
vi.mock('../../services/crash', () => ({ reportError: () => {} }));

describe('saved data that cannot be loaded', () => {
  it('can start fresh while keeping the original as a backup', async () => {
    const { hasFailedLoad, startFreshAfterFailedLoad, useTendo } = await import('../store');
    await vi.waitFor(() => expect(hasFailedLoad()).toBe(true));
    expect(useTendo.persist.hasHydrated()).toBe(false);

    await startFreshAfterFailedLoad();
    expect(JSON.parse(disk.get('tendo-v1.backup-v-1')!)).toMatchObject({ secret: 'keep me' });
    expect(useTendo.persist.hasHydrated()).toBe(true);
    expect(useTendo.getState().stage).toBe('signedOut');
    expect(hasFailedLoad()).toBe(false);
  });
});
