import { View } from 'react-native';
import { addDays, shortLabel } from '../../domain/dates';
import { useTendo } from '../../state/store';
import { MIN_RATED_DAYS, scoreHeadline, useTodayModel } from '../../state/todayModel';
import { usePalette, useTheme } from '../../theme/useTheme';
import { Body, Ledger, HeadlineScore, Muted, Screen, T, TopLine } from '../../ui/kit';

const HEIGHT = 180, DAYS = 30;
const dayCount = (n: number) => n + (n === 1 ? ' day' : ' days');

export default function Progress() {
  const p = usePalette();
  const theme = useTheme();
  const m = useTodayModel();
  const days = useTendo(s => s.days);
  const threshold = useTendo(s => s.settings.threshold);
  const head = scoreHeadline(m);

  const window = Array.from({ length: DAYS }, (_, i) => addDays(m.today, i - DAYS));
  const columns = window.map(d => {
    const s = days[d]?.summary;
    if (s?.status !== 'scored' || s.score === null) return { d, score: null, kept: false };
    // What the day closed with, not today's setting: changing the threshold never rewrites history.
    return { d, score: s.score, kept: s.success ?? s.score >= threshold };
  });
  const points = columns.filter((c): c is { d: string; score: number; kept: boolean } => c.score !== null);
  const scores = points.map(x => x.score);
  const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const best = scores.length ? Math.max(...scores) : null;
  const below = points.filter(x => !x.kept).length;
  const tagged = window.filter(d => days[d]?.summary?.status === 'recovery').length;
  const closed = Object.values(days).filter(d => d.closed).length;
  const enough = points.length >= 2;
  const last = points[points.length - 1];

  return (
    <Screen>
      <TopLine left="Progress" right="Last 30 days" header />
      <View style={{ marginTop: 26 }}>
        <HeadlineScore value={avg === null ? '—' : String(avg)}>
          <T w={700} size={24} style={{ lineHeight: 27 }}>{avg === null ? 'No average yet' : 'Your 30-day average'}</T>
        </HeadlineScore>
      </View>

      {enough ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: HEIGHT, marginTop: 30 }}
            accessible accessibilityLabel={'30-day score chart. ' + points.length + ' scored days, average ' + avg + ', best ' + best + ', ' + below + ' below your line, latest ' + last.score + ' on ' + shortLabel(last.d) + '.'}>
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: (threshold / 100) * HEIGHT, height: 1.5, backgroundColor: p.soft }} />
            {columns.map(c => c.score === null
              ? <View key={c.d} style={{ flex: 1, height: 2, backgroundColor: p.line }} />
              : (
                <View key={c.d} style={{
                  flex: 1, height: Math.max(4, (c.score / 100) * HEIGHT), backgroundColor: c.kept ? p.text : p.accent,
                  // A yellow column on a pale ground needs an edge to be seen.
                  borderWidth: !c.kept && p.scheme === 'light' ? 1.5 : 0, borderColor: p.text,
                }}>
                  {c.score > threshold ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: (threshold / 100) * HEIGHT, height: 1.5, backgroundColor: p.bg }} /> : null}
                </View>
              ))}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 9 }}>
            {[window[0], window[14], window[29]].map(d => <T soft key={d} size={13}>{shortLabel(d)}</T>)}
          </View>
          <Muted size={14} style={{ marginTop: 8 }}>
            {below ? theme.accentName + ' days closed below your line, now at ' + threshold + '%.' : 'Every scored day closed at or above your line. It’s at ' + threshold + '% now.'}
          </Muted>
        </>
      ) : (
        <View style={{ marginTop: 30, borderTopWidth: 1, borderTopColor: p.line, paddingTop: 16 }}>
          <T w={700} size={20}>Score too new to rate.</T>
          <Body style={{ marginTop: 6 }}>Columns start after your first closed days. {Math.max(0, MIN_RATED_DAYS - closed)} more until your score is rated.</Body>
        </View>
      )}

      <Ledger style={{ marginTop: 24 }} rows={[
        ['Today so far', head.text],
        ['Best day', best === null ? '—' : String(best)],
        ['Current streak', dayCount(m.streak.current)],
        ['Best streak', dayCount(m.streak.best)],
        ['Days closed', String(closed)],
      ]} />

      {enough && avg !== null && m.score.score !== null && !m.tooNew ? (
        <T w={700} size={20} style={{ marginTop: 22, lineHeight: 26 }}>
          {m.score.score >= avg
            ? (m.score.score - avg) + ' points above your 30-day average today.'
            : (avg - m.score.score) + ' points under your 30-day average. The day isn’t closed yet.'}
        </T>
      ) : null}
      {tagged ? <Body style={{ marginTop: 10 }}>{tagged} recovery {tagged === 1 ? 'day sits' : 'days sit'} out of these numbers, as they should.</Body> : null}
      <Muted style={{ marginTop: 14 }}>Day-by-day history and corrections arrive in the next build.</Muted>
    </Screen>
  );
}
