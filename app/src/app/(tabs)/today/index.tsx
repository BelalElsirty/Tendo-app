import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { longLabel } from '../../../domain/dates';
import { formatPoints } from '../../../domain/score';
import { countWord } from '../../../domain/tone';
import type { TimeOfDay } from '../../../domain/types';
import { useTendo } from '../../../state/store';
import { scoreHeadline, useDayNumber, useTodayModel, type PlannedItem } from '../../../state/todayModel';
import { usePalette } from '../../../theme/useTheme';
import { CommitmentRow } from '../../../ui/CommitmentRow';
import { CommitmentSheets, useCommitmentSheets } from '../../../ui/CommitmentSheets';
import { Button, HeadlineScore, LedgerRow, Muted, Note, Num, Screen, Surface, T, TextLink, TopLine } from '../../../ui/kit';
import { ScoreBar } from '../../../ui/ScoreBar';
import { Sheet } from '../../../ui/Sheet';

const ORDER: TimeOfDay[] = ['morning', 'afternoon', 'evening', 'any'];
const SECTION_LABEL: Record<TimeOfDay, string> = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', any: 'Any time' };
/** How long a just-completed row holds its place before settling below unfinished rows. */
const SETTLE_MS = 520;
const HEAVY_DAY = 8;

/** Remembers rows that just changed state so they stay put briefly before moving. */
function useSettling(items: PlannedItem[]) {
  const prev = useRef(new Map<string, boolean>());
  const [settling, setSettling] = useState<Set<string>>(new Set());
  useEffect(() => {
    const changed: string[] = [];
    for (const i of items) {
      const settled = i.done || i.skipped;
      const was = prev.current.get(i.c.id);
      if (was !== undefined && was !== settled) changed.push(i.c.id);
      prev.current.set(i.c.id, settled);
    }
    if (!changed.length) return;
    setSettling(s => new Set([...s, ...changed]));
    const t = setTimeout(() => setSettling(s => new Set([...s].filter(id => !changed.includes(id)))), SETTLE_MS);
    return () => clearTimeout(t);
  }, [items]);
  return settling;
}

