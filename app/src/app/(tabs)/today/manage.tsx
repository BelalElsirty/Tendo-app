import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { shortLabel } from '../../../domain/dates';
import { currentSchedule, patternLabel } from '../../../domain/schedule';
import { CATEGORIES, type Category, type Commitment } from '../../../domain/types';
import { useTendo } from '../../../state/store';
import { GUTTER } from '../../../theme/tokens';
import { usePalette } from '../../../theme/useTheme';
import { CommitmentSheets, useCommitmentSheets } from '../../../ui/CommitmentSheets';
import { BackLink, Chip, ChipRow, Display, Field, Heading, Muted, Screen, Surface, T } from '../../../ui/kit';

const STATUSES = ['Active', 'Paused', 'Archived'] as const;
type StatusFilter = (typeof STATUSES)[number];

export default function Manage() {
  const commitments = useTendo(s => s.commitments);
  const sheets = useCommitmentSheets();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('Active');
  const [cat, setCat] = useState<Category | 'All'>('All');

  const q = query.trim().toLowerCase();
  const rows = commitments
    .filter(c => c.lifecycle === status.toLowerCase())
    .filter(c => cat === 'All' || c.category === cat)
    .filter(c => !q || c.name.toLowerCase().includes(q))
    .sort((a, b) => a.order - b.order);

  return (
    <Screen>
      <BackLink label="Today" onPress={() => router.back()} />
      <Display style={{ marginTop: 20 }}>Commitments</Display>
      <Field value={query} onChangeText={setQuery} placeholder="Search commitments" accessibilityLabel="Search commitments" style={{ marginTop: 18 }} />
      <ChipRow style={{ marginTop: 14 }}>
        {STATUSES.map(s => <Chip key={s} label={s} compact active={status === s} onPress={() => setStatus(s)} />)}
      </ChipRow>
      <ChipRow style={{ marginTop: 14 }}>
        {(['All', ...CATEGORIES] as const).map(c => <Chip key={c} label={c} compact active={cat === c} onPress={() => setCat(c)} />)}
      </ChipRow>

      <Heading>{rows.length + (rows.length === 1 ? ' commitment' : ' commitments')}</Heading>
      <Surface kind="panel">
        {rows.map((c, i) => <Row key={c.id} c={c} first={i === 0} onActions={() => sheets.open(c.id, 'actions')} />)}
        {rows.length === 0 ? (
          <T style={{ lineHeight: 22, paddingVertical: 20 }}>
            {q ? 'Nothing called “' + query.trim() + '”. Try another word or filter.'
              : status === 'Active' ? 'No active commitments here yet.'
                : status === 'Paused' ? 'Nothing paused.' : 'Nothing archived.'}
          </T>
        ) : null}
      </Surface>
      <Muted style={{ marginTop: 16 }}>Archiving keeps the history and the analytics. Deleting doesn't.</Muted>
      <CommitmentSheets ctl={sheets} />
    </Screen>
  );
}

function Row({ c, first, onActions }: { c: Commitment; first: boolean; onActions: () => void }) {
  const p = usePalette();
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: p.line, flexDirection: 'row', alignItems: 'center' }}>
      <Pressable onPress={() => router.push({ pathname: '/commitment/[id]', params: { id: c.id } })} accessibilityRole="button"
        style={{ flex: 1, minWidth: 0, paddingVertical: 14 }}>
        <T w={600} size={17}>{c.name}</T>
        <T soft size={13} style={{ marginTop: 2 }}>
          {c.category}, {patternLabel(currentSchedule(c).pattern)}
          {c.lifecycle === 'paused' ? '. Paused ' + (c.pausedUntil ? 'until ' + shortLabel(c.pausedUntil) : 'until you resume') : c.lifecycle === 'archived' ? '. Archived' : ''}
        </T>
      </Pressable>
      <Pressable onPress={onActions} accessibilityRole="button" accessibilityLabel={'More actions for ' + c.name}
        style={{ width: 46, marginRight: -GUTTER, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
        {[0, 1, 2].map(i => <View key={i} style={{ width: 4, height: 4, backgroundColor: p.text }} />)}
      </Pressable>
    </View>
  );
}
