import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { addDays, longLabel } from '../../domain/dates';
import { entryOf, plannedOn } from '../../domain/score';
import { currentSchedule, isWeekly, patternLabel } from '../../domain/schedule';
import { bestCommitmentStreak, commitmentStreak, keptRate, recentDots, type DotState } from '../../domain/streaks';
import { TIME_LABELS } from '../../domain/library';
import { useTendo } from '../../state/store';
import { usePalette } from '../../theme/useTheme';
import { CommitmentSheets, useCommitmentSheets } from '../../ui/CommitmentSheets';
import { BackLink, Body, Button, Display, Heading, Ledger, ListRow, Muted, Screen, T, Tag } from '../../ui/kit';

const pct = (r: number | null) => (r === null ? '—' : Math.round(r * 100) + '%');

export default function CommitmentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const st = useTendo();
  const sheets = useCommitmentSheets();
  const c = st.commitments.find(x => x.id === id);

  useEffect(() => { if (!c) router.back(); }, [c]);
  if (!c) return null;

  const today = st.today;
  const entry = entryOf(st.days[today], c.id);
  const planned = plannedOn(st.commitments, today).some(x => x.id === c.id);
  const weekly = isWeekly(c, today);
  const done = entry.state === 'done';
  const streak = commitmentStreak(c, st.days, today);
  const best = bestCommitmentStreak(c, st.days, today);
  const k7 = keptRate(c, st.days, today, 7);
  const k30 = keptRate(c, st.days, today, 30);
  const kAll = keptRate(c, st.days, today, 3650);
  const dots = recentDots(c, st.days, today);
  const sched = currentSchedule(c);

  // This calendar month: scored occurrences kept / scheduled.
  let monthOcc = 0, monthKept = 0;
  for (let d = today.slice(0, 8) + '01'; d < today; d = addDays(d, 1)) {
    const item = st.days[d]?.summary?.items.find(x => x.id === c.id);
    if (!item) continue;
    monthOcc++;
    if (item.outcome === 'completed') monthKept++;
  }
  if (planned && !weekly) { monthOcc++; if (done) monthKept++; }

  const w = c.weight;
  const whyWeight = k30 === null
    ? 'New commitments start at ×1.0. After five scheduled days, Tendo sets the weight from how often you keep it.'
    : 'You kept this ' + Math.round(k30 * 100) + '% of the time over the last 30 days. ' + (
      w >= 1.6 ? 'You avoid this one more than most, so Tendo raised its weight. It moves your score the most.'
        : w >= 1.3 ? 'You miss it often enough that Tendo nudged its weight above the baseline.'
          : w > 1 ? 'An occasional miss keeps it slightly above the base weight.'
            : 'You rarely miss it, so it sits at the base weight. The ones you avoid are worth more.');

  const keptCount = dots.filter(d => d.state === 'kept').length;
  const missedCount = dots.filter(d => d.state === 'missed').length;

  return (
    <Screen>
      <BackLink label="Back" onPress={() => router.back()} />
      <Display style={{ marginTop: 20 }}>{c.name}</Display>
      <T soft style={{ marginTop: 6, lineHeight: 21 }}>{c.category}, {patternLabel(sched.pattern)}, {TIME_LABELS[c.timeOfDay].toLowerCase()}</T>
      {c.lifecycle !== 'active' ? <View style={{ flexDirection: 'row', marginTop: 10 }}><Tag label={c.lifecycle === 'paused' ? 'Paused' : 'Archived'} /></View> : null}
      {c.lifecycle === 'paused' ? (
        <Muted size={14} style={{ marginTop: 8 }}>{c.pausedUntil ? 'It comes back on ' + longLabel(c.pausedUntil) + '.' : 'Paused until you resume it. It won’t appear on Today or count as missed.'}</Muted>
      ) : null}

      {c.why ? <T w={600} size={21} style={{ marginTop: 20, lineHeight: 28 }}>“{c.why}”</T> : null}

      <Heading>Last 14 days</Heading>
      <View style={{ flexDirection: 'row', gap: 3 }} accessible accessibilityLabel={'Last 14 days: ' + keptCount + ' kept, ' + missedCount + ' missed.'}>
        {dots.map(d => <Dot key={d.date} state={d.state} />)}
      </View>
      <Muted style={{ marginTop: 10 }}>Solid: kept. Outlined: missed. Dashed: skipped. Thick outline: today.</Muted>

      <Ledger style={{ marginTop: 22 }} rows={[
        ['Current streak', String(streak)],
        ['Best streak', String(best)],
        ['This month', monthOcc ? monthKept + ' / ' + monthOcc : '—'],
        ['Kept, last 7 days', pct(k7)],
        ['Kept, last 30 days', pct(k30)],
        ['Kept, all time', pct(kAll)],
      ]} />

      <Heading>Why it's worth ×{w.toFixed(1)}</Heading>
      <Body>{whyWeight}</Body>

      <View style={{ flexDirection: 'row', gap: 10, marginTop: 24 }}>
        {planned && !entry.state.startsWith('skip') ? (
          <Button label={done ? 'Completed today' : 'Complete now'} kind={done ? 'outline' : 'primary'} small style={{ flex: 1 }}
            accessibilityHint={done ? 'Marks it not done' : undefined}
            onPress={() => (weekly || c.track === 'simple' || done ? st.setDone(c.id, !done) : sheets.open(c.id, 'log'))} />
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <Button label="More" kind="outline" small style={{ paddingHorizontal: 20 }} onPress={() => sheets.open(c.id, 'actions')} />
      </View>
      <View style={{ marginTop: 12 }}>
        <ListRow label="Schedule" value={patternLabel(sched.pattern)} onPress={() => router.push({ pathname: '/create', params: { edit: c.id } })} last />
      </View>
      <CommitmentSheets ctl={sheets} />
    </Screen>
  );
}

/** One day: a full column when kept, an outline when missed, a low rule when it wasn't due. */
function Dot({ state }: { state: DotState }) {
  const p = usePalette();
  if (state === 'none' || state === 'off') return <View style={{ flex: 1, height: 44, borderBottomWidth: 2, borderBottomColor: p.line }} />;
  return (
    <View style={{
      flex: 1, height: 44, backgroundColor: state === 'kept' ? p.text : 'transparent', borderStyle: state === 'skipped' ? 'dashed' : 'solid',
      borderWidth: state === 'today' ? 3 : 1.5, borderColor: state === 'kept' ? p.text : state === 'today' ? p.mark : p.soft,
    }} />
  );
}
