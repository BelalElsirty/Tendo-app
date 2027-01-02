import { router } from 'expo-router';
import { View } from 'react-native';
import { formatPoints } from '../../../domain/score';
import { scoreHeadline, useTodayModel } from '../../../state/todayModel';
import { BackLink, Body, Display, Heading, LedgerRow, Muted, Num, Screen, Surface, T } from '../../../ui/kit';
import { ScoreBar } from '../../../ui/ScoreBar';

/** "Today's score" — every point on the board, so the headline always reconciles (PRD §15). */
export default function Score() {
  const m = useTodayModel();
  const head = scoreHeadline(m);
  const heaviest = [...m.score.items].sort((a, b) => b.commitment.weight - a.commitment.weight)[0];

  return (
    <Screen>
      <BackLink label="Today" onPress={() => router.back()} />
      <Display style={{ marginTop: 20 }}>Today's score</Display>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 16, marginTop: 6 }}>
        <Num size={84} style={{ lineHeight: 86, marginBottom: -8 }}>{head.text}</Num>
        <T soft style={{ flexShrink: 1, lineHeight: 20, paddingBottom: 3 }}>{head.sub}</T>
      </View>
      <View style={{ marginTop: 18 }}><ScoreBar items={m.score.items} priorityId={m.day?.priorityId ?? null} /></View>
      {m.tooNew && m.score.score !== null && !m.day?.recovery ? (
        <Muted size={14} style={{ marginTop: 12 }}>Today is at {m.score.score}% so far. The headline number appears once you have five days behind you.</Muted>
      ) : null}
      <Body style={{ marginTop: 14 }}>Every commitment carries points. Tendo divides what you earned by what was on the board, nothing hidden.</Body>

      <Heading>The math</Heading>
      <Surface kind="panel" style={{ paddingVertical: 6 }}>
        {m.score.items.length === 0 && m.score.skipped.length === 0 ? (
          <T style={{ lineHeight: 22, paddingVertical: 14 }}>Nothing due today, so there's nothing to score. Today shows “—”, never 100%.</T>
        ) : (
          <>
            {m.score.items.map(i => {
              const unit = i.commitment.track === 'duration' ? 'min' : i.commitment.unit ?? '';
              const state = i.credit >= 1 ? 'Completed'
                : i.credit > 0 ? formatPoints(i.entry.progress) + ' of ' + formatPoints(i.commitment.target ?? 0) + (unit ? ' ' + unit : '') + ', ' + Math.round(i.credit * 100) + '%'
                  : 'Not yet';
              return <LedgerRow key={i.commitment.id} label={i.commitment.name} note={state + ', weight ×' + i.commitment.weight.toFixed(1)} value={formatPoints(i.earned) + ' / ' + i.points} />;
            })}
            {m.score.skipped.map(c => <LedgerRow key={c.id} label={c.name} note="Skipped, excluded" value="–" soft />)}
            <LedgerRow label="Earned / available" value={formatPoints(m.score.earned) + ' / ' + m.score.possible + (m.score.score !== null ? ' = ' + m.score.score + '%' : '')} last />
          </>
        )}
      </Surface>
      <Muted style={{ marginTop: 14 }}>Skipped and optional commitments leave the denominator, so a legitimate rest day can't lower your score. Weekly targets are measured on the week.</Muted>

      <Heading>Adaptive weight</Heading>
      <View style={{ flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
        <Num size={40} style={{ lineHeight: 42 }}>×{(heaviest?.commitment.weight ?? 1).toFixed(1)}</Num>
        <Body style={{ flex: 1 }}>
          {heaviest && heaviest.commitment.weight > 1
            ? 'You\'ve missed ' + heaviest.commitment.name + ' more than anything else lately, so Tendo raised its weight. The things you avoid matter more.'
            : 'Everything sits at ×1.0 for now. After five scheduled days, a commitment you keep missing gains weight: 1 + its miss rate over 30 days, up to ×2.0.'}
        </Body>
      </View>
    </Screen>
  );
}
