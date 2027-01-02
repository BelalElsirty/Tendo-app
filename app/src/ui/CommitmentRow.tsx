import { useEffect, useRef } from 'react';
import { Pressable, View, type AccessibilityActionEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { formatPoints } from '../domain/score';
import { completeTick, holdTick } from '../services/haptics';
import type { PlannedItem } from '../state/todayModel';
import { GUTTER } from '../theme/tokens';
import { usePalette } from '../theme/useTheme';
import { Box, Num, T, Tag } from './kit';

/** Hold length grows with weight: the heavier the commitment, the longer the hold (×1.0 ≈ 0.9s). */
export const holdDuration = (weight: number) => 420 + weight * 480;
/** A press shorter than this is a tap (open details), not a hold. */
const TAP_MS = 250;

export function metaLine(i: PlannedItem): string {
  if (i.streak > 0 && i.kept !== null) return i.streak + '-day streak, kept ' + Math.round(i.kept * 100) + '%';
  if (i.streak > 0) return i.streak + '-day streak';
  if (i.kept !== null) return 'Streak reset, kept ' + Math.round(i.kept * 100) + '%';
  return 'New, learning your pattern';
}

export function progressLabel(i: PlannedItem): string | null {
  if (i.weekly) return i.weekCount + ' / ' + i.weekTarget + ' this week';
  if ((i.c.track === 'amount' || i.c.track === 'duration') && i.c.target) {
    const unit = i.c.track === 'duration' ? 'min' : i.c.unit ?? '';
    return formatPoints(i.entry.progress) + ' / ' + formatPoints(i.c.target) + (unit ? ' ' + unit : '');
  }
  return null;
}

interface Props {
  item: PlannedItem;
  priority?: boolean;
  onComplete: (done: boolean) => void;
  onOpen: () => void;
  onActions: () => void;
  onLog: () => void;
}

/**
 * Commitment row with press-and-hold completion: a sweep fills the row for the
 * hold duration, then the row settles as done. Holding a done row undoes it. Tapping opens
 * details. Screen readers get Complete / Undo as an accessibility action (PRD §33).
 */
export function CommitmentRow({ item, priority, onComplete, onOpen, onActions, onLog }: Props) {
  const p = usePalette();
  const fill = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const started = useRef(0);
  const fired = useRef(false);
  const { c, done, skipped } = item;
  const measured = progressLabel(item);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));

  function pressIn() {
    fired.current = false;
    started.current = Date.now();
    if (skipped) return;
    const dur = holdDuration(c.weight) * (done ? 0.6 : 1);
    holdTick();
    fill.value = withTiming(1, { duration: dur, easing: Easing.linear });
    timer.current = setTimeout(() => {
      fired.current = true;
      completeTick();
      onComplete(!done);
      fill.value = withTiming(0, { duration: 260 });
    }, dur);
  }

  function pressOut() {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (!fired.current) fill.value = withTiming(0, { duration: 140 });
  }

  function press() {
    if (fired.current || Date.now() - started.current > TAP_MS) return;
    onOpen();
  }

  function onA11yAction(e: AccessibilityActionEvent) {
    if (e.nativeEvent.actionName === 'complete') onComplete(!done);
    if (e.nativeEvent.actionName === 'activate') onOpen();
    if (e.nativeEvent.actionName === 'more') onActions();
  }

  const state = done ? 'completed' : skipped ? 'skipped today' : item.entry.optional ? 'optional, not done' : 'not done';

  return (
    <View style={{ marginHorizontal: -GUTTER, flexDirection: 'row', alignItems: 'stretch', overflow: 'hidden' }}>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: p.fill }, fillStyle]} />
      <Pressable
        onPressIn={pressIn}
        onPressOut={pressOut}
        onPress={press}
        accessibilityRole="button"
        accessibilityLabel={c.name + ', ' + state + (measured ? ', ' + measured : '') + ', weight ×' + c.weight.toFixed(1)}
        accessibilityHint={skipped ? 'Opens details.' : 'Hold to ' + (done ? 'undo' : 'complete') + '. Tap for details.'}
        accessibilityActions={[
          ...(skipped ? [] : [{ name: 'complete', label: done ? 'Mark not done' : 'Complete' }]),
          { name: 'activate', label: 'Open details' },
          { name: 'more', label: 'More actions' },
        ]}
        onAccessibilityAction={onA11yAction}
        style={{ flex: 1, minWidth: 0, paddingVertical: priority ? 17 : 14, paddingLeft: GUTTER, flexDirection: 'row', alignItems: 'center', gap: 14 }}
      >
        <Box on={done} dash={skipped} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T w={priority ? 700 : 600} size={priority ? 20 : 17} soft={skipped} style={{ textDecorationLine: skipped ? 'line-through' : 'none' }}>{c.name}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 8, marginTop: 2, flexWrap: 'wrap' }}>
            {skipped ? <Tag label="Skipped" /> : null}
            {item.entry.optional && !skipped ? <Tag label="Optional" /> : null}
            {skipped ? null : <T soft size={13}>{(priority ? 'Today’s priority. ' : '') + (item.weekly ? 'Weekly target, not in the daily score' : metaLine(item))}</T>}
          </View>
          {measured && !skipped ? (
            <View style={{ marginTop: 9, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1, height: 6, backgroundColor: p.line }}>
                <View style={{ height: '100%', width: `${Math.round(item.fraction * 100)}%`, backgroundColor: p.text }} />
              </View>
              <Pressable onPress={onLog} hitSlop={12} accessibilityRole="button" accessibilityLabel={'Log progress for ' + c.name}>
                <T link size={13}>{measured}</T>
              </Pressable>
            </View>
          ) : null}
        </View>
        {!item.weekly ? <Num size={priority ? 30 : 23} soft={skipped || item.entry.optional}>{skipped || item.entry.optional ? '–' : item.points}</Num> : null}
      </Pressable>
      <Pressable onPress={onActions} accessibilityRole="button" accessibilityLabel={'More actions for ' + c.name}
        style={{ width: 46, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
        {[0, 1, 2].map(i => <View key={i} style={{ width: 4, height: 4, backgroundColor: p.text }} />)}
      </Pressable>
    </View>
  );
}