export default function Today() {
  const reduce = useReducedMotion();
  const m = useTodayModel();
  const dayNo = useDayNumber();
  const st = useTendo();
  const sheets = useCommitmentSheets();
  const [closeOut, setCloseOut] = useState(false);
  const head = scoreHeadline(m);
  const settling = useSettling(m.planned);

  const priorityId = m.day?.priorityId ?? null;
  const priority = m.planned.find(i => i.c.id === priorityId && !i.skipped) ?? null;
  const rest = m.planned.filter(i => i !== priority);

  const sections = useMemo(() => {
    // Unfinished first, completed after; otherwise keep the user's order (PRD §14, acceptance §37).
    const rank = (i: PlannedItem) => (settling.has(i.c.id) ? (i.done || i.skipped ? 0 : 1) : i.done || i.skipped ? 1 : 0);
    const sort = (arr: PlannedItem[]) => arr.map((i, n) => ({ i, n })).sort((a, b) => rank(a.i) - rank(b.i) || a.n - b.n).map(x => x.i);
    const grouped = ORDER.map(t => ({ t, items: sort(rest.filter(i => i.c.timeOfDay === t)) })).filter(g => g.items.length);
    if (rest.length > 4 && grouped.length > 1) return grouped.map(g => ({ key: g.t, label: SECTION_LABEL[g.t], progress: g.items.filter(i => i.done).length + ' / ' + g.items.length, items: g.items }));
    return [{ key: 'all', label: '', progress: '', items: sort(rest) }];
  }, [rest, settling]);

  const allDone = m.score.items.length > 0 && m.left === 0;
  const heavy = m.score.items.length >= HEAVY_DAY && st.settings.heavyDismissedOn !== m.today;
  const mood = m.day?.mood;

  const row = (i: PlannedItem, isPriority = false) => (
    <CommitmentRow
      item={i}
      priority={isPriority}
      onComplete={done => st.setDone(i.c.id, done)}
      onOpen={() => router.push({ pathname: '/commitment/[id]', params: { id: i.c.id } })}
      onActions={() => sheets.open(i.c.id, 'actions')}
      onLog={() => sheets.open(i.c.id, 'log')}
    />
  );

  const scored = m.score.possible > 0;
  const waiting = !!priority && !priority.done;
  const hasActive = st.commitments.some(c => c.lifecycle === 'active');

  return (
    <Screen>
      <TopLine left={longLabel(m.today)} right={'Day ' + dayNo} header />

      <Pressable onPress={() => router.push('/today/score')} accessibilityRole="button" style={{ marginTop: 26 }}
        accessibilityLabel={'Discipline Score ' + (head.text === '—' ? 'not rated' : head.text) + '. ' + head.sub + '. ' + m.coach + ' See the math.'}>
        <HeadlineScore value={head.text}>
          <T w={700} size={24} style={{ lineHeight: 27 }}>{m.coach}</T>
          <T soft size={14} style={{ marginTop: 7, lineHeight: 19 }}>{head.sub}</T>
        </HeadlineScore>
        <View style={{ marginTop: 24 }}><ScoreBar items={m.score.items} priorityId={priorityId} /></View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 10 }}>
          <T soft size={14} style={{ flexShrink: 1 }}>{scored ? formatPoints(m.score.earned) + ' of ' + m.score.possible + ' points earned' : 'No points on the board today'}</T>
          <T link size={14}>See the math</T>
        </View>
      </Pressable>

      {mood ? (
        <T soft size={14} style={{ marginTop: 16, lineHeight: 20 }}>
          Feeling {mood.toLowerCase()}. Only you see this.{!m.day?.moodEdited ? <>{' '}<T link size={14} accessibilityRole="button" onPress={() => router.push('/checkin')}>Change</T></> : null}
        </T>
      ) : null}

      {heavy ? (
        <Note style={{ marginTop: 20 }}>
          <T w={700} size={16}>You have {m.score.items.length} commitments today.</T>
          <T soft size={14} style={{ marginTop: 4, lineHeight: 20 }}>Want to mark a few as optional? Optional ones can't lower your score.</T>
          <View style={{ flexDirection: 'row', gap: 22, marginTop: 8 }}>
            <TextLink label="Review" onPress={() => router.push('/today/manage')} />
            <TextLink label="Keep all" onPress={() => st.updateSettings({ heavyDismissedOn: m.today })} />
          </View>
        </Note>
      ) : null}

      {m.planned.length === 0 ? (
        <Surface kind="panel" style={{ marginTop: 26, paddingVertical: 26 }}>
          <T w={700} size={24}>{hasActive ? 'Nothing due today.' : 'Nothing committed yet.'}</T>
          <T soft style={{ marginTop: 8, lineHeight: 22 }}>
            {hasActive
              ? 'Nothing on your schedule lands today. The score waits for tomorrow.'
              : 'A score needs something to measure. Add two or three things you\'d do on a good day.'}
          </T>
          {hasActive ? null : <Button label="Add your first" onPress={() => router.push('/create')} style={{ marginTop: 18 }} />}
        </Surface>
      ) : null}

      <View style={{ marginTop: m.planned.length ? 26 : 0 }}>
        {priority ? <Surface kind={waiting ? 'band' : 'panel'}>{row(priority, true)}</Surface> : null}
        {rest.length > 0 ? (
          <Surface kind="panel">
            {sections.map((sec, n) => (
              <View key={sec.key}>
                {sec.label ? (
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingTop: 16, paddingBottom: 4 }} accessible accessibilityRole="header"
                    accessibilityLabel={sec.label + ', ' + sec.progress.replace(' / ', ' of ') + ' done'}>
                    <T w={700} size={14}>{sec.label}</T>
                    <T soft size={14}>{sec.progress}</T>
                  </View>
                ) : null}
                {sec.items.map((i, k) => (
                  <Animated.View key={i.c.id} layout={reduce ? undefined : LinearTransition.duration(320)}>
                    {k > 0 || (!sec.label && n === 0 && priority?.done) ? <Rule /> : null}
                    {row(i)}
                  </Animated.View>
                ))}
              </View>
            ))}
          </Surface>
        ) : null}
      </View>

      {allDone ? (
        <View style={{ marginTop: 22 }}>
          <T w={700} size={22}>All commitments complete.</T>
          <Button label="Close out the day" kind="outline" small onPress={() => setCloseOut(true)} style={{ marginTop: 14 }} />
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 }}>
        <TextLink label="Add a commitment" size={16} onPress={() => router.push('/create')} style={{ minHeight: 44, justifyContent: 'center' }} />
        <TextLink label="Manage" size={16} onPress={() => router.push('/today/manage')} style={{ minHeight: 44, justifyContent: 'center' }} />
      </View>

      <CommitmentSheets ctl={sheets} />

      <Sheet visible={closeOut} onClose={() => setCloseOut(false)}>
        <T soft>Closing day {dayNo}</T>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 14, marginTop: 6 }}>
          <Num size={72} style={{ lineHeight: 74 }}>{head.text}</Num>
          <T soft style={{ flexShrink: 1, paddingBottom: 12 }}>{head.sub}</T>
        </View>
        <View style={{ marginTop: 8 }}>
          {m.planned.filter(i => !i.weekly).map(i => {
            const out = i.skipped ? 'Skipped' : i.entry.optional ? 'Optional' : null;
            return <LedgerRow key={i.c.id} label={i.c.name} note={out ?? (i.done ? 'Kept' : 'Not yet')} value={out ? '–' : String(i.points)} soft={!!out} />;
          })}
        </View>
        <T w={700} size={20} style={{ marginTop: 18, lineHeight: 26 }}>
          {m.left === 0 ? 'Clean sheet. That is how the number climbs.' : countWord(m.left) + ' unfinished. The ones you skip most gain weight over time.'}
        </T>
        <Muted style={{ marginTop: 8 }}>The day closes on its own at your day end. You can still log until then.</Muted>
        <Button label="Done" style={{ marginTop: 18 }} onPress={() => setCloseOut(false)} />
      </Sheet>
    </Screen>
  );
}

function Rule() {
  const p = usePalette();
  return <View style={{ height: 1, backgroundColor: p.line }} />;
}
