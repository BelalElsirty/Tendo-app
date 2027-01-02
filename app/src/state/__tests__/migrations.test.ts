import { describe, expect, it } from 'vitest';
import { mergePersisted, migrate, STORE_VERSION, steps, upgradeIdsToUuid, upgradeTheme, type MigrationStep } from '../migrations';

describe('store migrations', () => {
  it('has a step for every version after the first', () => {
    for (let v = 2; v <= STORE_VERSION; v++) expect(steps[v], `step ${v}`).toBeTypeOf('function');
  });

  it('runs steps in order from the saved version', () => {
    const table: Record<number, MigrationStep> = {
      2: s => ({ ...s, trail: [...(s.trail as number[]), 2] }),
      3: s => ({ ...s, trail: [...(s.trail as number[]), 3] }),
    };
    expect(migrate({ trail: [1] }, 1, 3, table)).toEqual({ trail: [1, 2, 3] });
    expect(migrate({ trail: [2] }, 2, 3, table)).toEqual({ trail: [2, 3] });
  });

  it('passes data from a newer build through untouched', () => {
    const saved = { commitments: [{ id: 'a' }], future: true };
    expect(migrate(saved, 5, 3, {})).toBe(saved);
  });

  it('fails loudly when a step is missing instead of dropping data', () => {
    expect(() => migrate({}, 1, 3, { 2: s => s })).toThrow('version 3');
  });

  it('treats unreadable saved data as empty', () => {
    expect(migrate(null, 0, 0, {})).toEqual({});
  });
});

describe('merging saved data into fresh state', () => {
  const current = { stage: 'signedOut', commitments: [] as string[], settings: { theme: 'warm', tone: 'Balanced', added: 'default' } };

  it('lets saved values win', () => {
    const merged = mergePersisted({ stage: 'ready', commitments: ['a'] }, current);
    expect(merged.stage).toBe('ready');
    expect(merged.commitments).toEqual(['a']);
  });

  it('fills settings added since the data was saved', () => {
    const merged = mergePersisted({ settings: { theme: 'black', tone: 'Direct' } }, current);
    expect(merged.settings).toEqual({ theme: 'black', tone: 'Direct', added: 'default' });
  });

  it('keeps fresh state when nothing was saved', () => {
    expect(mergePersisted(undefined, current)).toEqual(current);
  });
});

describe('v3: two themes become three, plus pure black', () => {
  it('moves both old themes to teal and keeps a black background', () => {
    expect(migrate({ settings: { theme: 'warm', tone: 'Gentle' } }, 2).settings).toEqual({ theme: 'teal', pureBlack: false, tone: 'Gentle' });
    expect(migrate({ settings: { theme: 'black', tone: 'Gentle' } }, 2).settings).toEqual({ theme: 'teal', pureBlack: true, tone: 'Gentle' });
  });

  it('leaves new themes and missing settings alone', () => {
    const indigo = { settings: { theme: 'indigo', pureBlack: true } };
    expect(upgradeTheme(indigo)).toBe(indigo);
    expect(upgradeTheme({})).toEqual({});
  });
});

describe('v2: commitment ids become UUIDs', () => {
  // A version-1 snapshot as earlier builds saved it.
  const v1 = {
    stage: 'ready',
    commitments: [{ id: 'lz3k9a8f2x', name: 'Journal' }, { id: 'lz3k9b01qq', name: 'Run' }],
    days: {
      '2026-12-17': {
        entries: { lz3k9a8f2x: { state: 'done' }, lz3k9b01qq: { state: 'skipped' } },
        priorityId: 'lz3k9a8f2x',
        summary: { items: [{ id: 'lz3k9a8f2x', outcome: 'completed' }], skippedIds: ['lz3k9b01qq'] },
      },
      '2026-12-18': { entries: {}, priorityId: null, summary: null },
    },
  };
  let n = 0;
  const makeId = () => '00000000-0000-4000-8000-' + String(++n).padStart(12, '0');

  it('moves every reference with its commitment', () => {
    n = 0;
    const out = upgradeIdsToUuid(v1, makeId) as typeof v1;
    const [journal, run] = out.commitments.map(c => c.id);
    expect(journal).toBe('00000000-0000-4000-8000-000000000001');
    const day = out.days['2026-12-17'];
    expect(Object.keys(day.entries)).toEqual([journal, run]);
    expect(day.priorityId).toBe(journal);
    expect(day.summary!.items[0].id).toBe(journal);
    expect(day.summary!.skippedIds).toEqual([run]);
    expect(out.days['2026-12-18'].priorityId).toBeNull();
  });

  it('is safe to run twice', () => {
    n = 0;
    const once = upgradeIdsToUuid(v1, makeId);
    expect(upgradeIdsToUuid(once, makeId)).toEqual(once);
  });

  it('runs as part of migrate from version 1', () => {
    const out = migrate(v1, 1) as typeof v1;
    expect(out.commitments[0].id).toMatch(/^[0-9a-f-]{36}$/);
  });
});
